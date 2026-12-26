import type { Response } from 'express';
import { prisma } from '../prisma';
import type { AuthRequest } from '../middleware/auth';
import { comparePassword } from './hash';
import { createLoginAttemptLimiter } from './login-attempts';

const LOCK_MINUTES = 15;
const attempts = createLoginAttemptLimiter({ maxFailures: 5, windowMs: LOCK_MINUTES * 60 * 1000 });

/**
 * O'ta muhim amal oldidan xodimning o'z parolini qayta tekshiradi: o'g'irlangan token bilan
 * bajarib bo'lmaydi. Noto'g'ri bo'lsa javobni o'zi yuboradi va false qaytaradi.
 * 401 emas, 403: 401 frontendda "sessiya tugadi" degani. `code` bo'yicha frontend parol oynasini ochadi.
 */
export async function confirmPassword(req: AuthRequest, res: Response, password: unknown): Promise<boolean> {
  if (!req.user) {
    res.status(401).json({ error: 'Unauthorized' });
    return false;
  }
  if (typeof password !== 'string' || password.length === 0 || password.length > 200) {
    res.status(400).json({ error: 'Parolingizni kiriting', code: 'PASSWORD_REQUIRED' });
    return false;
  }
  const key = String(req.user.id);
  if (attempts.isBlocked(key)) {
    res.status(429).json({ error: `Juda ko'p noto'g'ri urinish. ${LOCK_MINUTES} daqiqadan keyin qayta urinib ko'ring.` });
    return false;
  }
  // bcrypt'dan oldin hisoblanadi — parallel so'rovlar chegaradan o'tib ketmasin
  attempts.recordFailure(key);
  const user = await prisma.user.findUnique({ where: { id: req.user.id }, select: { passwordHash: true } });
  if (!user || !(await comparePassword(password, user.passwordHash))) {
    res.status(403).json({ error: "Parol noto'g'ri", code: 'PASSWORD_INVALID' });
    return false;
  }
  attempts.reset(key);
  return true;
}
