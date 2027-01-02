import type { InvoiceItem } from './types';
import { getInvoiceDateError } from './invoiceUtils';

type ItemErrorColumn = 'tnved' | 'name' | 'package' | 'shtCount' | 'packagesCount' | 'gross' | 'net' | 'unitPrice';
export type ItemErrors = Partial<Record<ItemErrorColumn, string>>;

/** Saqlashga to'siq bo'layotgan birinchi xato. `row` bo'lmasa — invoys raqami, sana yoki bo'sh ro'yxat. */
export interface InvoiceProblem {
  message: string;
  row?: number;
  column?: ItemErrorColumn;
}

const EPS = 1e-6;
const positive = (value: unknown) => Number(value) > 0;

const weightErrors = (item: InvoiceItem): ItemErrors => {
  const gross = positive(item.grossWeight);
  const net = positive(item.netWeight);
  if (!gross || !net) return { ...(!gross && { gross: 'Bruttoni kiriting' }), ...(!net && { net: 'Nettoni kiriting' }) };
  const diff = Number(item.netWeight) - Number(item.grossWeight);
  if (diff > EPS) return { net: 'Bruttodan katta bo‘lmasin' };
  // Qadoqsiz (Навалом) tovarda netto bruttoga teng bo'lishi tabiiy
  const inBulk = item.packageType?.trim().toLowerCase() === 'навалом';
  return !inBulk && Math.abs(diff) < EPS ? { net: 'Brutto bilan teng bo‘lmasin' } : {};
};

/** Jami = narx × miqdor; miqdor qaysi ustundan olinishi birlikka bog'liq (calculateTotalPrice) */
const priceErrors = (item: InvoiceItem): ItemErrors => {
  if (!positive(item.unitPrice)) return { unitPrice: 'Narxni kiriting' };
  if (positive(item.totalPrice)) return {};
  const unit = item.unit?.replace('.', '');
  if (unit === 'шт' && !positive(item.customFields?.shtCount)) return { shtCount: 'Donasini kiriting' };
  if ((unit === 'кор' || unit === 'упак') && !positive(item.packagesCount)) return { packagesCount: 'Sonini kiriting' };
  return positive(item.netWeight) ? { unitPrice: 'Jami 0 chiqyapti' } : {};
};

/** Qatordagi xatolar: qaysi katakda va nima qilish kerak. Matn katak ostiga sig'adigan darajada qisqa. */
export const getItemErrors = (item: InvoiceItem): ItemErrors => ({
  ...(!item.tnvedCode?.trim() && { tnved: 'Kodni kiriting' }),
  ...(!item.name?.trim() && { name: 'Nomini kiriting' }),
  ...(!item.packageType?.trim() && { package: 'Qadoqni tanlang' }),
  ...weightErrors(item),
  ...priceErrors(item),
});

export const getDateProblem = (date?: string, originalDate?: string | Date | null): string | null => {
  if (!date) return 'Sanani kiriting';
  return getInvoiceDateError(date, originalDate) ? 'Bugundan keyingi sana bo‘lmaydi' : null;
};

interface InvoiceToCheck {
  invoiceNumber?: string | null;
  /** Raqam band bo'lsa — server aytgan sabab */
  numberWarning: string | null;
  date?: string;
  originalDate?: string | Date | null;
  items: InvoiceItem[];
}

export const findInvoiceProblem = ({ invoiceNumber, numberWarning, date, originalDate, items }: InvoiceToCheck): InvoiceProblem | null => {
  const header = numberWarning ?? (invoiceNumber?.trim() ? getDateProblem(date, originalDate) : 'Raqamni kiriting');
  if (header) return { message: header };
  if (items.length === 0) return { message: "Kamida bitta tovar qo'shing" };
  for (const [row, item] of items.entries()) {
    const [first] = Object.entries(getItemErrors(item)) as [ItemErrorColumn, string][];
    if (first) return { row, column: first[0], message: first[1] };
  }
  return null;
};
