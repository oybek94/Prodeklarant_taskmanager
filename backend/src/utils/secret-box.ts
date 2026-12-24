import { createCipheriv, createDecipheriv, randomBytes } from 'crypto';

// Qayta o'qilishi kerak bo'lgan maxfiy matnlar (tashqi API parollari) uchun AES-256-GCM.
// Kalit faqat .env da (ECONTRACT_ENC_KEY, 64 hex belgi); foydalanuvchi parollari uchun emas — ular bcrypt.

const VERSION = 'v1';

function readKey(): Buffer | null {
  const hex = process.env.ECONTRACT_ENC_KEY?.trim() ?? '';
  return /^[0-9a-f]{64}$/i.test(hex) ? Buffer.from(hex, 'hex') : null;
}

function requireKey(): Buffer {
  const key = readKey();
  if (!key) throw new Error("ECONTRACT_ENC_KEY sozlanmagan yoki noto'g'ri");
  return key;
}

export const isSecretBoxReady = (): boolean => readKey() !== null;

export function encryptSecret(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', requireKey(), iv);
  const body = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  return [VERSION, iv.toString('base64'), cipher.getAuthTag().toString('base64'), body.toString('base64')].join(':');
}

export function decryptSecret(box: string): string {
  const [version, iv, tag, body] = box.split(':');
  if (version !== VERSION || !iv || !tag || body === undefined) throw new Error("Shifrlangan matn formati noto'g'ri");
  const decipher = createDecipheriv('aes-256-gcm', requireKey(), Buffer.from(iv, 'base64'), { authTagLength: 16 });
  decipher.setAuthTag(Buffer.from(tag, 'base64'));
  return Buffer.concat([decipher.update(Buffer.from(body, 'base64')), decipher.final()]).toString('utf8');
}
