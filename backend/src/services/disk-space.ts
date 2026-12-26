import { statfs } from 'fs/promises';
import path from 'path';
import type { NextFunction, Request, Response } from 'express';
import { BackupService } from './backup.service';

// Baza, hujjatlar va zaxiralar bitta diskda: disk to'lsa butun tizim to'xtaydi
export const DISK_ALERT_PERCENT = 80;
export const DISK_BLOCK_PERCENT = 90;
const ALERT_INTERVAL_MS = 24 * 60 * 60 * 1000;
const BACKEND_DIR = path.join(__dirname, '../..');
const GB = 1024 ** 3;

let lastAlertAt = 0;

export interface DiskUsage { usedBytes: number; totalBytes: number }

/** `df` bilan bir xil hisob: root uchun zaxiralangan joy umumiy hajmga kirmaydi */
export async function readDiskUsage(): Promise<DiskUsage> {
  const stats = await statfs(BACKEND_DIR);
  const usedBytes = (stats.blocks - stats.bfree) * stats.bsize;
  return { usedBytes, totalBytes: usedBytes + stats.bavail * stats.bsize };
}

export const diskPercent = ({ usedBytes, totalBytes }: DiskUsage, extraBytes = 0): number =>
  totalBytes > 0 ? ((usedBytes + extraBytes) / totalBytes) * 100 : 0;

/** Disk to'lib borayotganda fayl qabul qilinmaydi — baza yozishda davom eta olsin */
export const refuseUploadsWhenDiskFull = (readUsage: () => Promise<DiskUsage> = readDiskUsage) =>
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    if (!req.is('multipart/form-data')) return next();
    try {
      const incoming = Number(req.headers['content-length']) || 0;
      if (diskPercent(await readUsage(), incoming) >= DISK_BLOCK_PERCENT) {
        res.status(507).json({ error: "Serverda joy tugayapti, fayl qabul qilinmadi. Adminga xabar bering." });
        return;
      }
    } catch (error) {
      console.error('[DISK] Hajmni o\'qib bo\'lmadi:', error instanceof Error ? error.message : error);
    }
    next();
  };

/** Soatlik tekshiruv: chegaradan oshsa admin guruhiga sutkada bir marta xabar */
export async function checkDiskSpace(readUsage: () => Promise<DiskUsage> = readDiskUsage, now = Date.now()): Promise<void> {
  const usage = await readUsage();
  const percent = Math.round(diskPercent(usage));
  if (percent < DISK_ALERT_PERCENT || now - lastAlertAt < ALERT_INTERVAL_MS) return;
  lastAlertAt = now;
  const freeGb = ((usage.totalBytes - usage.usedBytes) / GB).toFixed(1);
  await BackupService.sendAlert(
    `⚠️ SERVER DISKI ${percent}% TO'LDI\n💾 Bo'sh joy: ${freeGb} GB\n\n${DISK_BLOCK_PERCENT}% ga yetganda CRM fayl qabul qilmay qo'yadi. Joy bo'shatish yoki diskni kattalashtirish kerak.`,
  );
}
