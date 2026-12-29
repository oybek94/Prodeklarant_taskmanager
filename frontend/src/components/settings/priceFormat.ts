import { format } from 'date-fns';
import { uz } from 'date-fns/locale';
import { parseMoney } from '../clients/clientMoney';
import { amountText, dayKey } from '../transactions/format';

type Money = number | string;

export const somText = (value: Money): string => `${amountText({ amount: String(value), currency: 'UZS' })} so'm`;
export const usdText = (value: Money): string => `${amountText({ amount: String(value), currency: 'UZS' })} $`;

/** Server ish haqi narxini shu chegara bo'yicha o'qiydi: undan kichigi dollar (backend services/kpi.ts) */
export const USD_BELOW = 1000;
export const isUsdPay = (price: number): boolean => price > 0 && price < USD_BELOW;
export const payText = (price: Money): string => (isUsdPay(Number(price)) ? usdText(price) : somText(price));

/** "2026-yil 1-yanvardan" — Toshkent kuni */
export function sinceText(date: string): string {
  const [year, month, day] = dayKey(date).split('-').map(Number);
  return `${year}-yil ${format(new Date(year, month - 1, day), 'd-MMMM', { locale: uz }).toLowerCase()}dan`;
}

export const moneyError = (text: string): string | undefined => (parseMoney(text) === null ? 'Summani yozing' : undefined);

export const today = (): string => dayKey(new Date().toISOString());

/** Bugundan desa — shu daqiqadan, boshqa kun bo'lsa — o'sha kunning Toshkentcha boshidan */
export const effectiveIso = (day: string): string => (day === today() ? new Date() : new Date(`${day}T00:00:00+05:00`)).toISOString();

interface Dated { id: number; effectiveFrom: string }

/** Ro'yxat serverdan yangisi oldin keladi */
export function splitByDate<T extends Dated>(records: T[], now = Date.now()): { planned: T[]; past: T[] } {
  const planned = records.filter(({ effectiveFrom }) => Date.parse(effectiveFrom) > now);
  return { planned, past: records.filter((record) => !planned.includes(record)) };
}
