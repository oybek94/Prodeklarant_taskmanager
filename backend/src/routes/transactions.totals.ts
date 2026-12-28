import { Prisma, type TransactionType } from '@prisma/client';
import { sumUzs, toMoneyNumber, type MoneyRow } from '../utils/money';
import { tashkentDate, tashkentDateKey, tashkentParts } from '../utils/tashkent-time';

/** Tranzaksiyalar jami: kun, filtr va oy bo'yicha. Sof modul — DB'siz testlanadi. */

export type TotalsRow = MoneyRow & { type: TransactionType };

/** So'mga o'girish uchun yetarli maydonlar */
export const TOTALS_SELECT = {
  type: true, date: true, amount: true, currency: true, amount_original: true, currency_universal: true,
  exchange_rate: true, exchangeRate: true, amount_uzs: true, convertedUzsAmount: true,
} satisfies Prisma.TransactionSelect;

/** So'mda; `skipped` — kursi noma'lum bo'lgani uchun jamiga kirmagan yozuvlar soni */
export interface Totals { income: number; expense: number; salary: number; skipped: number }

export function totalsOf(rows: TotalsRow[]): Totals {
  const sum = (type: TransactionType) => sumUzs(rows.filter((row) => row.type === type));
  const [income, expense, salary] = [sum('INCOME'), sum('EXPENSE'), sum('SALARY')];
  return {
    income: toMoneyNumber(income.total),
    expense: toMoneyNumber(expense.total),
    salary: toMoneyNumber(salary.total),
    skipped: income.skipped + expense.skipped + salary.skipped,
  };
}

/** Kalit — Toshkent kuni "YYYY-MM-DD" */
export function totalsByDay(rows: (TotalsRow & { date: Date })[]): Record<string, Totals> {
  const days = new Map<string, TotalsRow[]>();
  for (const row of rows) {
    const key = tashkentDateKey(row.date);
    days.set(key, [...(days.get(key) ?? []), row]);
  }
  return Object.fromEntries([...days].map(([key, list]) => [key, totalsOf(list)]));
}

/** Joriy oy va o'tgan oyning shu kunigacha bo'lgan qismi: tugamagan oy to'liq oy bilan solishtirilmaydi */
export function monthPeriods(now: Date) {
  const { year, month, day } = tashkentParts(now);
  const lastDayOfPrevious = tashkentParts(tashkentDate(year, month, 0)).day;
  return {
    current: { gte: tashkentDate(year, month), lt: tashkentDate(year, month + 1) },
    previous: { gte: tashkentDate(year, month - 1), lt: tashkentDate(year, month - 1, Math.min(day, lastDayOfPrevious) + 1) },
  };
}

export function monthlyStats(current: Totals, previous: Totals) {
  const figure = (now: number, before: number) => ({
    current: now,
    previous: before,
    // Nol yoki manfiy songa nisbatan foiz ma'nosiz
    change: before > 0 && now >= 0 ? ((now - before) / before) * 100 : null,
  });
  const spent = (t: Totals) => t.expense + t.salary;
  return {
    income: figure(current.income, previous.income),
    expense: figure(spent(current), spent(previous)),
    net: figure(current.income - spent(current), previous.income - spent(previous)),
  };
}
