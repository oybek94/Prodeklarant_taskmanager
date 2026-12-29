import { Router, type Response } from 'express';
import { z } from 'zod';
import { setAuditDetail } from '../middleware/audit';
import { requireAuth, type AuthRequest } from '../middleware/auth';
import { snapshotSchema } from '../services/karantin';
import { findCertificate, saveSnapshot } from '../services/karantin.service';

// Chrome kengaytmasi cabinet.karantin.uz dan o'qigan ma'lumot. So'rovni kengaytma emas, ochiq
// Prodeklarant sahifasi yuboradi (frontend: components/KarantinSyncBridge.tsx).

const router = Router();
/** Singlewindow, karantin va ekspertiza saytlarida ishlaydigan xodimlar */
export const KARANTIN_ROLES = ['ADMIN', 'MANAGER', 'DEKLARANT', 'CERTIFICATE_WORKER'] as const;

const fail = (res: Response, error: unknown, label: string) => {
  console.error(`[Karantin] ${label} xatosi:`, error instanceof Error ? error.message : 'xato');
  res.status(500).json({ error: 'Serverda xatolik yuz berdi' });
};

// POST /api/karantin/snapshot - oferta qoldig'i va oxirgi ichki sertifikatlar
router.post('/snapshot', requireAuth(...KARANTIN_ROLES), async (req: AuthRequest, res: Response) => {
  const body = snapshotSchema.safeParse(req.body);
  if (!body.success) return res.status(400).json({ error: body.error.issues[0]?.message || "Ma'lumot noto'g'ri" });
  try {
    const saved = await saveSnapshot(body.data, req.user!.id);
    setAuditDetail(res, { tin: body.data.tin, offers: body.data.offers.length, certificates: body.data.certificates.length, saved });
    res.json({ saved });
  } catch (error: unknown) {
    fail(res, error, 'saqlash');
  }
});

const certificateQuery = z.object({ inn: z.string().max(30), vehicle: z.string().max(100) });

// GET /api/karantin/certificate?inn=&vehicle= - Singlewindow to'ldirgichi uchun mos ichki sertifikat
router.get('/certificate', requireAuth(...KARANTIN_ROLES), async (req: AuthRequest, res: Response) => {
  const query = certificateQuery.safeParse(req.query);
  if (!query.success) return res.status(400).json({ error: "INN yoki mashina raqami noto'g'ri" });
  try {
    res.json({ certificate: await findCertificate(query.data.inn, query.data.vehicle) });
  } catch (error: unknown) {
    fail(res, error, 'sertifikat qidirish');
  }
});

export default router;
