import { describe, expect, it } from 'vitest';
import { monthRange, monthSchema, reportMonths, resolveMonth, summarizeMonths, type ReportRow } from '../services/monthly-report';

const now = new Date('2026-12-26T07:00:00Z');
const row = (type: ReportRow['type'], date: string, amount_uzs: string | null, expenseCategory: string | null = null): ReportRow =>
  ({ type, date: new Date(date), amount_uzs, expenseCategory });

describe('oylik hisobot', () => {
  it('oy chegarasi Toshkent vaqtida', () => {
    expect(monthRange('2026-12')).toEqual({ gte: new Date('2026-11-30T19:00:00Z'), lt: new Date('2026-12-31T19:00:00Z') });
  });

  it('oylar oynasi: yaqin oyda joriy oy bilan, eskisida tanlangan oy bilan tugaydi', () => {
    expect(reportMonths('2026-09', now)).toEqual(['2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12']);
    expect(reportMonths('2026-02', now)).toEqual(['2025-09', '2025-10', '2025-11', '2025-12', '2026-01', '2026-02']);
  });

  it("berilmagan va kelajakdagi oy joriy oyga aylanadi, noto'g'ri oy rad etiladi", () => {
    expect(resolveMonth(undefined, now)).toBe('2026-12');
    expect(resolveMonth('2027-03', now)).toBe('2026-12');
    expect(resolveMonth('2026-03', now)).toBe('2026-03');
    expect(monthSchema.safeParse({ month: '2026-13' }).success).toBe(false);
    expect(monthSchema.safeParse({ month: ['2026-12'] }).success).toBe(false);
  });

  it("yig'indi, ish haqi va toifalar", () => {
    const result = summarizeMonths([
      row('INCOME', '2026-12-05T00:00:00Z', '1000.10'),
      row('INCOME', '2026-11-30T20:00:00Z', '0.20'), // Toshkentda allaqachon 1-dekabr
      row('INCOME', '2026-11-10T00:00:00Z', '500'),
      row('SALARY', '2026-12-06T00:00:00Z', '300'),
      row('EXPENSE', '2026-12-07T00:00:00Z', '50', 'Ofis'),
      row('EXPENSE', '2026-12-08T00:00:00Z', '400', ' ofis '),
      row('EXPENSE', '2026-12-08T00:00:00Z', '10', null),
      row('EXPENSE', '2026-11-08T00:00:00Z', '70', 'Transport'),
      { ...row('INCOME', '2026-12-09T00:00:00Z', null), amount: '100', currency: 'USD' }, // kurs yo'q
    ], reportMonths('2026-12', now), '2026-12');
    expect(result).toMatchObject({ income: 1000.3, expense: 760, profit: 240.3, skipped: 1 });
    expect(result.categories).toEqual([{ name: 'Ofis', amount: 450 }, { name: 'Ish haqi', amount: 300 }, { name: 'Boshqa', amount: 10 }]);
    expect(result.months.slice(-2)).toEqual([{ month: '2026-11', income: 500, expense: 70 }, { month: '2026-12', income: 1000.3, expense: 760 }]);
  });
});
