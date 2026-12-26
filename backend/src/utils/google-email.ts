import { z } from 'zod';

export const GOOGLE_EMAIL_TAKEN_MESSAGE = 'Bu Google manzili boshqa xodimga biriktirilgan';

export const normalizeGoogleEmail = (email: string): string => email.trim().toLowerCase();

/** Forma maydoni: berilmagan — o'zgarmaydi, bo'sh satr — Google bilan kirish o'chiriladi (null) */
export const googleEmailField = z
  .union([z.string().trim().email("Google manzili noto'g'ri"), z.literal(''), z.null()])
  .optional()
  .transform((value) => (value === undefined ? undefined : value ? normalizeGoogleEmail(value) : null));
