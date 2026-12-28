import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Prisma } from '@prisma/client';

const m = vi.hoisted(() => ({ findMany: vi.fn(), count: vi.fn() }));
vi.mock('../prisma', () => ({ prisma: { client: { findMany: m.findMany, count: m.count } } }));
vi.mock('../services/client-debt', async (original) => ({
  ...(await original<typeof import('../services/client-debt')>()),
  loadUsdRateAt: async () => ({ rateAt: () => 12_000, latest: 12_000 }),
}));

import { ClientRepository } from '../repositories/client.repository';
import { isOverCredit } from '../services/client-debt';
import { ClientService, type ClientSort } from '../services/client.service';

const D = (value: number) => new Prisma.Decimal(value);
const client = (id: number, currency: 'USD' | 'UZS', debt: number, over: object = {}) => ({
  id, name: `Mijoz ${id}`, dealAmount: D(currency === 'USD' ? 200 : 2_700_000), dealAmountCurrency: currency, dealAmount_currency: currency,
  initialDebt: D(debt), initialDebtCurrency: currency, creditType: null, creditLimit: null, tasks: [], transactions: [], createdAt: new Date(), ...over,
});
const service = new ClientService(new ClientRepository());
const list = async (sort?: ClientSort, { admin = true, take = 10, filter }: { admin?: boolean; take?: number; filter?: 'yes' | 'no' } = {}) =>
  service.getClientsWithBalances({}, { skip: 0, take }, filter, admin, sort);
const ids = (result: Awaited<ReturnType<typeof list>>) => result.data.map(({ id }) => id);

beforeEach(() => {
  // 500 $ = 6 mln so'm: 5 mln so'mlik qarzdan katta, 7 mln so'mlikdan kichik
  m.findMany.mockReset().mockResolvedValue([client(1, 'UZS', 5_000_000), client(2, 'USD', 500), client(3, 'UZS', 7_000_000), client(4, 'UZS', 0)]);
  m.count.mockReset().mockResolvedValue(4);
});

describe("mijozlar ro'yxati tartibi", () => {
  it('qarz bo‘yicha: dollar va so‘m bitta o‘lchovda taqqoslanadi, sahifa saralashdan keyin kesiladi', async () => {
    expect(ids(await list({ field: 'debt', order: 'desc' }))).toEqual([3, 2, 1, 4]);
    expect(await list({ field: 'debt', order: 'desc' }, { take: 2 })).toMatchObject({ total: 4, data: [{ id: 3 }, { id: 2 }] });
    expect(ids(await list({ field: 'debt', order: 'asc' }, { filter: 'yes' }))).toEqual([1, 2, 3]);
    expect(ids(await list({ field: 'price', order: 'asc' }))[0]).toBe(2);
  });

  it('nomi bo‘yicha bazada saralanadi', async () => {
    await list({ field: 'name', order: 'asc' });
    expect(m.findMany.mock.calls[0][0]).toMatchObject({ orderBy: [{ name: 'asc' }, { id: 'desc' }], skip: 0, take: 10 });
  });

  it('xodim qarz bo‘yicha saralay olmaydi: tartibdan kim qarzdorligi bilinib qolardi', async () => {
    await list({ field: 'debt', order: 'desc' }, { admin: false });
    expect(m.findMany.mock.calls[0][0]).toMatchObject({ orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 10 });
  });

  it('ishlar o‘rniga faqat soni ketadi; limitdan oshgani xodimga aytilmaydi', async () => {
    m.findMany.mockResolvedValue([client(1, 'USD', 900, { creditType: 'AMOUNT', creditLimit: D(500) })]);
    const [row] = (await list()).data;
    expect(row).toMatchObject({ tasksCount: 0, overCredit: true });
    expect(row).not.toHaveProperty('tasks');
    expect((await list(undefined, { admin: false })).data[0]).toMatchObject({ overCredit: false, balance: 0 });
  });
});

describe('nasiya limiti', () => {
  const over = (creditType: string | null, creditLimit: number, debt: number, currency: 'USD' | 'UZS', dealAmount: number | null = 200, rate: number | null = 12_000) =>
    isOverCredit({ dealAmount, creditType, creditLimit }, { debt, currency }, rate);
  it('summa limiti dollarda, so‘mli mijoz qarzi joriy kursda solishtiriladi', () => {
    expect([over('AMOUNT', 500, 501, 'USD'), over('AMOUNT', 500, 500, 'USD'), over('AMOUNT', 500, 6_000_001, 'UZS'), over('AMOUNT', 500, 6_000_000, 'UZS')]).toEqual([true, false, true, false]);
    expect(over('AMOUNT', 500, 9_000_000, 'UZS', 200, null)).toBe(false);
  });
  it('ish soni limiti — shuncha ishning narxi; narxsiz mijoz belgilanmaydi', () => {
    expect([over('TASK_COUNT', 3, 601, 'USD'), over('TASK_COUNT', 3, 600, 'USD'), over('TASK_COUNT', 3, 9_999, 'USD', null)]).toEqual([true, false, false]);
  });
  it('nasiyasi yoki qarzi yo‘q mijoz belgilanmaydi', () => {
    expect([over(null, 0, 900, 'USD'), over('AMOUNT', 500, -900, 'USD')]).toEqual([false, false]);
  });
});
