import type { AddressInfo } from 'net';
import type { Server } from 'http';
import express from 'express';
import { Prisma } from '@prisma/client';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({ findMany: vi.fn(), count: vi.fn(), groupBy: vi.fn() }));
vi.mock('../prisma', () => ({ prisma: { transaction: m } }));
vi.mock('../middleware/auth', () => ({ requireAuth: () => (_req: unknown, _res: unknown, next: () => void) => next() }));

import transactionsRouter from '../routes/transactions';
import { monthPeriods, monthlyStats, totalsByDay, totalsOf } from '../routes/transactions.totals';

const uzs = (n: number) => new Prisma.Decimal(n);
const zero = { income: 0, expense: 0, salary: 0, skipped: 0 };

let server: Server;
let base: string;
beforeAll(async () => {
  const app = express();
  app.use((req, _res, next) => { (req as unknown as { user: unknown }).user = { id: 1, role: 'ADMIN' }; next(); });
  app.use('/transactions', transactionsRouter);
  server = app.listen(0);
  await new Promise<void>((resolve) => server.once('listening', () => resolve()));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/transactions`;
});
afterAll(() => { server.close(); });
beforeEach(() => { Object.values(m).forEach((mock) => mock.mockReset()); });

describe('jami', () => {
  it("so'mda, tur bo'yicha; kursi yo'q dollar so'm deb qo'shilmaydi, sanab ko'rsatiladi", () => {
    expect(totalsOf([
      { type: 'INCOME', amount_uzs: uzs(0.1) }, { type: 'INCOME', amount_uzs: uzs(0.2) },
      { type: 'EXPENSE', amount: uzs(500), currency: 'UZS' },
      { type: 'SALARY', amount: uzs(10), currency: 'USD', exchangeRate: uzs(12_000) },
      { type: 'INCOME', amount: uzs(100), currency: 'USD' },
    ])).toEqual({ income: 0.3, expense: 500, salary: 120_000, skipped: 1 });
  });

  it("kun Toshkent bo'yicha: kechasi 01:00 dagi yozuv oldingi kunga tushmaydi", () => {
    expect(totalsByDay([
      { type: 'INCOME', amount_uzs: uzs(5), date: new Date('2026-12-27T20:00:00Z') },
      { type: 'EXPENSE', amount_uzs: uzs(2), date: new Date('2026-12-28T00:00:00Z') },
      { type: 'INCOME', amount_uzs: uzs(1), date: new Date('2026-12-27T00:00:00Z') },
    ])).toEqual({ '2026-12-28': { ...zero, income: 5, expense: 2 }, '2026-12-27': { ...zero, income: 1 } });
  });
});

describe('oylik solishtirish', () => {
  it("o'tgan oyning faqat shu kunigacha bo'lgan qismi olinadi", () => {
    const { current, previous } = monthPeriods(new Date('2026-12-03T09:00:00Z'));
    expect([current.gte, current.lt]).toEqual([new Date('2026-11-30T19:00:00Z'), new Date('2026-12-31T19:00:00Z')]);
    expect([previous.gte, previous.lt]).toEqual([new Date('2026-10-31T19:00:00Z'), new Date('2026-11-03T19:00:00Z')]);
  });

  it("o'tgan oy qisqaroq bo'lsa uning oxirigacha, yanvarda dekabr bilan", () => {
    expect(monthPeriods(new Date('2026-03-31T09:00:00Z')).previous.lt).toEqual(new Date('2026-02-28T19:00:00Z'));
    expect(monthPeriods(new Date('2027-01-10T09:00:00Z')).previous).toEqual({ gte: new Date('2026-11-30T19:00:00Z'), lt: new Date('2026-12-10T19:00:00Z') });
  });

  it("solishtiradigan son bo'lmasa foiz yo'q; chiqimga ish haqi ham kiradi", () => {
    expect(monthlyStats({ ...zero, income: 150, expense: 20, salary: 30 }, { ...zero, income: 100 })).toEqual({
      income: { current: 150, previous: 100, change: 50 },
      expense: { current: 50, previous: 0, change: null },
      net: { current: 100, previous: 100, change: 0 },
    });
    expect(monthlyStats({ ...zero, expense: 5 }, { ...zero, income: 10 }).net.change).toBeNull();
  });
});

describe('GET /transactions', () => {
  const row = (id: number, date: string) => ({ id, type: 'INCOME', amount: uzs(10), currency: 'UZS', date: new Date(date) });

  it("bir kundagi yozuvlar tartibi aniq, kun jami butun kundan, filtr jami hamma sahifadan", async () => {
    m.findMany
      .mockResolvedValueOnce([row(9, '2026-12-28T00:00:00Z'), row(8, '2026-12-27T00:00:00Z')])
      .mockResolvedValueOnce([{ type: 'INCOME', amount: uzs(7), currency: 'UZS' }])
      .mockResolvedValueOnce([{ ...row(9, '2026-12-28T00:00:00Z'), amount_uzs: uzs(10) }, { ...row(8, '2026-12-27T00:00:00Z'), amount_uzs: uzs(10) }, { ...row(3, '2026-12-27T00:00:00Z'), type: 'EXPENSE', amount_uzs: uzs(4) }]);
    m.count.mockResolvedValue(60);
    m.groupBy.mockResolvedValue([{ type: 'INCOME', _sum: { amount_uzs: uzs(600) } }, { type: 'EXPENSE', _sum: { amount_uzs: null } }]);
    const res = await fetch(`${base}?clientId=5&limit=2`);
    const body = await res.json() as { total: number; totalPages: number; totals: unknown; days: unknown };
    expect(m.findMany.mock.calls[0][0].orderBy).toEqual([{ date: 'desc' }, { id: 'desc' }]);
    expect(body).toMatchObject({ total: 60, totalPages: 30, totals: { ...zero, income: 607 } });
    expect(body.days).toEqual({ '2026-12-28': { ...zero, income: 10 }, '2026-12-27': { ...zero, income: 10, expense: 4 } });
    expect(m.findMany.mock.calls[2][0].where).toEqual({
      AND: [{ clientId: 5 }, { date: { gte: new Date('2026-12-26T19:00:00Z'), lte: new Date('2026-12-28T18:59:59.999Z') } }],
    });
  });

  it("bo'sh natijada kunlar so'ralmaydi", async () => {
    m.findMany.mockResolvedValue([]);
    m.count.mockResolvedValue(0);
    m.groupBy.mockResolvedValue([]);
    expect(await (await fetch(base)).json()).toEqual({ data: [], total: 0, page: 1, totalPages: 1, totals: zero, days: {} });
    expect(m.findMany).toHaveBeenCalledTimes(2);
  });
});

it("chiqim kategoriyalari: bo'sh va takror nomlar chiqmaydi", async () => {
  m.groupBy.mockResolvedValue([{ expenseCategory: 'Ofis' }, { expenseCategory: ' Ofis ' }, { expenseCategory: '  ' }, { expenseCategory: 'Internet' }]);
  expect(await (await fetch(`${base}/expense-categories`)).json()).toEqual(['Ofis', 'Internet']);
});
