import { prisma } from '../prisma';

/**
 * Qo'shimcha maydonlar joylashuvi (tartibi, jadval tepasida yoki ostida) invoys bilan saqlanadi,
 * yangi invoys esa shu shartnomada OXIRGI belgilangan joylashuvni oladi. Qaysi biri oxirgi ekanini
 * `fieldLayoutAt` aytadi: uni faqat server, joylashuv o'zgarganda qo'yadi. `updatedAt` yaramaydi —
 * eski invoysning og'irligi tuzatilsa ham o'zgaradi.
 */
export interface FieldLayout {
  fieldPlacement?: unknown;
  additionalFieldsOrder?: unknown;
}

const asRecord = (value: unknown): Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {};

const placementEntries = (info: Record<string, unknown>) =>
  Object.entries(asRecord(info.fieldPlacement)).sort(([a], [b]) => (a < b ? -1 : 1));
const orderOf = (info: Record<string, unknown>): unknown[] =>
  Array.isArray(info.additionalFieldsOrder) ? info.additionalFieldsOrder : [];
const layoutKey = (info: Record<string, unknown>): string => JSON.stringify([placementEntries(info), orderOf(info)]);

/** Saqlanadigan additionalInfo ga qo'shiladigan belgi: joylashuv o'zgarmasa eskisi qoladi */
export function fieldLayoutStamp(prevInfo: unknown, nextInfo: unknown, now: Date = new Date()): { fieldLayoutAt?: string } {
  const [prev, next] = [asRecord(prevInfo), asRecord(nextInfo)];
  if (layoutKey(prev) !== layoutKey(next)) return { fieldLayoutAt: now.toISOString() };
  return typeof prev.fieldLayoutAt === 'string' ? { fieldLayoutAt: prev.fieldLayoutAt } : {};
}

/** Yangi invoys o'zidan oldingisining joylashuvi bilan saqlanadi, shuning uchun oxirgisi doim shular ichida */
const RECENT_INVOICES = 20;

/** Shartnomada oxirgi belgilangan joylashuv; hali belgilanmagan bo'lsa null */
export async function contractFieldLayout(contractId: number): Promise<FieldLayout | null> {
  const invoices = await prisma.invoice.findMany({
    where: { contractId, additionalInfo: { path: ['fieldLayoutAt'], string_starts_with: '2' } },
    orderBy: { updatedAt: 'desc' },
    take: RECENT_INVOICES,
    select: { additionalInfo: true },
  });
  const latest = invoices
    .map((invoice) => asRecord(invoice.additionalInfo))
    .sort((a, b) => String(b.fieldLayoutAt).localeCompare(String(a.fieldLayoutAt)))[0];
  return latest ? { fieldPlacement: asRecord(latest.fieldPlacement), additionalFieldsOrder: orderOf(latest) } : null;
}
