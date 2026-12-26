import { createHash, createHmac, randomBytes, randomUUID, timingSafeEqual } from 'crypto';
import { prisma } from '../prisma';
import { config } from '../config';
import { AUTH_ENTITY, recordAudit } from './audit.service';
import { invalidateDeviceSession, invalidateStaffSession } from '../utils/staff-session';

/**
 * Xodimning qurilma sessiyalari. Refresh token = `<sessiya id>.<maxfiy qism>`, faqat httpOnly
 * cookie'da yuradi; bazada maxfiy qismning sha256 xeshi turadi.
 *
 * Har yangilanishda token almashadi. Keyingi token avvalgisidan server kaliti bilan hisoblanadi
 * (HMAC), shuning uchun javob yo'lda yo'qolsa yoki ikki oyna bir vaqtda yangilasa, qisqa muddat
 * ichida AYNAN o'sha keyingi tokenni qayta berish mumkin. Undan keyin eski token ishlatilsa —
 * u o'g'irlangan deb hisoblanadi va butun sessiya yopiladi.
 */
const ROTATION_GRACE_MS = 60_000;
const MAX_USER_AGENT_LENGTH = 300;

const hashSecret = (secret: string): string => createHash('sha256').update(secret).digest('hex');

const nextSecret = (sid: string, secret: string): string =>
  createHmac('sha256', config.jwtRefreshSecret).update(`staff-session:${sid}:${secret}`).digest('base64url');

const sameHash = (a: string, b: string): boolean => {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
};

const parseToken = (token: string): { sid: string; secret: string } | null => {
  const match = /^([0-9a-f-]{36})\.([A-Za-z0-9_-]{43})$/.exec(token);
  return match ? { sid: match[1], secret: match[2] } : null;
};

interface OpenSessionInput {
  userId: number;
  tokenVersion: number;
  ip?: string;
  userAgent?: string;
}

export async function openStaffSession(input: OpenSessionInput): Promise<{ sid: string; refreshToken: string }> {
  const sid = randomUUID();
  const secret = randomBytes(32).toString('base64url');
  const now = new Date();
  // Muddati o'tgan yozuvlar yig'ilib qolmasin
  await prisma.staffSession.deleteMany({ where: { userId: input.userId, expiresAt: { lt: now } } });
  await prisma.staffSession.create({
    data: {
      id: sid,
      userId: input.userId,
      tokenHash: hashSecret(secret),
      tokenVersion: input.tokenVersion,
      rotatedAt: now,
      expiresAt: new Date(now.getTime() + config.staffSessionIdleMs),
      ip: input.ip ?? null,
      userAgent: input.userAgent?.slice(0, MAX_USER_AGENT_LENGTH) ?? null,
    },
  });
  return { sid, refreshToken: `${sid}.${secret}` };
}

const closeSession = async (sid: string): Promise<void> => {
  await prisma.staffSession.updateMany({ where: { id: sid, revokedAt: null }, data: { revokedAt: new Date() } });
  invalidateDeviceSession(sid);
};

const findSession = (sid: string) =>
  prisma.staffSession.findUnique({
    where: { id: sid },
    include: {
      user: { select: { id: true, name: true, role: true, branchId: true, active: true, tokenVersion: true } },
    },
  });

type SessionUser = NonNullable<Awaited<ReturnType<typeof findSession>>>['user'];

/** Yaroqsiz token uchun null. Baza xatosi chaqiruvchiga uzatiladi. */
export async function rotateStaffSession(
  token: string,
): Promise<{ sid: string; refreshToken: string; user: SessionUser } | null> {
  const parsed = parseToken(token);
  if (!parsed) return null;
  const { sid, secret } = parsed;

  const session = await findSession(sid);
  const now = new Date();
  if (!session || session.revokedAt || session.expiresAt <= now) return null;
  if (!session.user.active || session.user.tokenVersion !== session.tokenVersion) return null;

  const next = nextSecret(sid, secret);
  const result = { sid, refreshToken: `${sid}.${next}`, user: session.user };

  let current = { tokenHash: session.tokenHash, rotatedAt: session.rotatedAt };
  if (sameHash(hashSecret(secret), current.tokenHash)) {
    const { count } = await prisma.staffSession.updateMany({
      where: { id: sid, tokenHash: current.tokenHash, revokedAt: null },
      data: {
        tokenHash: hashSecret(next),
        rotatedAt: now,
        expiresAt: new Date(now.getTime() + config.staffSessionIdleMs),
      },
    });
    if (count === 1) return result;
    // Parallel so'rov oldinroq almashtirdi (yoki sessiya yopildi) — yangi holatni o'qiymiz
    const fresh = await prisma.staffSession.findUnique({
      where: { id: sid },
      select: { tokenHash: true, rotatedAt: true, revokedAt: true },
    });
    if (!fresh || fresh.revokedAt) return null;
    current = fresh;
  }

  const isPreviousToken = sameHash(hashSecret(next), current.tokenHash);
  if (isPreviousToken && now.getTime() - current.rotatedAt.getTime() <= ROTATION_GRACE_MS) return result;

  console.warn(`[SESSION] Eski refresh token qayta ishlatildi — sessiya yopildi (xodim id: ${session.user.id})`);
  await closeSession(sid);
  void recordAudit({ userId: session.user.id, action: 'SESSION_REUSED', entity: AUTH_ENTITY, entityId: session.user.id, payload: { sessionIp: session.ip, sessionUserAgent: session.userAgent } });
  return null;
}

/** "Chiqish": faqat maxfiy qismi mos kelgan (amaldagi yoki bir qadam oldingi) token sessiyani yopadi. Yopilsa xodim ID si qaytadi. */
export async function closeStaffSession(token: string): Promise<number | null> {
  const parsed = parseToken(token);
  if (!parsed) return null;
  const session = await prisma.staffSession.findUnique({ where: { id: parsed.sid }, select: { tokenHash: true, userId: true } });
  if (!session) return null;
  const owns =
    sameHash(hashSecret(parsed.secret), session.tokenHash) ||
    sameHash(hashSecret(nextSecret(parsed.sid, parsed.secret)), session.tokenHash);
  if (!owns) return null;
  await closeSession(parsed.sid);
  return session.userId;
}

/** "Hamma qurilmadan chiqish": versiya oshadi — barcha access va refresh tokenlar darhol yaroqsiz. */
export async function closeAllStaffSessions(userId: number): Promise<void> {
  await prisma.$transaction([
    prisma.user.update({ where: { id: userId }, data: { tokenVersion: { increment: 1 } } }),
    prisma.staffSession.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } }),
  ]);
  invalidateStaffSession(userId);
}
