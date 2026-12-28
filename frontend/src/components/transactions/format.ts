import { format } from 'date-fns';
import { uz } from 'date-fns/locale';
import type { Transaction, TransactionType } from './types';

/** 1 250 000 — bo'shliq bilan, kasrsiz */
export function formatSom(value: number | string): string {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return '0';
  return Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

export const TYPE_META: Record<TransactionType, { label: string; sign: '+' | '−' }> = {
  INCOME: { label: 'Kirim', sign: '+' },
  EXPENSE: { label: 'Chiqim', sign: '−' },
  SALARY: { label: 'Ish haqi', sign: '−' },
};

export const PAYMENT_LABEL: Record<'CASH' | 'CARD', string> = { CASH: 'Naqd', CARD: 'Karta' };

export const VIRTUAL_CARDS = [
  { value: '1', label: 'Operatsion xarajatlar' },
  { value: '2', label: 'Qarzlar kartasi' },
  { value: '3', label: 'Korxona xarajatlari' },
  { value: '4', label: 'Maosh kartam' },
];

/** Bitta yozuv summasi: tiyini bo'lsa ko'rinadi, so'm bo'lmasa valyutasi yoziladi */
export function amountText({ amount, currency }: Pick<Transaction, 'amount' | 'currency'>): string {
  const [whole, cents] = Number(amount).toFixed(2).split('.');
  return `${formatSom(whole)}${cents === '00' ? '' : `,${cents}`}${currency === 'UZS' ? '' : ` ${currency}`}`;
}

export const signedAmount = (t: Transaction): string => `${TYPE_META[t.type].sign}${amountText(t)}`;

/** Bonus hisobidan to'langan pul ish haqi qarzini kamaytirmaydi, shuning uchun alohida nomlanadi */
export function typeLabel(t: Pick<Transaction, 'type' | 'salarySource'>): string {
  if (t.type === 'SALARY' && t.salarySource === 'CLIENT_BONUS') return 'Mijoz bonusi';
  if (t.type === 'SALARY' && t.salarySource === 'MEDAL_BONUS') return 'Medal bonusi';
  return TYPE_META[t.type].label;
}

export function counterpartyOf(t: Transaction): string {
  if (t.type === 'INCOME') return t.client?.name || '—';
  if (t.type === 'SALARY') return t.worker?.name || '—';
  return t.expenseCategory?.trim() || '—';
}

/** "Karta, Maosh kartam" */
export const paymentText = (t: Transaction): string =>
  [t.paymentMethod && PAYMENT_LABEL[t.paymentMethod], VIRTUAL_CARDS.find(({ value }) => value === String(t.virtualCardId))?.label].filter(Boolean).join(', ');

// Server kunlarni Toshkent vaqtida jamlaydi: kun chegarasi qurilma soatiga bog'liq bo'lmasin
const TASHKENT_OFFSET_MS = 5 * 60 * 60 * 1000;
const tashkentIso = (date: string) => new Date(Date.parse(date) + TASHKENT_OFFSET_MS).toISOString();

export const dayKey = (date: string): string => tashkentIso(date).slice(0, 10);

/** Forma faqat kunni yuboradi, u UTC yarim tuni (05:00) yoki 00:00 bo'lib saqlanadi: bu soat haqiqiy emas */
export function timeOf(date: string): string | null {
  const time = tashkentIso(date).slice(11, 19);
  return time === '05:00:00' || time === '00:00:00' ? null : time.slice(0, 5);
}

/** "Bugun, 28-dekabr" yoki "26-dekabr, shanba"; boshqa yil bo'lsa yili bilan */
export function dayTitle(day: string, now: Date = new Date()): string {
  const [year, month, date] = day.split('-').map(Number);
  const local = new Date(year, month - 1, date);
  const today = dayKey(now.toISOString());
  const text = (pattern: string) => format(local, pattern, { locale: uz }).toLowerCase();
  const name = text(today.startsWith(`${year}-`) ? 'd-MMMM' : 'd-MMMM yyyy');
  if (day === today) return `Bugun, ${name}`;
  if (day === dayKey(new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString())) return `Kecha, ${name}`;
  return `${name}, ${text('EEEE')}`;
}

/** Tugma va savollarda qaysi yozuv ekani: "Alfa, +1 250 000 so'm, 28.12.2026" */
export function recordName(t: Transaction): string {
  const [year, month, date] = dayKey(t.date).split('-');
  return `${counterpartyOf(t)}, ${signedAmount(t)}${t.currency === 'UZS' ? " so'm" : ''}, ${date}.${month}.${year}`;
}
