import type { TransactionType } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../prisma';
import { amountInUzs, toMoneyNumber, warnSkippedUzs, ZERO, type MoneyRow } from '../utils/money';
import { tashkentDate, tashkentDateKey } from '../utils/tashkent-time';

/** Grafikdagi oylar soni */
const WINDOW = 6;

export const monthSchema = z.object({
  month: z.string().regex(/^20\d{2}-(0[1-9]|1[0-2])$/, 'Oy YYYY-MM ko\'rinishida bo\'lishi kerak').optional(),
});

export interface ReportRow extends MoneyRow {
  type: TransactionType;
  date: Date;
  expenseCategory: string | null;
}

const monthKey = (date: Date): string => tashkentDateKey(date).slice(0, 7);

const monthStart = (key: string, offset = 0): Date => {
  const [year, month] = key.split('-').map(Number);
  return tashkentDate(year, month - 1 + offset);
};

/** Oyning Toshkent vaqti bo'yicha boshi (kiradi) va keyingi oyning boshi (kirmaydi) */
export const monthRange = (key: string) => ({ gte: monthStart(key), lt: monthStart(key, 1) });

/** Grafik oylari: joriy oy bilan tugaydi; tanlangan oy undan eski bo'lsa o'sha oy bilan tugaydi */
export const reportMonths = (selected: string, now: Date): string[] => {
  const keysUntil = (last: string) => Array.from({ length: WINDOW }, (_, i) => monthKey(monthStart(last, i - WINDOW + 1)));
  const recent = keysUntil(monthKey(now));
  return recent.includes(selected) ? recent : keysUntil(selected);
};

/** Kelajakdagi yoki berilmagan oy o'rniga joriy oy */
export const resolveMonth = (month: string | undefined, now: Date): string => {
  const current = monthKey(now);
  return month && month < current ? month : current;
};

export const summarizeMonths = (rows: ReportRow[], months: string[], selected: string) => {
  const totals = new Map(months.map((key) => [key, { income: ZERO, expense: ZERO }]));
  const categories = new Map<string, { name: string; amount: typeof ZERO }>();
  let skipped = 0;
  let skippedAll = 0;

  for (const row of rows) {
    const key = monthKey(row.date);
    const total = totals.get(key);
    if (!total) continue;
    const amount = amountInUzs(row);
    if (!amount) {
      skippedAll++;
      if (key === selected) skipped++;
      continue;
    }
    if (row.type === 'INCOME') {
      total.income = total.income.plus(amount);
      continue;
    }
    total.expense = total.expense.plus(amount);
    if (key !== selected) continue;
    const name = row.type === 'SALARY' ? 'Ish haqi' : row.expenseCategory?.trim() || 'Boshqa';
    const category = categories.get(name.toLowerCase()) ?? { name, amount: ZERO };
    categories.set(name.toLowerCase(), { ...category, amount: category.amount.plus(amount) });
  }
  warnSkippedUzs('oylik hisobot', skippedAll);

  const chosen = totals.get(selected) ?? { income: ZERO, expense: ZERO };
  return {
    income: toMoneyNumber(chosen.income),
    expense: toMoneyNumber(chosen.expense),
    profit: toMoneyNumber(chosen.income.minus(chosen.expense)),
    months: months.map((key) => ({
      month: key,
      income: toMoneyNumber(totals.get(key)!.income),
      expense: toMoneyNumber(totals.get(key)!.expense),
    })),
    categories: [...categories.values()]
      .sort((a, b) => b.amount.comparedTo(a.amount))
      .map(({ name, amount }) => ({ name, amount: toMoneyNumber(amount) })),
    /** So'mga o'girib bo'lmagan (kursi yo'q) amallar — yig'indiga kirmagan */
    skipped,
  };
};

const MONEY_SELECT = {
  type: true, date: true, expenseCategory: true,
  amount: true, currency: true, amount_original: true, currency_universal: true,
  exchange_rate: true, exchangeRate: true, amount_uzs: true, convertedUzsAmount: true,
} as const;

export async function getMonthlyReport(month: string | undefined, now = new Date()) {
  const selected = resolveMonth(month, now);
  const months = reportMonths(selected, now);
  const rows = await prisma.transaction.findMany({
    where: { date: { gte: monthStart(months[0]), lt: monthStart(months[WINDOW - 1], 1) } },
    select: MONEY_SELECT,
  });
  return { month: selected, currentMonth: monthKey(now), ...summarizeMonths(rows, months, selected) };
}

/** Excel uchun: bir oyning hamma amallari */
export async function getMonthlyRows(month: string | undefined, now = new Date()) {
  const selected = resolveMonth(month, now);
  const rows = await prisma.transaction.findMany({
    where: { date: monthRange(selected) },
    select: { ...MONEY_SELECT, id: true, comment: true, client: { select: { name: true } }, worker: { select: { name: true } } },
    orderBy: [{ date: 'asc' }, { id: 'asc' }],
  });
  return rows.map((row) => {
    const uzs = amountInUzs(row);
    const rate = row.exchange_rate ?? row.exchangeRate;
    const universal = row.amount_original !== null;
    return {
      date: tashkentDateKey(row.date),
      type: row.type,
      party: row.client?.name ?? row.worker?.name ?? null,
      category: row.expenseCategory,
      amountUzs: uzs ? toMoneyNumber(uzs) : null,
      original: toMoneyNumber(row.amount_original ?? row.amount),
      currency: universal ? row.currency_universal : row.currency,
      rate: rate ? rate.toNumber() : null,
      comment: row.comment,
    };
  });
}
