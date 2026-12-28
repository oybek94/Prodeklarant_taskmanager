import { Prisma } from '@prisma/client';

/** `2026/014` ko'rinishidagi raqamdan tartib qismini ajratadi. Mos kelmasa null. */
function sequenceOf(number: string, year: number): number | null {
  const match = /^(\d{4})\/(\d+)$/.exec(number.trim());
  if (!match) return null;
  if (Number(match[1]) !== year) return null;
  return Number(match[2]);
}

/**
 * Shu yildagi eng katta tartib raqamdan keyingisini qaytaradi.
 * Tartib qismi kamida 3 xonali qilib to'ldiriladi (`2026/007`).
 */
export function nextAgreementNumber(year: number, existing: string[]): string {
  const max = existing.reduce((acc, n) => {
    const seq = sequenceOf(n, year);
    return seq !== null && seq > acc ? seq : acc;
  }, 0);
  return `${year}/${String(max + 1).padStart(3, '0')}`;
}

const FIELD_LABELS: Record<string, string> = {
  clientId: 'Mijoz (ID)',
  agreementNumber: 'Shartnoma raqami',
  agreementDate: 'Sana',
  status: 'Holat',
  customerName: 'Korxona',
  customerInn: 'STIR',
  customerAddress: 'Manzil',
  customerDirector: 'Rahbar',
  customerBankName: 'Bank',
  customerBankAccount: 'Hisob raqami',
  customerMfo: 'MFO',
  customerPhone: 'Telefon',
  customerEmail: 'Pochta',
  customerRequisites: 'Rekvizitlar',
  includeSeal: 'Muhr',
  paymentModel: "To'lov modeli",
  monthlyDueDay: "Oylik to'lov kuni",
  perCountThreshold: 'Xizmat soni chegarasi',
  perCountDueDays: "Xizmat soni bo'yicha muddat (kun)",
  perAmountThreshold: 'Summa chegarasi',
  perAmountDueDays: "Summa bo'yicha muddat (kun)",
  creditLimit: 'Kredit limiti',
  prepaidRevertDays: "Oldindan to'lovga qaytish (kun)",
  pricingMode: 'Narx turi',
  mainTariffBhm: 'Asosiy tarif (BHM)',
  mainTariffUzs: "Asosiy tarif (so'm)",
  tariffs: 'Tariflar jadvali',
  vatPayer: "QQS to'lovchi",
};
const MAX_VALUE_LENGTH = 1000;

/** Kalitlar tartiblanadi: jsonb tartibni saqlamaydi, tartib farqi o'zgarish emas */
const canonical = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(canonical);
  if (typeof value !== 'object' || value === null) return value;
  return Object.fromEntries(
    Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1)).map(([key, inner]) => [key, canonical(inner)]),
  );
};

const asText = (value: unknown): string => {
  if (value === null || value === undefined || value === '') return '—';
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === 'object' && !Prisma.Decimal.isDecimal(value)) return JSON.stringify(canonical(value));
  return String(value);
};

/** Jadvaldan faqat farq qilgan qatorlar: uzun ro'yxat qirqilganda o'zgargan joy yo'qolmasin */
const rowsMissingIn = (rows: unknown[], others: unknown[]): unknown[] => {
  const known = new Set(others.map(asText));
  return rows.filter((row) => !known.has(asText(row)));
};

/** Tahrirda haqiqatan o'zgargan maydonlar — jurnal uchun (eski va yangi qiymat) */
export function agreementChanges(
  before: object,
  after: object,
  fields: string[],
): Array<{ fieldLabel: string; oldValue: string; newValue: string }> {
  const previous = before as Record<string, unknown>;
  const current = after as Record<string, unknown>;
  return fields.flatMap((field) => {
    const [was, now] = [previous[field], current[field]];
    if (asText(was) === asText(now)) return [];
    const byRow = Array.isArray(was) && Array.isArray(now);
    const oldValue = asText(byRow ? rowsMissingIn(was, now) : was);
    const newValue = asText(byRow ? rowsMissingIn(now, was) : now);
    return [{
      fieldLabel: FIELD_LABELS[field] ?? field,
      oldValue: oldValue.slice(0, MAX_VALUE_LENGTH),
      newValue: newValue.slice(0, MAX_VALUE_LENGTH),
    }];
  });
}
