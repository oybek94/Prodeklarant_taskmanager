import { prisma } from '../prisma';

/**
 * Qo'shimcha maydonlar joylashuvi (tartibi, jadval tepasida yoki ostida, yashirilganlari) invoys bilan
 * saqlanadi, yangi invoys esa shu shartnomada OXIRGI belgilangan joylashuvni oladi. Qaysi biri oxirgi
 * ekanini `fieldLayoutAt` aytadi: uni faqat server, joylashuv o'zgarganda qo'yadi. `updatedAt` yaramaydi —
 * eski invoysning og'irligi tuzatilsa ham o'zgaradi.
 */
export interface FieldLayout {
  /** Yo'q bo'lsa — hali belgilanmagan, shartnomaning oxirgi invoysidagi holat */
  fieldLayoutAt?: string;
  fieldPlacement: Record<string, unknown>;
  additionalFieldsOrder: unknown[];
  visibleAdditionalInfoFields: Record<string, false>;
  /** Eski yozuvlarda xodim maydoni `custom_<id>` bilan yozilgan; id har invoysda boshqa, yorlig'i shu yerdan topiladi */
  customFields: FieldName[];
  packingCustomFields: FieldName[];
}
interface FieldName { id: string; label: string }

const asRecord = (value: unknown): Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {};

const placementEntries = (info: Record<string, unknown>) =>
  Object.entries(asRecord(info.fieldPlacement)).sort(([a], [b]) => (a < b ? -1 : 1));
const orderOf = (info: Record<string, unknown>): unknown[] =>
  Array.isArray(info.additionalFieldsOrder) ? info.additionalFieldsOrder : [];
/** Faqat yashirilganlari: ko'z bosilib qaytarilsa yozuv {a: true} bo'ladi, ma'no esa bo'sh yozuv bilan bir xil */
const hiddenKeys = (info: Record<string, unknown>): string[] =>
  Object.entries(asRecord(info.visibleAdditionalInfoFields)).filter(([, visible]) => visible === false).map(([key]) => key).sort();
const fieldNames = (value: unknown): FieldName[] =>
  Array.isArray(value) ? value.map(asRecord).map(({ id, label }) => ({ id: String(id ?? ''), label: String(label ?? '') })) : [];
const layoutKey = (info: Record<string, unknown>): string =>
  JSON.stringify([placementEntries(info), orderOf(info), hiddenKeys(info)]);

/** Saqlanadigan additionalInfo ga qo'shiladigan belgi: joylashuv o'zgarmasa eskisi qoladi */
export function fieldLayoutStamp(prevInfo: unknown, nextInfo: unknown, now: Date = new Date()): { fieldLayoutAt?: string } {
  const [prev, next] = [asRecord(prevInfo), asRecord(nextInfo)];
  if (layoutKey(prev) !== layoutKey(next)) return { fieldLayoutAt: now.toISOString() };
  return typeof prev.fieldLayoutAt === 'string' ? { fieldLayoutAt: prev.fieldLayoutAt } : {};
}

/** Yangi invoys o'zidan oldingisining joylashuvi bilan saqlanadi, shuning uchun oxirgisi doim shular ichida */
const RECENT_INVOICES = 20;

/** Shartnomada oxirgi belgilangan joylashuv; hali belgilanmagan bo'lsa oxirgi invoysdagisi; invoys yo'q bo'lsa null */
export async function contractFieldLayout(contractId: number): Promise<FieldLayout | null> {
  const invoices = await prisma.invoice.findMany({
    where: { contractId, additionalInfo: { path: ['fieldLayoutAt'], string_starts_with: '2' } },
    orderBy: { updatedAt: 'desc' },
    take: RECENT_INVOICES,
    select: { additionalInfo: true },
  });
  const marked = invoices
    .map((invoice) => asRecord(invoice.additionalInfo))
    .sort((a, b) => String(b.fieldLayoutAt).localeCompare(String(a.fieldLayoutAt)))[0];
  const last = marked ? null : await prisma.invoice.findFirst({
    where: { contractId },
    orderBy: { createdAt: 'desc' },
    select: { additionalInfo: true },
  });
  if (!marked && !last) return null;

  const info = marked ?? asRecord(last?.additionalInfo);
  return {
    ...(marked && { fieldLayoutAt: String(marked.fieldLayoutAt) }),
    fieldPlacement: asRecord(info.fieldPlacement),
    additionalFieldsOrder: orderOf(info),
    visibleAdditionalInfoFields: Object.fromEntries(hiddenKeys(info).map((key) => [key, false as const])),
    customFields: fieldNames(info.customFields),
    packingCustomFields: fieldNames(info.packingCustomFields),
  };
}
