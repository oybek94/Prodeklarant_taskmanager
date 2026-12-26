import path from 'path';
import type { NextFunction, Response } from 'express';
import type { AuthRequest } from '../middleware/auth';
import { recordAudit, requestOrigin } from './audit.service';
import { BackupService } from './backup.service';

/**
 * Bitta xodim hisobi (yoki o'g'irlangan sessiya) bilan butun arxivni ko'chirib olishga qarshi.
 * Turli fayllar sanaladi: bitta hujjatni qayta-qayta ochish hisobga olinmaydi. Oddiy kunda butun
 * jamoa bir necha o'nta hujjat ochadi (nginx logi, 2026-12), mavsumda eng ko'pi kuniga ~110 fayl yuklangan.
 * Fayl tizimdan chiqadigan HAR BIR yo'l shu yerdan o'tsin: yuklab olish, ZIP, xat ilovasi, yasalgan hujjat.
 */
export const DOWNLOAD_LIMITS = { alertPerHour: 100, perHour: 200, perDay: 500 } as const;

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const TOO_MANY = { error: "Juda ko'p hujjat yuklab olindi. Birozdan keyin urinib ko'ring yoki adminga murojaat qiling." };
/** Darslik rasmlari va videolari — hujjat emas */
const MEDIA_DIRS = new Set(['images', 'videos', 'audios']);
const MAX_NAMES = 100;

interface Usage {
  /** fayl yo'li → oxirgi 24 soatda birinchi marta olingan vaqti */
  files: Map<string, number>;
  alertedAt: number;
  blockedAt: number;
}
const usageByUser = new Map<number, Usage>();

export const resetDownloadUsage = (): void => usageByUser.clear();

const alertText = (title: string, req: AuthRequest, lastHour: number, lastDay: number): string =>
  [
    title,
    `👤 ${req.user?.name ?? '-'} (id: ${req.user?.id ?? '-'})`,
    `📄 So'nggi 1 soatda: ${lastHour} ta, 24 soatda: ${lastDay} ta hujjat`,
    `🌐 IP: ${req.ip ?? '-'}`,
    `📅 ${new Date().toLocaleString('uz-UZ', { timeZone: 'Asia/Tashkent' })}`,
    '',
    "Kutilmagan bo'lsa, xodimdan so'rang va kerak bo'lsa uning hisobini o'chiring.",
  ].join('\n');

/**
 * Hujjat(lar) berilishidan OLDIN chaqiriladi. Chegaradan oshsa 429 qaytaradi va false beradi.
 * Yangi fayllar jurnalga yoziladi, g'ayrioddiy ko'p bo'lsa admin guruhiga xabar ketadi (soatiga bir marta).
 */
export function allowDownload(req: AuthRequest, res: Response, uploadsRoot: string, absolutePaths: string[]): boolean {
  const user = req.user;
  if (!user) return true;
  const documents = [...new Set(absolutePaths.map((file) => path.relative(uploadsRoot, file).split(path.sep).join('/')))]
    .filter((file) => !MEDIA_DIRS.has(file.split('/')[0].toLowerCase()));
  if (documents.length === 0) return true;

  const now = Date.now();
  const usage = usageByUser.get(user.id) ?? { files: new Map<string, number>(), alertedAt: 0, blockedAt: 0 };
  usageByUser.set(user.id, usage);
  for (const [file, at] of usage.files) if (now - at > DAY_MS) usage.files.delete(file);

  const fresh = documents.filter((file) => !usage.files.has(file));
  if (fresh.length === 0) return true;
  const lastHour = [...usage.files.values()].filter((at) => now - at <= HOUR_MS).length + fresh.length;
  const lastDay = usage.files.size + fresh.length;
  const audit = (action: string): void =>
    void recordAudit({
      userId: user.id,
      action,
      entity: 'DOCUMENT',
      payload: { ...requestOrigin(req), detail: { files: fresh.slice(0, MAX_NAMES).map((file) => path.posix.basename(file)), count: fresh.length } },
    });

  if (lastHour > DOWNLOAD_LIMITS.perHour || lastDay > DOWNLOAD_LIMITS.perDay) {
    if (now - usage.blockedAt > HOUR_MS) {
      usage.blockedAt = now;
      audit('DOWNLOAD_BLOCKED');
      void BackupService.sendAlert(alertText("⛔ HUJJAT YUKLAB OLISH TO'XTATILDI (chegaradan oshdi)", req, lastHour, lastDay));
    }
    res.status(429).json(TOO_MANY);
    return false;
  }

  for (const file of fresh) usage.files.set(file, now);
  audit('DOWNLOAD');
  if (lastHour > DOWNLOAD_LIMITS.alertPerHour && now - usage.alertedAt > HOUR_MS) {
    usage.alertedAt = now;
    void BackupService.sendAlert(alertText("⚠️ G'AYRIODDIY KO'P HUJJAT YUKLAB OLINMOQDA", req, lastHour, lastDay));
  }
  return true;
}

/** `GET /invoices/:id/<kind>` — invoysdan yasalgan hujjat (CMR, TIR, FSS ...); bittasini qayta olish sanalmaydi */
export const countInvoiceDocument = (kind: string) => (req: AuthRequest, res: Response, next: NextFunction): void => {
  if (allowDownload(req, res, '/', [`/invoice-docs/invoys-${Number(req.params.id)}-${kind}`])) next();
};
