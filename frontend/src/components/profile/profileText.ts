import { dayLabel, MONTHS, MONTHS_FULL } from '../common/heatmap';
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
/** Faqat pul ishlangan kunlar */
export interface DayEarning { date: string; amountUzs: number }
export interface Work { since: string; tasks: number; stages: number; earnedUzs: number; rows: WorkRow[]; days: DayEarning[]; errors: WorkError[] }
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

export interface Bar { key: string; label: string; tick: string; amountUzs: number }
const DAY_MS = 86_400_000;
/** Shundan uzun davr oylarga yig'iladi: yil bo'yi kunlik ustunlar telefonda ko'rinmas edi */
const MAX_DAILY_BARS = 31;

/** Davr boshidan bugungacha bo'sh kun (yoki oy) ham o'z ustuni bilan: tanaffus ko'rinib turadi */
export function earningBars(days: DayEarning[], since: string, now: Date = new Date()): { unit: 'kun' | 'oy'; bars: Bar[] } {
  const [first, today] = [dayKey(since), dayKey(now.toISOString())];
  const span = Math.round((Date.parse(today) - Date.parse(first)) / DAY_MS) + 1;
  if (span <= MAX_DAILY_BARS) {
    const amounts = new Map(days.map(({ date, amountUzs }) => [date, amountUzs]));
    const bars = Array.from({ length: Math.max(span, 0) }, (_, i) => {
      const key = new Date(Date.parse(first) + i * DAY_MS).toISOString().slice(0, 10);
      return { key, label: dayLabel(key), tick: String(Number(key.slice(8))), amountUzs: amounts.get(key) ?? 0 };
    });
    return { unit: 'kun', bars };
  }
  const bars: Bar[] = [];
  for (let [year, month] = first.split('-').map(Number); ; month += 1) {
    if (month > 12) { month = 1; year += 1; }
    const key = `${year}-${String(month).padStart(2, '0')}`;
    if (key > today.slice(0, 7)) break;
    const amountUzs = days.reduce((sum, day) => (day.date.startsWith(key) ? sum + day.amountUzs : sum), 0);
    bars.push({ key, label: `${year}-yil ${MONTHS_FULL[month - 1]}`, tick: MONTHS[month - 1], amountUzs });
  }
  return { unit: 'oy', bars };
}
