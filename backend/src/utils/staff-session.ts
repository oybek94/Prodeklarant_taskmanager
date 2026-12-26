import { prisma } from '../prisma';

/**
 * Xodim sessiyasining yaroqliligi: token ichidagi `tv` bazadagi `User.tokenVersion` ga teng
 * va xodim faol bo'lishi shart. Parol/rol/filial o'zgarsa yoki xodim bloklansa versiya
 * oshadi — ilgari berilgan tokenlar (30 kunlik refresh ham) darhol yaroqsiz bo'ladi.
 *
 * Har so'rovga bazaga bormaslik uchun natija qisqa muddat keshlanadi. Shu jarayondagi
 * o'zgarish `invalidateStaffSession` bilan darhol tozalanadi; boshqa jarayonlar (pm2
 * klaster) uchun kechikish eng ko'pi bilan CACHE_TTL_MS.
 */
const CACHE_TTL_MS = 15_000;
const CACHE_MAX_ENTRIES = 5_000;

interface SessionSnapshot {
  tokenVersion: number;
  active: boolean;
}

const cache = new Map<number, { snapshot: SessionSnapshot | null; expiresAt: number }>();

const loadSnapshot = async (userId: number): Promise<SessionSnapshot | null> => {
  const hit = cache.get(userId);
  if (hit && hit.expiresAt > Date.now()) return hit.snapshot;

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { tokenVersion: true, active: true },
  });
  if (cache.size >= CACHE_MAX_ENTRIES) cache.clear();
  cache.set(userId, { snapshot: user, expiresAt: Date.now() + CACHE_TTL_MS });
  return user;
};

interface DeviceSessionSnapshot {
  userId: number;
  revokedAt: Date | null;
}

const deviceCache = new Map<string, { snapshot: DeviceSessionSnapshot | null; expiresAt: number }>();

const loadDeviceSession = async (sid: string): Promise<DeviceSessionSnapshot | null> => {
  const hit = deviceCache.get(sid);
  if (hit && hit.expiresAt > Date.now()) return hit.snapshot;

  const session = await prisma.staffSession.findUnique({
    where: { id: sid },
    select: { userId: true, revokedAt: true },
  });
  if (deviceCache.size >= CACHE_MAX_ENTRIES) deviceCache.clear();
  deviceCache.set(sid, { snapshot: session, expiresAt: Date.now() + CACHE_TTL_MS });
  return session;
};

/**
 * Token amalda bo'lishi uchun xodim faol, versiyasi mos VA qurilma sessiyasi (`sid`) ochiq bo'lishi shart.
 * `sid`siz token (sessiyalar joriy qilinishidan oldingi) qabul qilinmaydi — xodim bir marta qayta kiradi.
 * Baza xatosi chaqiruvchiga uzatiladi.
 */
export const isStaffSessionValid = async (
  userId: number,
  tokenVersion: number | undefined,
  sid: string | undefined,
): Promise<boolean> => {
  if (!sid) return false;
  const [snapshot, device] = await Promise.all([loadSnapshot(userId), loadDeviceSession(sid)]);
  if (!snapshot || !snapshot.active || snapshot.tokenVersion !== (tokenVersion ?? 0)) return false;
  return !!device && device.userId === userId && device.revokedAt === null;
};

type RevokeListener = (userId: number) => void;
const revokeListeners: RevokeListener[] = [];

/** Sessiya bekor qilinganda chaqiriladi (masalan, ochiq socket ulanishlarini uzish uchun). */
export const onStaffSessionRevoked = (listener: RevokeListener): void => {
  revokeListeners.push(listener);
};

/** Xodimning kirish huquqi o'zgargan/o'chirilgan: keshni tozalaydi va tinglovchilarni xabardor qiladi. */
export const invalidateStaffSession = (userId: number): void => {
  cache.delete(userId);
  for (const listener of revokeListeners) {
    try {
      listener(userId);
    } catch (err) {
      console.error('Staff session revoke listener error:', err instanceof Error ? err.message : err);
    }
  }
};

type CloseListener = (sid: string) => void;
const closeListeners: CloseListener[] = [];

/** Bitta qurilmadagi sessiya yopilganda chaqiriladi ("Chiqish"). */
export const onDeviceSessionClosed = (listener: CloseListener): void => {
  closeListeners.push(listener);
};

/** Bitta qurilma sessiyasi yopildi: keshni tozalaydi va o'sha sessiya socketlarini uzdiradi. */
export const invalidateDeviceSession = (sid: string): void => {
  deviceCache.delete(sid);
  for (const listener of closeListeners) {
    try {
      listener(sid);
    } catch (err) {
      console.error('Device session close listener error:', err instanceof Error ? err.message : err);
    }
  }
};

const closeAllListeners: (() => void)[] = [];

/** Hamma xodim sessiyasi birdan yopilganda chaqiriladi (baza zaxiradan tiklanganda). */
export const onAllStaffSessionsClosed = (listener: () => void): void => {
  closeAllListeners.push(listener);
};

export const invalidateAllStaffSessions = (): void => {
  clearStaffSessionCache();
  for (const listener of closeAllListeners) {
    try {
      listener();
    } catch (err) {
      console.error('All sessions close listener error:', err instanceof Error ? err.message : err);
    }
  }
};

export const clearStaffSessionCache = (): void => {
  cache.clear();
  deviceCache.clear();
};
