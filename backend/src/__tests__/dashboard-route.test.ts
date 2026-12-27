import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from 'vitest';
import express from 'express';
import type { AddressInfo } from 'net';
import type { Server } from 'http';

// config.ts JWT secret'larsiz process.exit qiladi — importlardan oldin tasodifiy qiymat beriladi
const mocks = vi.hoisted(() => {
  const randomKey = () => Array.from({ length: 48 }, () => Math.floor(Math.random() * 36).toString(36)).join('');
  process.env.JWT_SECRET = randomKey();
  process.env.JWT_REFRESH_SECRET = randomKey();
  return { invoices: vi.fn(), tasks: vi.fn(), count: vi.fn(), first: vi.fn() };
});
vi.mock('../prisma', () => ({
  prisma: { invoice: { findMany: mocks.invoices }, task: { findMany: mocks.tasks, count: mocks.count, findFirst: mocks.first } },
}));

import dashboardRouter from '../routes/dashboard';
import { appCache } from '../services/cache';
import { signAccessToken } from '../utils/jwt';

const token = signAccessToken({ sub: 1, role: 'ADMIN', branchId: 1, name: 'Admin' });
let server: Server;
let base = '';
beforeAll(async () => {
  const app = express().use('/dashboard', dashboardRouter);
  await new Promise<void>((done) => { server = app.listen(0, done); });
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/dashboard`;
});
afterAll(() => new Promise<void>((done) => { server.close(() => done()); }));
beforeEach(() => { vi.clearAllMocks(); vi.spyOn(appCache, 'get').mockReturnValue(undefined as never); });

const get = async (path: string): Promise<any> => (await fetch(`${base}${path}`, { headers: { Authorization: `Bearer ${token}` } })).json();
/** Invoys sanasi kun aniqligida saqlanadi: "YYYY-MM-DD" → UTC yarim tuni */
const on = (day: string, times = 1) => Array.from({ length: times }, () => ({ date: new Date(day) }));

describe('GET /dashboard/completed-summary', () => {
  // 2026-12-16, chorshanba, Toshkentda 10:00
  const at = async (iso: string, invoices: { date: Date }[]) => {
    vi.useFakeTimers({ now: new Date(iso), toFake: ['Date'] });
    mocks.invoices.mockResolvedValue(invoices);
    const fresh = signAccessToken({ sub: 1, role: 'ADMIN', branchId: 1, name: 'Admin' });
    const body: any = await (await fetch(`${base}/completed-summary`, { headers: { Authorization: `Bearer ${fresh}` } })).json();
    vi.useRealTimers();
    return body;
  };

  it('chala kun to‘liq kun bilan solishtirilmaydi: bugun uchun foiz yo‘q, kechagi son beriladi', async () => {
    const body = await at('2026-12-16T05:00:00Z', [...on('2026-12-15', 10), ...on('2026-12-16', 2)]);
    expect(body.today).toMatchObject({ count: 2, previousCount: 10, deltaPercent: null });
  });

  it('hafta, oy, yil: foiz bilan birga nimaga nisbatan ekani (previousCount) ham beriladi', async () => {
    const body = await at('2026-12-16T05:00:00Z', [...on('2026-12-08', 4), ...on('2026-12-15', 6)]);
    expect(body.week).toMatchObject({ count: 6, previousCount: 4, deltaPercent: 50 });
  });

  it('dushanba kuni hafta endi boshlangan: foiz berilmaydi', async () => {
    const body = await at('2026-12-14T05:00:00Z', [...on('2026-12-07', 9), ...on('2026-12-14', 1)]);
    expect(body.week).toMatchObject({ count: 1, previousCount: 9, deltaPercent: null });
  });

  it('«Bugun» mini-grafigi so‘nggi 7 kunni ko‘rsatadi, soatlarni emas (sanada soat yo‘q)', async () => {
    const body = await at('2026-12-16T05:00:00Z', [...on('2026-12-10', 3), ...on('2026-12-16', 2)]);
    expect(body.today.series.labels).toEqual(['2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13', '2026-12-14', '2026-12-15', '2026-12-16']);
    expect(body.today.series.data).toEqual([3, 0, 0, 0, 0, 0, 2]);
  });

  it('yillik mini-grafikda hali kelmagan oylar yo‘q (chiziq nolga tushib ketmaydi)', async () => {
    const body = await at('2026-03-10T05:00:00Z', on('2026-02-05', 7));
    expect(body.year.series.data).toEqual([0, 7, 0]);
  });
});

describe('GET /dashboard/unfinished-tasks', () => {
  it('kechikkanlar birinchi (eng eskisidan), keyin yangilari (eng yangisidan)', async () => {
    mocks.tasks.mockImplementation(async ({ where, orderBy }) => (where.createdAt.lt
      ? [{ id: 1, sort: orderBy }]
      : [{ id: 2, sort: orderBy }]));
    mocks.count.mockResolvedValue(7);
    mocks.first.mockResolvedValue(null);
    const body = await get('/unfinished-tasks');
    expect(body.tasks).toEqual([{ id: 1, sort: { createdAt: 'asc' } }, { id: 2, sort: { createdAt: 'desc' } }]);
    expect(body).toMatchObject({ total: 7, overdue: 7, oldest: null });
  });
});
