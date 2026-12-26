import path from 'path';
import { Router, type Request, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import { ZipArchive } from 'archiver';
import { z } from 'zod';
import { prisma } from '../prisma';
import { AuthRequest, requireAuth } from '../middleware/auth';
import { taskBranchParam } from '../middleware/branch-access';
import { setAuditDetail } from '../middleware/audit';
import { recordAudit, requestOrigin } from '../services/audit.service';
import { allowDownload } from '../services/download-guard';
import { createShareToken, listShareableDocuments, openShare, type OpenedShare } from '../services/document-share.service';
import { attachmentDisposition } from '../utils/content-disposition';

const uploadsRoot = path.resolve(__dirname, '../../uploads');
const paramsSchema = z.object({ id: z.string().regex(/^[1-9]\d{0,8}$/).transform(Number) });

/** Xodim uchun: POST /api/tasks/:id/share-link */
const router = Router();
router.param('id', taskBranchParam);

router.post('/:id/share-link', requireAuth(), async (req: AuthRequest, res) => {
  const params = paramsSchema.safeParse(req.params);
  if (!params.success || !req.user) return res.status(404).json({ error: 'Vazifa topilmadi' });
  const creator = await prisma.user.findUnique({ where: { id: req.user.id }, select: { tokenVersion: true } });
  if (!creator) return res.status(404).json({ error: 'Vazifa topilmadi' });
  const documents = await listShareableDocuments(uploadsRoot, params.data.id, new Date());
  if (documents.length === 0) return res.status(404).json({ error: "Vazifada hujjat yo'q" });
  // Link ham hujjatni tizimdan chiqaradi: xodimning yuklab olish chegarasiga kiradi
  if (!allowDownload(req, res, uploadsRoot, documents.map(({ filePath }) => filePath))) return;

  const { token, expiresAt } = createShareToken(params.data.id, req.user.id, creator.tokenVersion);
  setAuditDetail(res, { name: `Vaqtinchalik link (${new Date(expiresAt).toISOString()} gacha)`, files: documents.map(({ name }) => name) });
  res.set('Cache-Control', 'no-store');
  res.json({ path: `/d/${token}`, expiresAt: new Date(expiresAt).toISOString(), count: documents.length });
});

export { router as documentShareRouter };

/** Loginsiz: /api/document-share/:token — imzolangan token tekshiriladi */
export const publicDocumentShareRouter = Router();

publicDocumentShareRouter.use(rateLimit({
  windowMs: 60 * 1000,
  limit: 60,
  message: { error: "Juda ko'p so'rov. Bir daqiqadan keyin qayta urinib ko'ring." },
  standardHeaders: true,
  legacyHeaders: false,
}));

/** Brauzerda ochilganda skript ishlata olmaydigan turlar; qolgani faqat yuklab olinadi */
const VIEWABLE = new Set(['.pdf', '.jpg', '.jpeg', '.png', '.webp']);

const share = async (req: Request, res: Response): Promise<OpenedShare | null> => {
  // Muddat tugagach brauzer yoki oraliq keshdan ochilib qolmasin
  res.set('Cache-Control', 'no-store');
  const opened = await openShare(uploadsRoot, String(req.params.token));
  if (opened && opened !== 'expired') return opened;
  res.status(opened === 'expired' ? 410 : 404).json({ error: opened === 'expired' ? 'Link muddati tugagan' : 'Link topilmadi' });
  return null;
};

const audit = (req: Request, opened: OpenedShare, files: string[]): void =>
  void recordAudit({ userId: null, action: 'SHARE_OPENED', entity: 'TASK', entityId: opened.claims.taskId, payload: { ...requestOrigin(req), detail: { files } } });

/**
 * PDF qismlab (Range) o'qiladi: bitta ochish bitta yozuv bo'lsin. Takror serverda aniqlanadi —
 * so'rov sarlavhasiga ishonilsa, `Range: bytes=1-` bilan faylni jurnalsiz olish mumkin edi.
 */
const AUDIT_REPEAT_MS = 10 * 60 * 1000;
const recentlyAudited = new Map<string, number>();
const auditFile = (req: Request, opened: OpenedShare, key: string, name: string): void => {
  const now = Date.now();
  for (const [id, at] of recentlyAudited) if (now - at > AUDIT_REPEAT_MS) recentlyAudited.delete(id);
  const id = `${String(req.params.token)}:${key}:${req.ip ?? ''}`;
  if (recentlyAudited.has(id)) return;
  recentlyAudited.set(id, now);
  audit(req, opened, [name]);
};

publicDocumentShareRouter.get('/:token', async (req, res) => {
  const opened = await share(req, res);
  if (!opened) return;
  res.json({
    title: opened.title,
    expiresAt: new Date(opened.claims.expiresAt).toISOString(),
    documents: opened.documents.map(({ key, name, size }) => ({ key, name, size, viewable: VIEWABLE.has(path.extname(name).toLowerCase()) })),
  });
});

publicDocumentShareRouter.get('/:token/zip', async (req, res) => {
  const opened = await share(req, res);
  if (!opened) return;
  if (opened.documents.length === 0) return res.status(404).json({ error: 'Hujjat topilmadi' });
  audit(req, opened, opened.documents.map(({ name }) => name));
  res.set({ 'Content-Type': 'application/zip', 'Content-Disposition': attachmentDisposition(`${opened.title.replace(/[\\/:*?"<>|]/g, '_')}.zip`) });
  const archive = new ZipArchive({ zlib: { level: 1 } });
  archive.on('error', (error) => { console.error('Share ZIP error:', error.message); res.destroy(); });
  res.on('close', () => { if (!res.writableFinished) archive.abort(); });
  archive.pipe(res);
  const used = new Set<string>();
  for (const { key, name, filePath } of opened.documents) {
    const safe = name.replace(/[\\/:*?"<>|]/g, '_');
    archive.file(filePath, { name: used.has(safe) ? `${key}-${safe}` : safe });
    used.add(safe);
  }
  await archive.finalize();
});

publicDocumentShareRouter.get('/:token/file/:key', async (req, res) => {
  const opened = await share(req, res);
  if (!opened) return;
  const document = opened.documents.find(({ key }) => key === req.params.key);
  if (!document) return res.status(404).json({ error: 'Hujjat topilmadi' });
  // Turi serverdagi faylning o'zidan: nomi .pdf bo'lgan boshqa fayl brauzerda ochilmasin
  const inline = req.query.view === '1' && VIEWABLE.has(path.extname(document.filePath).toLowerCase());
  const disposition = attachmentDisposition(document.name);
  auditFile(req, opened, document.key, document.name);
  res.sendFile(document.filePath, {
    cacheControl: false,
    headers: {
      'Content-Disposition': inline ? disposition.replace(/^attachment/, 'inline') : disposition,
      'Content-Security-Policy': "default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; object-src 'self'; frame-ancestors 'none'",
      'X-Content-Type-Options': 'nosniff',
    },
  });
});
