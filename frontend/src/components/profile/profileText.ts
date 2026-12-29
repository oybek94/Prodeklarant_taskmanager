import { amountText, dayKey, timeOf } from '../transactions/format';

export type Currency = 'USD' | 'UZS';
export type Period = 'day' | 'week' | 'month' | 'year' | 'season';

/** Manzildagi qiymat (?davr=hafta), tugma yozuvi va oynalar sarlavhasidagi nomi */
export const PERIODS: { value: Period; slug: string; label: string; title: string }[] = [
  { value: 'day', slug: 'bugun', label: 'Bugun', title: 'bugun' },
  { value: 'week', slug: 'hafta', label: 'Hafta', title: 'oxirgi 7 kun' },
  { value: 'month', slug: 'oy', label: 'Oy', title: 'oxirgi 1 oy' },
  { value: 'year', slug: 'yil', label: 'Yil', title: 'oxirgi 1 yil' },
  { value: 'season', slug: 'mavsum', label: 'Mavsum', title: 'mavsum boshidan' },
];

export interface Payment {
  id: number;
  date: string;
  comment: string | null;
  amount: number;
  /** Boshqa valyutada berilgan bo'lsa */
  given?: { amount: number; currency: Currency; rate: number | null };
}
export interface Balance {
  since: string;
  currency: Currency;
  earned: number;
  paid: number;
  fines: number;
  left: number;
  payments: Payment[];
}
export interface WorkError { id: number; title: string; stage: string; comment: string | null; date: string; amountUzs: number }
/** stage = null: bajarilgan topshiriq mukofotlari */
export interface WorkRow { stage: string | null; count: number; earnedUzs: number; priceUzs: number | null }
export interface Work { since: string; tasks: number; stages: number; earnedUzs: number; rows: WorkRow[]; errors: WorkError[] }
export interface Earning { key: string; title: string; stage: string | null; date: string; amountUzs: number }
export interface DoneStage { id: number; taskId: number; title: string; stage: string; date: string }

/** 1 250 000 so'm; dollar bo'lsa 1 250 $ */
export const money = (value: number, currency: Currency = 'UZS'): string => {
  const text = amountText({ amount: String(Math.abs(value)), currency: 'UZS' });
  return `${value < 0 && !/^0$/.test(text) ? '−' : ''}${text} ${currency === 'USD' ? '$' : "so'm"}`;
};

/** 28.12.2026; soati haqiqiy bo'lsa u ham (faqat kun yozilgan yozuv 05:00 bo'lib saqlanadi) */
export const dateText = (iso: string): string => {
  const [year, month, day] = dayKey(iso).split('-');
  const time = timeOf(iso);
  return `${day}.${month}.${year}${time ? `, ${time}` : ''}`;
};
const dayText = (iso: string): string => dateText(iso).slice(0, 10);

/** Davr qaysi kundan: "22.12.2026 – bugun" */
export const rangeText = (since: string, now: Date = new Date()): string =>
  dayKey(since) === dayKey(now.toISOString()) ? dayText(since) : `${dayText(since)} – bugun`;

export const joined = (...parts: (string | null | undefined | false)[]): string => parts.filter(Boolean).join(' · ');

/** Dollarda berilgan to'lov: "100 $, kursi 12 650" */
export const givenText = ({ given }: Payment): string | null =>
  given ? `${money(given.amount, given.currency)}${given.rate ? `, kursi ${amountText({ amount: String(given.rate), currency: 'UZS' })}` : ", kursi saqlanmagan, hisobga kirmagan"}` : null;

export const greeting = (hour: number): string =>
  hour < 5 ? 'Xayrli tun' : hour < 12 ? 'Xayrli tong' : hour < 18 ? 'Xayrli kun' : 'Xayrli kech';

/** Email berilmagan xodimga server o'zi yasagan manzil: hech kimga kerak emas, ko'rsatilmaydi */
export const realEmail = (email?: string | null): string => (email && !email.endsWith('@local.test') ? email : '');
