import type { Prisma } from '@prisma/client';

/**
 * Kelishuv summasi, qarz va narxlar faqat ADMIN'ga ko'rinadi. Maydonlar ro'yxat emas, nom boshlanishi bo'yicha
 * yashiriladi: bitta summa bazada 4-5 ustunda (asl, so'mda, eski nomli) yotadi va qo'lda yozilgan ro'yxatda
 * `dealAmountInUzs` va `creditLimit` tushib qolgan edi.
 */
const CLIENT_MONEY = /^(dealAmount|initialDebt|creditLimit|serviceFee)/;
const CURRENCY_FIELD = /currency$/i;
/** Mijoz Telegram guruhini ulash kodi — /clients/:id/bot-link kabi faqat ADMIN'ga */
const CLIENT_SECRETS = new Set(['botLinkCode', 'botLinkCodeExpiresAt']);

/** Summalar 0 bo'ladi (interfeys son kutadi), valyuta va boshqa maydonlar o'zgarmaydi */
export function hideClientMoney<T extends object>(client: T): T {
  const entries = Object.entries(client)
    .filter(([key]) => !CLIENT_SECRETS.has(key))
    .map(([key, value]) => {
      if (key === 'contractPaymentType') return [key, 'CASH_ALL_INCLUSIVE'];
      if (key.endsWith('_source')) return [key, null];
      return [key, CLIENT_MONEY.test(key) && !CURRENCY_FIELD.test(key) ? 0 : value];
    });
  return Object.fromEntries(entries) as T;
}

/** Vazifadagi narx nusxalari (snapshot...) olib tashlanadi; bojxona to'lovi xodimga Deklaratsiya bosqichida kerak */
export const isHiddenTaskPrice = (key: string): boolean => key.startsWith('snapshot') && !key.startsWith('snapshotCustomsPayment');

export function hideTaskPrices(task: object): Record<string, unknown> {
  return Object.fromEntries(Object.entries(task).filter(([key]) => !isHiddenTaskPrice(key)));
}

/** Invoys javobidagi mijoz: faqat nomi (kelishuv summasi, qarz va boshqa kartochka ma'lumotlari chiqmasin) */
export const invoiceClientSelect = { id: true, name: true } satisfies Prisma.ClientSelect;
