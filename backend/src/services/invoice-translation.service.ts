import { Prisma } from '@prisma/client';
import { prisma } from '../prisma';
import { translateTexts, translationProblem } from './translate.service';

/**
 * Inglizcha invoys tarjimalari keshi — `Invoice.additionalInfo.translatedRequisitesEn`.
 *
 * Yozuv MATN bo'yicha topiladi, maydon kaliti bo'yicha emas: invoys saqlanganda tovar qatorlari
 * o'chirilib yangi id bilan yoziladi va id li kalit har safar eskirardi. Matn topilmasa shu
 * mijozning oldingi invoyslaridan qidiriladi — rekvizit va tovar nomlari deyarli bir xil, va
 * korxona nomi har invoysda bir xil yozilishi kerak.
 */
const CACHE_KEY = 'translatedRequisitesEn';
const RECENT_INVOICES = 10;

/** AI kunlik chegarasi tugagan — matni foydalanuvchiga ko'rsatiladi */
export class TranslationQuotaError extends Error {}

const asRecord = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};

/** Hozirgi yozuv — `[{source, translated}]`; 2026-12-29 gacha — `{maydon: {source, translated}}` */
function readCache(additionalInfo: unknown): Map<string, string> {
  const cache = new Map<string, string>();
  for (const entry of Object.values(asRecord(additionalInfo)[CACHE_KEY] ?? {})) {
    const { source, translated } = asRecord(entry);
    if (typeof source === 'string' && typeof translated === 'string' && !translationProblem(source, translated)) {
      cache.set(source, translated);
    }
  }
  return cache;
}

async function findInRecentInvoices(invoice: { id: number; clientId: number }, sources: string[]): Promise<Map<string, string>> {
  const recent = await prisma.invoice.findMany({
    where: { clientId: invoice.clientId, id: { not: invoice.id }, additionalInfo: { path: [CACHE_KEY], not: Prisma.AnyNull } },
    orderBy: { id: 'desc' },
    take: RECENT_INVOICES,
    select: { additionalInfo: true },
  });
  const caches = recent.map((row) => readCache(row.additionalInfo));
  const found = new Map<string, string>();
  for (const source of sources) {
    const translated = caches.find((cache) => cache.has(source))?.get(source);
    if (translated) found.set(source, translated);
  }
  return found;
}

/**
 * AI javobi soniyalab kutiladi, shu orada invoysni kimdir saqlagan bo'lishi mumkin. Shuning uchun
 * `additionalInfo` qaytadan o'qiladi va faqat o'zgarmagan bo'lsa yoziladi (aks holda yangi
 * ma'lumot eskisi bilan bosib yozilardi). `updatedAt` saqlanadi — PDF olish invoysni o'zgartirmaydi.
 */
async function saveCache(invoiceId: number, added: Map<string, string>): Promise<void> {
  try {
    const fresh = await prisma.invoice.findUnique({ where: { id: invoiceId }, select: { additionalInfo: true, updatedAt: true } });
    if (!fresh) return;
    const cache = [...new Map([...readCache(fresh.additionalInfo), ...added])].map(([source, translated]) => ({ source, translated }));
    await prisma.invoice.updateMany({
      where: { id: invoiceId, updatedAt: fresh.updatedAt },
      data: {
        additionalInfo: { ...asRecord(fresh.additionalInfo), [CACHE_KEY]: cache } as Prisma.InputJsonValue,
        updatedAt: fresh.updatedAt,
      },
    });
  } catch (error) {
    // Kesh yozilmasa ham tarjima tayyor — keyingi safar qayta so'raladi, xolos
    console.error('Tarjima keshini yozishda xato:', error instanceof Error ? error.message : error);
  }
}

/**
 * Inglizcha PDF uchun tarjimalar (`{kalit: tarjima}`). Tarjima qilib bo'lmagan matn javobda
 * bo'lmaydi. `quotaError` faqat AI haqiqatan kerak bo'lganda so'raladi.
 */
export async function translateInvoiceTexts(
  invoice: { id: number; clientId: number; additionalInfo: unknown },
  texts: Record<string, string>,
  quotaError: () => string | null,
): Promise<Record<string, string>> {
  const known = readCache(invoice.additionalInfo);
  const sources = [...new Set(Object.values(texts).map((text) => text.trim()).filter(Boolean))];

  const notCached = sources.filter((source) => !known.has(source));
  if (notCached.length > 0) {
    const added = await findInRecentInvoices(invoice, notCached);
    const missing = notCached.filter((source) => !added.has(source));
    if (missing.length > 0) {
      const limit = quotaError();
      if (limit) throw new TranslationQuotaError(limit);
      for (const [source, translated] of await translateTexts(missing)) added.set(source, translated);
    }
    if (added.size > 0) await saveCache(invoice.id, added);
    for (const [source, translated] of added) known.set(source, translated);
  }

  const translations: Record<string, string> = {};
  for (const [key, text] of Object.entries(texts)) {
    const translated = known.get(text.trim());
    if (translated) translations[key] = translated;
  }
  return translations;
}
