import { createHmac, timingSafeEqual } from 'crypto';
import fs from 'fs';
import path from 'path';
import { config } from '../config';
import { prisma } from '../prisma';
import { resolveServableUploadPath } from '../utils/upload-path';

/**
 * Vazifa hujjatlari uchun vaqtinchalik ochiq link (loginsiz, 24 soat).
 *
 * Muddat, vazifa va linkni bergan xodim tokenning o'ziga yozilib imzolanadi, bazada saqlanmaydi. Link faqat
 * yaratilgan paytda bor bo'lgan hujjatlarni ochadi: keyin yuklangani unga tushib qolmaydi. Xodim hisobi
 * o'chirilsa yoki sessiyalari bekor qilinsa (User.tokenVersion oshsa) u bergan linklar ham yopiladi.
 */
export const SHARE_TTL_MS = 24 * 60 * 60 * 1000;
const SIGNATURE_LENGTH = 32; // base64url, 192 bit
const TOKEN_PATTERN = /^([0-9a-z]{1,8})-([0-9a-z]{1,8})-([0-9a-z]{1,8})-([0-9a-z]{1,9})-([\w-]{32})$/;

// Kirish tokenlari bilan bir kalitda imzolanmaydi: alohida maqsad uchun alohida kalit
const shareKey = createHmac('sha256', config.jwtSecret).update('document-share:v1').digest();
const signatureOf = (body: string): string => createHmac('sha256', shareKey).update(body).digest('base64url').slice(0, SIGNATURE_LENGTH);

export interface ShareClaims { taskId: number; userId: number; tokenVersion: number; expiresAt: number }

export function createShareToken(taskId: number, userId: number, tokenVersion: number, now = Date.now()): { token: string; expiresAt: number } {
  const expiresAt = now + SHARE_TTL_MS;
  const body = [taskId, userId, tokenVersion, expiresAt].map((part) => part.toString(36)).join('-');
  return { token: `${body}-${signatureOf(body)}`, expiresAt };
}

/** Imzo noto'g'ri bo'lsa null; muddati o'tgan bo'lsa 'expired' */
export function readShareToken(token: string, now = Date.now()): ShareClaims | 'expired' | null {
  const match = TOKEN_PATTERN.exec(token);
  if (!match) return null;
  const body = match.slice(1, 5).join('-');
  if (!timingSafeEqual(Buffer.from(signatureOf(body)), Buffer.from(match[5]))) return null;
  const [taskId, userId, tokenVersion, expiresAt] = match.slice(1, 5).map((part) => parseInt(part, 36));
  return expiresAt <= now ? 'expired' : { taskId, userId, tokenVersion, expiresAt };
}

export interface SharedDocument { key: string; name: string; size: number | null; filePath: string }

const uploadPathOf = (fileUrl: string): string | null => {
  const match = /^(?:https?:\/\/[^/]+)?\/?uploads\/(.+)$/i.exec(fileUrl);
  if (!match) return null;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return match[1];
  }
};

/**
 * Vazifa oynasida ko'rinadigan hujjatlar (`until` gacha qo'shilgan, fayli serverda bor). Arxiv ATAYLAB o'qilmaydi:
 * yakunlashda u yerga nusxa olinadi va xodim keyin vazifadan o'chirgan hujjat arxivda qoladi — link uni ochmasin.
 */
export async function listShareableDocuments(uploadsRoot: string, taskId: number, until: Date): Promise<SharedDocument[]> {
  const rows = await prisma.taskDocument.findMany({
    where: { taskId, createdAt: { lte: until } },
    orderBy: { id: 'asc' },
    select: { id: true, name: true, fileUrl: true, fileSize: true },
  });
  return rows.flatMap((row) => {
    const relative = uploadPathOf(row.fileUrl);
    const filePath = relative ? resolveServableUploadPath(uploadsRoot, relative) : null;
    if (!filePath || !fs.existsSync(filePath)) return [];
    const name = path.extname(row.name) ? row.name : `${row.name}${path.extname(filePath)}`;
    return [{ key: String(row.id), name, size: row.fileSize, filePath }];
  });
}

export interface OpenedShare { claims: ShareClaims; title: string; documents: SharedDocument[] }

export async function openShare(uploadsRoot: string, token: string): Promise<OpenedShare | 'expired' | null> {
  const claims = readShareToken(token);
  if (claims === null || claims === 'expired') return claims;
  const [task, creator] = await Promise.all([
    prisma.task.findUnique({ where: { id: claims.taskId }, select: { title: true } }),
    prisma.user.findUnique({ where: { id: claims.userId }, select: { active: true, tokenVersion: true } }),
  ]);
  if (!task || !creator?.active || creator.tokenVersion !== claims.tokenVersion) return 'expired';
  const documents = await listShareableDocuments(uploadsRoot, claims.taskId, new Date(claims.expiresAt - SHARE_TTL_MS));
  return { claims, title: task.title, documents };
}
