import type { CookieOptions, Request, Response } from 'express';
import { config } from '../config';
import { isOriginAllowed, parseAllowedOrigins } from '../config/cors';

/**
 * Xodimning refresh tokeni faqat shu cookie'da: httpOnly — sahifadagi skript (XSS) o'qiy olmaydi,
 * SameSite=Strict + tor `path` — boshqa saytdan yoki boshqa so'rovlar bilan yuborilmaydi.
 */
const isProduction = process.env.NODE_ENV === 'production';
export const REFRESH_COOKIE_NAME = isProduction ? '__Secure-pd_refresh' : 'pd_refresh';

const baseOptions: CookieOptions = {
  httpOnly: true,
  secure: isProduction,
  sameSite: 'strict',
  path: '/api/auth',
};

export const setRefreshCookie = (res: Response, token: string): void => {
  res.cookie(REFRESH_COOKIE_NAME, token, { ...baseOptions, maxAge: config.staffSessionIdleMs });
};

export const clearRefreshCookie = (res: Response): void => {
  res.clearCookie(REFRESH_COOKIE_NAME, baseOptions);
};

export const readCookie = (req: Request, name: string): string | null => {
  for (const part of (req.headers.cookie ?? '').split(';')) {
    const index = part.indexOf('=');
    if (index > 0 && part.slice(0, index).trim() === name) return part.slice(index + 1).trim() || null;
  }
  return null;
};

export const readRefreshCookie = (req: Request): string | null => readCookie(req, REFRESH_COOKIE_NAME);

/** SameSite qo'shni subdomenlarni (masalan my.prodeklarant.uz) to'smaydi — Origin alohida tekshiriladi. */
export const isTrustedOrigin = (req: Request): boolean =>
  isOriginAllowed(req.headers.origin, parseAllowedOrigins(process.env.ALLOWED_ORIGINS), isProduction);
