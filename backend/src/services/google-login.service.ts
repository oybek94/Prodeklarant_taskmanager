import { createHash, randomBytes } from 'crypto';
import { z } from 'zod';
import { config } from '../config';
import { normalizeGoogleEmail } from '../utils/google-email';

const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const ISSUERS = ['https://accounts.google.com', 'accounts.google.com'];
const REQUEST_TIMEOUT_MS = 10_000;
const CLOCK_SKEW_SEC = 60;

const randomToken = (): string => randomBytes(32).toString('base64url');

export interface GoogleLoginAttempt {
  /** So'rov aynan shu brauzerdan boshlangani (CSRF) */
  state: string;
  /** id_token aynan shu urinish uchun berilgani */
  nonce: string;
  /** PKCE: kodni ushlab olgan odam uni almashtira olmaydi */
  verifier: string;
}

export const isGoogleLoginEnabled = (): boolean => !!config.google.clientId && !!config.google.clientSecret;

export const newGoogleLoginAttempt = (): GoogleLoginAttempt => ({
  state: randomToken(),
  nonce: randomToken(),
  verifier: randomToken(),
});

export const googleAuthUrl = (attempt: GoogleLoginAttempt): string =>
  `${AUTH_URL}?${new URLSearchParams({
    client_id: config.google.clientId,
    redirect_uri: config.google.redirectUri,
    response_type: 'code',
    scope: 'openid email',
    state: attempt.state,
    nonce: attempt.nonce,
    code_challenge: createHash('sha256').update(attempt.verifier).digest('base64url'),
    code_challenge_method: 'S256',
    // Umumiy kompyuterda boshqa xodimning akkaunti bilan jimgina kirib ketmasin
    prompt: 'select_account',
  })}`;

/** Akkaunt haqiqiy, lekin Gmail/Workspace manzilida emas — xodimga boshqa akkaunt tanlash aytiladi */
export class NotGmailError extends Error {}

const tokenResponseSchema = z.object({ id_token: z.string() });
const claimsSchema = z.object({
  iss: z.string(),
  aud: z.string(),
  exp: z.number(),
  nonce: z.string(),
  email: z.string().email(),
  email_verified: z.boolean(),
  hd: z.string().optional(),
});

/**
 * Kodni Google'da id_token'ga almashtirib, tasdiqlangan emailni qaytaradi. Token to'g'ridan-to'g'ri
 * Google'dan TLS orqali olinadi, shuning uchun imzo emas, da'volar tekshiriladi (OIDC Core 3.1.3.7).
 * Har qanday nomuvofiqlikda xato tashlaydi.
 */
export async function verifiedGoogleEmail(code: string, attempt: GoogleLoginAttempt): Promise<string> {
  const response = await fetch(TOKEN_URL, {
    method: 'POST',
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      client_id: config.google.clientId,
      client_secret: config.google.clientSecret,
      redirect_uri: config.google.redirectUri,
      code_verifier: attempt.verifier,
    }),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (!response.ok) {
    const { error } = (await response.json().catch(() => ({}))) as { error?: unknown };
    throw new Error(`Google token so'rovi rad etildi: ${response.status} ${typeof error === 'string' ? error : ''}`);
  }
  const { id_token: idToken } = tokenResponseSchema.parse(await response.json());
  const claims = claimsSchema.parse(JSON.parse(Buffer.from(idToken.split('.')[1] ?? '', 'base64url').toString('utf8')));

  if (!ISSUERS.includes(claims.iss) || claims.aud !== config.google.clientId) throw new Error('id_token begona ilovaniki');
  if (claims.exp + CLOCK_SKEW_SEC < Date.now() / 1000) throw new Error("id_token muddati o'tgan");
  if (claims.nonce !== attempt.nonce) throw new Error('id_token boshqa urinishniki');
  const email = normalizeGoogleEmail(claims.email);
  // Google faqat @gmail.com va Workspace (hd) manzillariga o'zi javob beradi; boshqa pochtaga
  // ochilgan Google akkaunti egasi keyin o'zgargan bo'lishi mumkin
  if (!claims.email_verified || !(email.endsWith('@gmail.com') || claims.hd)) throw new NotGmailError();
  return email;
}
