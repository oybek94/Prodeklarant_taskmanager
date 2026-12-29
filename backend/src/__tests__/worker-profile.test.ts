import type { AddressInfo } from 'net';
import type { Server } from 'http';
import { Decimal } from '@prisma/client/runtime/library';
import express from 'express';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({
  userId: 7,
  db: {
    user: { findUnique: vi.fn(), findMany: vi.fn() },
    kpiLog: { findMany: vi.fn() },
    dashboardNote: { findMany: vi.fn() },
    taskError: { findMany: vi.fn() },
    workerPayment: { findMany: vi.fn() },
    taskStage: { findMany: vi.fn() },
    kpiConfig: { findMany: vi.fn() },
  },
  rate: vi.fn(),
}));
vi.mock('../prisma', () => ({ prisma: m.db }));
vi.mock('../services/exchange-rate', () => ({ getExchangeRate: m.rate }));
vi.mock('../middleware/auth', () => ({
  requireAuth: () => (req: express.Request & { user?: object }, _res: unknown, next: () => void) => { req.user = { id: 1, role: 'ADMIN' }; next(); },
  requireSelfOrAdmin: () => (req: express.Request, res: express.Response, next: () => void) => {
    if (Number(req.params.id) === m.userId) next(); else res.status(403).json({ error: "Ruxsat yo'q" });
  },
}));

import workers from '../routes/workers';
import { periodStart } from '../services/worker-profile';
import { calculateTotalEarned, SEASON_SPLIT_DATE } from '../services/worker-payment';

let server: Server;
let base: string;
beforeAll(async () => {
  const app = express();
  app.use('/workers', workers);
  server = app.listen(0);
  await new Promise<void>((resolve) => server.once('listening', () => resolve()));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));

const D = (n: number) => new Decimal(n);
const at = (iso: string) => new Date(iso);
const log = (id: number, stageName: string, uzs: number | null, over = {}) => ({
  id, taskId: 1, stageName, amount: D(uzs ?? 3), amount_original: null, amount_uzs: uzs === null ? null : D(uzs), convertedUzsAmount: null,
  createdAt: at('2026-12-20T06:00:00Z'), task: { title: 'AB-1' }, ...over,
});
const payment = (over = {}) => ({ id: 1, paidCurrency: 'UZS', paidAmountUzs: D(6_000_000), paidAmountUsd: D(474), exchangeRate: D(12650), paymentDate: at('2026-12-01T00:00:00Z'), comment: null, ...over });

beforeEach(() => {
  m.userId = 7;
  for (const table of Object.values(m.db)) for (const fn of Object.values(table)) fn.mockReset().mockResolvedValue([]);
  m.rate.mockReset().mockResolvedValue(D(12500));
  m.db.user.findUnique.mockResolvedValue({ id: 7, salaryCurrency: 'UZS' });
});
interface Row { title: string; amountUzs: number }
type Body = Record<string, unknown> & Row[] & { payments: { amount: number; given?: object }[]; paid: number; rows: object[]; errors: object[] };
const get = async (path: string): Promise<{ status: number; body: Body }> => {
  const response = await fetch(`${base}/workers/7/${path}`);
  return { status: response.status, body: (await response.json()) as Body };
};

describe('davr boshi', () => {
  const now = at('2026-12-28T20:30:00Z'); // Toshkentda 29-dekabr 01:30
  it('Toshkent kuni bilan hisoblanadi, bugun ham kiradi', () => {
    expect(periodStart('day', now)).toEqual(at('2026-12-28T19:00:00Z'));
    expect(periodStart('week', now)).toEqual(at('2026-12-22T19:00:00Z'));
    expect(periodStart('month', now)).toEqual(at('2026-11-29T19:00:00Z'));
  });
  it("mavsumdan oldinga o'tmaydi: yil mavsumdan ko'p chiqmaydi", () => {
    expect(periodStart('year', now)).toEqual(SEASON_SPLIT_DATE);
    expect(periodStart('season', now)).toEqual(SEASON_SPLIT_DATE);
    expect(periodStart('month', at('2026-02-20T06:00:00Z'))).toEqual(SEASON_SPLIT_DATE);
    expect(periodStart('year', at('2027-06-10T06:00:00Z'))).toEqual(at('2026-06-10T19:00:00Z'));
  });
});

describe('qolgan haq', () => {
  it("ishlangan − to'langan − jarima, faqat mavsum boshidan", async () => {
    m.db.kpiLog.findMany.mockResolvedValue([log(1, 'Invoys', 10_000_000)]);
    m.db.workerPayment.findMany.mockResolvedValue([payment()]);
    m.db.taskError.findMany.mockResolvedValue([{ id: 1, amount: D(1_000_000), currency: 'UZS', exchangeRate: null, date: at('2026-12-02') }]);
    const { body } = await get('balance');
    expect(body).toMatchObject({ currency: 'UZS', earned: 10_000_000, paid: 6_000_000, fines: 1_000_000, left: 3_000_000 });
    for (const [args] of m.db.workerPayment.findMany.mock.calls) expect(args.where).toMatchObject({ isLegacyPayment: false });
    expect(m.db.workerPayment.findMany.mock.lastCall![0].where.paymentDate).toEqual({ gte: SEASON_SPLIT_DATE });
  });

  it("dollarda berilgan to'lov o'z kursi bilan ko'rinadi, ro'yxat yig'indisi jamiga teng", async () => {
    m.db.workerPayment.findMany.mockResolvedValue([
      payment({ id: 1, paidCurrency: 'USD', paidAmountUsd: D(100), paidAmountUzs: D(1_265_000) }),
      payment({ id: 2, paidCurrency: 'USD', paidAmountUsd: D(10), paidAmountUzs: null }),
      payment({ id: 3, paidAmountUzs: D(500_000) }),
    ]);
    const { body } = await get('balance');
    expect(body.payments[0]).toMatchObject({ amount: 1_265_000, given: { amount: 100, currency: 'USD', rate: 12650 } });
    expect(body.payments[1].amount).toBe(126_500);
    expect(body.payments[2].given).toBeUndefined();
    expect(body.payments.reduce((sum, p) => sum + p.amount, 0)).toBe(body.paid);
  });

  it("begona xodimga 403, yo'q xodimga 404", async () => {
    m.db.user.findUnique.mockResolvedValue(null);
    expect((await get('balance')).status).toBe(404);
    m.userId = 8;
    expect(await get('balance')).toEqual({ status: 403, body: { error: "Ruxsat yo'q" } });
  });
});

describe("xodimlar ro'yxatidagi qolgan haq", () => {
  const user = (id: number, salaryCurrency = 'UZS') => ({ id, name: `X${id}`, salaryCurrency });
  const list = async () => (await (await fetch(`${base}/workers`)).json()) as { id: number; left: number | null }[];
  beforeEach(() => {
    m.db.user.findMany.mockResolvedValue([user(7), user(8, 'USD'), user(9)]);
    m.db.kpiLog.findMany.mockResolvedValue([log(1, 'Invoys', 10_000_000, { userId: 7 }), log(2, 'Invoys', null, { userId: 8, amount: D(300) })]);
    m.db.dashboardNote.findMany.mockResolvedValue([{ completedById: 7, bountyReward: D(50_000), completedAt: at('2026-12-02') }, { completedById: 8, bountyReward: D(125_000), completedAt: at('2026-12-02') }]);
    m.db.workerPayment.findMany.mockResolvedValue([payment({ workerId: 7 }), payment({ workerId: 9 })]);
    m.db.taskError.findMany.mockResolvedValue([{ workerId: 7, amount: D(1_000_000), currency: 'UZS', exchangeRate: null, date: at('2026-12-02') }]);
  });

  it("har kim o'z yozuvlari va valyutasi bilan; xodim ko'paysa ham so'rov ko'paymaydi", async () => {
    expect((await list()).map(({ left }) => left)).toEqual([3_050_000, 310, -6_000_000]);
    for (const table of [m.db.kpiLog, m.db.dashboardNote, m.db.workerPayment, m.db.taskError]) expect(table.findMany).toHaveBeenCalledTimes(1);
  });

  it('profildagi qolgan haq bilan bir xil', async () => {
    const [{ left }] = await list();
    m.db.kpiLog.findMany.mockResolvedValue([log(1, 'Invoys', 10_000_000)]);
    m.db.dashboardNote.findMany.mockResolvedValue([{ bountyReward: D(50_000), completedAt: at('2026-12-02') }]);
    m.db.workerPayment.findMany.mockResolvedValue([payment()]);
    expect((await get('balance')).body).toMatchObject({ left });
  });

  it("hisoblanmasa 0 emas, null: ro'yxat esa ochilaveradi", async () => {
    m.db.taskError.findMany.mockRejectedValue(new Error('baza'));
    expect((await list()).map(({ left }) => left)).toEqual([null, null, null]);
    m.db.taskError.findMany.mockResolvedValue([]);
    m.db.kpiLog.findMany.mockResolvedValue([{ userId: 7, get amount() { throw new Error('buzuq yozuv'); } }]);
    expect((await list()).map(({ left }) => left)).toEqual([null, 10, -6_000_000]);
  });
});

describe('davrdagi ish', () => {
  beforeEach(() => {
    const stage = (id: number, taskId: number, name: string) => ({ id, taskId, name, completedAt: at('2026-12-20T06:00:00Z'), task: { title: 'AB-1' } });
    m.db.taskStage.findMany.mockResolvedValue([stage(1, 1, 'Invoys'), stage(2, 1, 'Xujjat_tekshirish'), stage(3, 2, 'Invoys'), stage(4, 2, 'Tekshirish')]);
    m.db.kpiLog.findMany.mockResolvedValue([log(1, 'Invoys', 40_000), log(2, 'Tekshirish', 25_000)]);
    m.db.dashboardNote.findMany.mockResolvedValue([{ id: 9, content: "Arxivni tartiblash", bountyReward: D(50_000), completedAt: at('2026-12-21T06:00:00Z') }]);
    m.db.kpiConfig.findMany.mockResolvedValue([{ stageName: 'Invoys', price: D(40_000) }, { stageName: 'Tekshirish', price: D(2) }]);
    m.db.taskError.findMany.mockResolvedValue([{ id: 5, amount: D(100_000), currency: 'UZS', exchangeRate: null, date: at('2026-12-22'), stageName: 'Invoys', comment: 'Xato', task: { title: 'AB-1' } }]);
  });

  it("vazifa va bosqich alohida sanaladi, jadval yig'indisi jamiga teng, topshiriq mukofoti ham kiradi", async () => {
    const { body } = await get('work?period=month');
    expect(body).toMatchObject({ tasks: 2, stages: 4, earnedUzs: 115_000 });
    expect(body.days).toEqual([{ date: '2026-12-20', amountUzs: 65_000 }, { date: '2026-12-21', amountUzs: 50_000 }]);
    expect(body.rows).toEqual([
      { stage: 'Invoys', count: 2, earnedUzs: 40_000, priceUzs: 40_000 },
      { stage: 'Tekshirish', count: 2, earnedUzs: 25_000, priceUzs: 25_000 }, // 2 $ hozirgi kursda
      { stage: null, count: 1, earnedUzs: 50_000, priceUzs: null },
    ]);
    expect(body.errors).toEqual([expect.objectContaining({ amountUzs: 100_000, title: 'AB-1', comment: 'Xato' })]);
  });

  it("ro'yxat va jami bitta hisobdan", async () => {
    const { body } = await get('earnings?period=season');
    expect(body.map(({ title, amountUzs }) => [title, amountUzs])).toEqual([["Arxivni tartiblash", 50_000], ['AB-1', 40_000], ['AB-1', 25_000]]);
    expect(Number(await calculateTotalEarned(7, 'UZS', undefined, m.db as never))).toBe(115_000);
    // Musbat bo'lmagan yozuv (sifat mukofoti: amount = 0) ikkalasiga ham kirmaydi
    for (const [args] of m.db.kpiLog.findMany.mock.calls) expect(args.where.amount).toEqual({ gt: 0 });
  });

  it("kurs topilmasa dollardagi narx ko'rsatilmaydi, sahifa ochiladi", async () => {
    m.rate.mockRejectedValue(new Error("kurs yo'q"));
    const { status, body } = await get('work');
    expect(status).toBe(200);
    expect(body.rows[1]).toMatchObject({ stage: 'Tekshirish', priceUzs: null });
  });

  it("noma'lum davr 400, bosqichlar ro'yxati ishlaydi", async () => {
    expect(await get('work?period=asr')).toEqual({ status: 400, body: { error: "Davr noto'g'ri" } });
    expect((await get('stages?period=day')).body[1]).toMatchObject({ taskId: 1, stage: 'Tekshirish', title: 'AB-1' });
  });
});

it("so'm summasi saqlanmagan eski yozuv: 1000 dan kichigi dollar, kattasi so'm (12 000 ga ko'paymaydi)", async () => {
  m.db.kpiLog.findMany.mockResolvedValue([log(1, 'Invoys', null), log(2, 'Invoys', null, { amount: D(40_000) })]);
  expect(Number(await calculateTotalEarned(7, 'UZS', undefined, m.db as never))).toBe(36_000 + 40_000);
});

it('faollik Toshkent kuni bilan: tungi ish oldingi kunga tushmaydi', async () => {
  m.db.taskStage.findMany.mockResolvedValue([{ completedAt: at('2026-12-27T21:00:00Z') }, { completedAt: at('2026-12-28T10:00:00Z') }, { completedAt: at('2026-12-27T10:00:00Z') }]);
  expect((await get('activity')).body).toEqual([{ date: '2026-12-28', count: 2 }, { date: '2026-12-27', count: 1 }]);
});
