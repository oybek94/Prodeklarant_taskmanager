import { Router, type CookieOptions, type Request, type Response } from 'express';
import { z } from 'zod';
import { prisma } from '../prisma';
import { config } from '../config';
import { recordAuthEvent } from '../services/audit.service';
import { openStaffSession } from '../services/staff-session.service';
import {
  googleAuthUrl,
  isGoogleLoginEnabled,
  EmailNotVerifiedError,
  newGoogleLoginAttempt,
  verifiedGoogleEmail,
  type GoogleLoginAttempt,
} from '../services/google-login.service';
import { readCookie, setRefreshCookie } from '../utils/refresh-cookie';

const isProduction = process.env.NODE_ENV === 'production';
const ATTEMPT_COOKIE = isProduction ? '__Secure-pd_google' : 'pd_google';
const attemptCookieOptions: CookieOptions = {
  httpOnly: true,
  secure: isProduction,
  // Strict bo'lmaydi: Google'dan qaytish boshqa saytdan o'tish hisoblanadi va cookie kelmay qolardi
  sameSite: 'lax',
  path: '/api/auth/google',
};
const ATTEMPT_TTL_MS = 10 * 60 * 1000;

const callbackSchema = z.object({ code: z.string().min(1).max(2048), state: z.string().min(1).max(200) });

type LoginResult = 'ok' | 'not_allowed' | 'not_verified' | 'expired' | 'failed';
const backToLogin = (res: Response, result: LoginResult): void => res.redirect(302, `/login?google=${result}`);

const readAttempt = (req: Request): GoogleLoginAttempt | null => {
  const parts = (readCookie(req, ATTEMPT_COOKIE) ?? '').split('.');
  if (parts.length !== 3 || parts.some((part) => !part)) return null;
  const [state, nonce, verifier] = parts;
  return { state, nonce, verifier };
};

/**
 * "Google orqali kirish". Google faqat akkaunt egasini tasdiqlaydi; kimga ruxsat borligini
 * admin xodim kartasida yozgan `User.googleEmail` hal qiladi — ro'yxatda yo'q manzil kira olmaydi.
 */
export const createGoogleLoginRouter = (): Router => {
  const router = Router();

  router.get('/enabled', (_req, res) => {
    res.json({ enabled: isGoogleLoginEnabled(), passwordLogin: config.passwordLoginEnabled });
  });

  router.get('/', (_req, res) => {
    if (!isGoogleLoginEnabled()) return backToLogin(res, 'failed');
    const attempt = newGoogleLoginAttempt();
    res.cookie(ATTEMPT_COOKIE, `${attempt.state}.${attempt.nonce}.${attempt.verifier}`, {
      ...attemptCookieOptions,
      maxAge: ATTEMPT_TTL_MS,
    });
    res.setHeader('Cache-Control', 'no-store');
    return res.redirect(302, googleAuthUrl(attempt));
  });

  router.get('/callback', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const attempt = readAttempt(req);
    res.clearCookie(ATTEMPT_COOKIE, attemptCookieOptions); // bir martalik
    if (!isGoogleLoginEnabled()) return backToLogin(res, 'failed');
    if (!attempt) return backToLogin(res, 'expired');
    const query = callbackSchema.safeParse(req.query);
    if (!query.success || query.data.state !== attempt.state) return backToLogin(res, 'failed');

    try {
      const googleEmail = await verifiedGoogleEmail(query.data.code, attempt);
      const user = await prisma.user.findUnique({
        where: { googleEmail },
        select: { id: true, active: true, tokenVersion: true },
      });
      if (!user || !user.active) {
        console.warn(`[GOOGLE] Ruxsatsiz kirish urinishi rad etildi (IP: ${req.ip ?? '-'})`);
        void recordAuthEvent(req, 'LOGIN_DENIED', user?.id ?? null, { via: 'google', googleEmail });
        return backToLogin(res, 'not_allowed');
      }
      const session = await openStaffSession({
        userId: user.id,
        tokenVersion: user.tokenVersion,
        ip: req.ip,
        userAgent: req.get('user-agent'),
      });
      setRefreshCookie(res, session.refreshToken);
      void recordAuthEvent(req, 'LOGIN', user.id, { via: 'google' });
      return backToLogin(res, 'ok');
    } catch (error) {
      if (error instanceof EmailNotVerifiedError) return backToLogin(res, 'not_verified');
      console.error('[GOOGLE] Kirish xatosi:', error instanceof Error ? error.message : error);
      return backToLogin(res, 'failed');
    }
  });

  return router;
};
