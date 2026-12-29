import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from 'vitest';
import express from 'express';
import { Prisma } from '@prisma/client';
import type { AddressInfo } from 'net';
import type { Server } from 'http';

const mocks = vi.hoisted(() => {
  const randomKey = () => Array.from({ length: 48 }, () => Math.floor(Math.random() * 36).toString(36)).join('');
  process.env.JWT_SECRET = randomKey();
  process.env.JWT_REFRESH_SECRET = randomKey();
  return {
    userFindMany: vi.fn(), medalFindMany: vi.fn(), transactionFindMany: vi.fn(), balance: vi.fn(),
    agrFindMany: vi.fn(), agrCount: vi.fn(), agrGroupBy: vi.fn(), agrFindUnique: vi.fn(),
    agrCreate: vi.fn(), agrUpdate: vi.fn(), agrDelete: vi.fn(), recordAudit: vi.fn(),
    runRound: vi.fn(),
  };
});

vi.mock('../prisma', () => ({
  prisma: {
    user: { findMany: mocks.userFindMany },
    userMedal: { findMany: mocks.medalFindMany },
    transaction: { findMany: mocks.transactionFindMany },
    serviceAgreement: {
      findMany: mocks.agrFindMany, count: mocks.agrCount, groupBy: mocks.agrGroupBy, findUnique: mocks.agrFindUnique,
      create: mocks.agrCreate, update: mocks.agrUpdate, delete: mocks.agrDelete,
    },
  },
}));
vi.mock('../services/socketEmitter', () => ({ socketEmitter: { toUser: vi.fn(), broadcast: vi.fn() } }));
vi.mock('../services/medalService', () => ({ MedalService: { runRound: mocks.runRound } }));
vi.mock('../services/medal-bonus', () => ({ getMedalBonusBalance: mocks.balance }));
vi.mock('../services/audit.service', async (original) => ({
  ...(await original<typeof import('../services/audit.service')>()),
  recordAudit: mocks.recordAudit,
}));

import workersRouter from '../routes/workers';
import medalsRouter from '../routes/medals';
import transactionsRouter from '../routes/transactions';
import agreementsRouter from '../routes/service-agreements';
import { requireAuth } from '../middleware/auth';
import { auditApi } from '../middleware/audit';
import { signAccessToken } from '../utils/jwt';

const OWNER_ID = 5;
const token = (id: number, role: string) => signAccessToken({ sub: id, role, branchId: 1, name: 'Xodim' });
const admin = token(1, 'ADMIN');
const manager = token(2, 'MANAGER');
const owner = token(OWNER_ID, 'DEKLARANT');
const other = token(8, 'DEKLARANT');

const agreement = {
  id: 3, clientId: 7, agreementNumber: '2026/003', agreementDate: new Date('2026-05-01'), status: 'ACTIVE',
  customerName: 'Test MChJ', customerInn: '123456789', creditLimit: new Prisma.Decimal('1000'), terminationReason: null, paymentModel: 'PREPAID',
  tariffs: [{ name: 'A', unit: 'dona', bhm: 1 }, { name: 'B', unit: 'dona', bhm: 2 }],
};

let server: Server;
let baseUrl: string;
beforeAll(async () => {
  const app = express();
  app.use(express.json());
  app.use('/api', requireAuth(), auditApi);
  app.use('/api/workers', workersRouter);
  app.use('/api/medals', medalsRouter);
  app.use('/api/transactions', transactionsRouter);
  app.use('/api/service-agreements', agreementsRouter);
  server = app.listen(0);
  await new Promise<void>((resolve) => server.once('listening', () => resolve()));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
});
afterAll(() => { server.close(); });
beforeEach(() => {
  Object.values(mocks).forEach((mock) => mock.mockReset());
  mocks.userFindMany.mockResolvedValue([]);
  mocks.medalFindMany.mockResolvedValue([
    { id: 1, userId: OWNER_ID, medalType: 'SHIELD', cashBonus: 50000 },
    { id: 2, userId: 9, medalType: 'SHIELD', cashBonus: 50000 },
  ]);
  mocks.transactionFindMany.mockResolvedValue([]);
  const money = new Prisma.Decimal(70000);
  mocks.balance.mockResolvedValue({ totalUzs: money, paidUzs: money, balanceUzs: money });
  mocks.agrFindMany.mockResolvedValue([]);
  mocks.agrCount.mockResolvedValue(0);
  mocks.agrGroupBy.mockResolvedValue([]);
  mocks.agrFindUnique.mockResolvedValue(agreement);
  mocks.agrUpdate.mockResolvedValue(agreement);
  mocks.agrDelete.mockResolvedValue(agreement);
});

const call = (path: string, auth: string, method = 'GET', body?: unknown) =>
  fetch(`${baseUrl}${path}`, {
    method,
    headers: { Authorization: `Bearer ${auth}`, 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

describe('oylik, bonus va foyda', () => {
  it("xodimlar ro'yxati (dropdown) oylikni hech kimga so'ramaydi", async () => {
    for (const auth of [other, manager, admin]) {
      expect((await call('/workers?forDropdown=true', auth)).status).toBe(200);
      expect(mocks.userFindMany.mock.lastCall?.[0].select).toMatchObject({ salary: false, email: false, phone: false, name: true });
    }
  });

  it("oylik kirim va foyda faqat adminga ochiq", async () => {
    expect((await call('/transactions/stats/monthly', other)).status).toBe(403);
    expect((await call('/transactions/stats/monthly', manager)).status).toBe(403);
    expect(mocks.transactionFindMany).not.toHaveBeenCalled();
    expect((await call('/transactions/stats/monthly', admin)).status).toBe(200);
  });

  it("medal ro'yxatida pul mukofoti faqat o'ziniki ko'rinadi, admin hammasini ko'radi", async () => {
    const bonuses = async (auth: string) =>
      ((await (await call('/medals/all', auth)).json()) as Array<{ cashBonus?: number }>).map((m) => m.cashBonus);
    expect(await bonuses(owner)).toEqual([50000, undefined]);
    expect(await bonuses(manager)).toEqual([undefined, undefined]);
    expect(await bonuses(admin)).toEqual([50000, 50000]);
    const profile = (await (await call(`/medals/user/${OWNER_ID}/medals`, other)).json()) as Array<Record<string, unknown>>;
    expect(profile[0]).not.toHaveProperty('cashBonus');
    expect(profile[0]).toHaveProperty('medalType', 'SHIELD');
  });

  it('bonus summasi faqat egasiga va adminga', async () => {
    expect((await call(`/medals/user/${OWNER_ID}/bonus`, other)).status).toBe(403);
    expect((await call(`/medals/user/${OWNER_ID}/bonus`, manager)).status).toBe(403);
    expect((await call(`/medals/user/${OWNER_ID}/bonus`, owner)).status).toBe(200);
    expect((await call(`/medals/user/${OWNER_ID}/bonus`, admin)).status).toBe(200);
  });
});

describe('medallarni qo\'lda yurgizish', () => {
  it("faqat admin, faqat ma'lum davr turi va tugagan davr hisobi bilan", async () => {
    mocks.runRound.mockResolvedValue([]);
    expect((await call('/medals/force-cron', manager, 'POST', { type: 'WEEKLY' })).status).toBe(403);
    expect((await call('/medals/force-cron', admin, 'POST', { type: 'DAILY' })).status).toBe(400);
    expect(mocks.runRound).not.toHaveBeenCalled();
    expect((await call('/medals/force-cron', admin, 'POST', { type: 'WEEKLY' })).status).toBe(200);
    expect(mocks.runRound).toHaveBeenCalledWith('WEEKLY');
  });
});

describe('xizmat shartnomalari', () => {
  it("boshqa rol tarif va kredit limitini ko'rmaydi (oddiy va view=list ro'yxatda)", async () => {
    for (const query of ['?clientId=7&status=ACTIVE', '?view=list']) {
      expect((await call(`/service-agreements${query}`, other)).status).toBe(200);
      const { select } = mocks.agrFindMany.mock.lastCall?.[0] as { select: Record<string, boolean> };
      expect(Object.keys(select).sort()).toEqual(
        ['agreementDate', 'agreementNumber', 'clientId', 'customerInn', 'customerName', 'id', 'status'],
      );
    }
    expect((await call('/service-agreements/3', other)).status).toBe(403);
  });

  it("boshqa rol yarata, o'zgartira, bekor qila va o'chira olmaydi", async () => {
    expect((await call('/service-agreements', other, 'POST', {})).status).toBe(403);
    expect((await call('/service-agreements/3', other, 'PATCH', { creditLimit: 1 })).status).toBe(403);
    expect((await call('/service-agreements/3/terminate', other, 'POST', { terminationReason: 'x' })).status).toBe(403);
    expect((await call('/service-agreements/3', other, 'DELETE')).status).toBe(403);
    expect(mocks.agrUpdate).not.toHaveBeenCalled();
    expect(mocks.agrDelete).not.toHaveBeenCalled();
  });

  const lastDetail = async (): Promise<unknown> => {
    await vi.waitFor(() => expect(mocks.recordAudit).toHaveBeenCalled());
    return mocks.recordAudit.mock.lastCall?.[0].payload.detail;
  };

  it("menejer o'zgartirsa, jurnalga eski va yangi qiymat yoziladi", async () => {
    mocks.agrUpdate.mockResolvedValue({
      ...agreement, creditLimit: new Prisma.Decimal('5000'), tariffs: [{ unit: 'dona', name: 'A', bhm: 1 }, { name: 'B', unit: 'dona', bhm: 3 }],
    });
    const tariffs = [{ name: 'A', unit: 'dona', bhm: 1 }, { name: 'B', unit: 'dona', bhm: 3 }];
    expect((await call('/service-agreements/3', manager, 'PATCH', { paymentModel: 'PREPAID', creditLimit: 5000, tariffs })).status).toBe(200);
    expect(await lastDetail()).toEqual({
      contractNumber: '2026/003', name: 'Test MChJ',
      changes: expect.arrayContaining([
        { fieldLabel: 'Kredit limiti', oldValue: '1000', newValue: '5000' },
        // Faqat o'zgargan qator, "A" emas
        { fieldLabel: 'Tariflar jadvali', oldValue: '[{"bhm":2,"name":"B","unit":"dona"}]', newValue: '[{"bhm":3,"name":"B","unit":"dona"}]' },
      ]),
    });
  });

  it("o'chirilgan qoralama raqami va korxonasi jurnalda qoladi", async () => {
    mocks.agrFindUnique.mockResolvedValue({ status: 'DRAFT' });
    expect((await call('/service-agreements/3', manager, 'DELETE')).status).toBe(204);
    expect(await lastDetail()).toMatchObject({ contractNumber: '2026/003', name: 'Test MChJ' });
  });

  it("tuzilgan shartnoma o'chirilmaydi, tugatilgani o'zgartirilmaydi", async () => {
    for (const status of ['ACTIVE', 'TERMINATED']) {
      mocks.agrFindUnique.mockResolvedValue({ ...agreement, status });
      expect((await call('/service-agreements/3', admin, 'DELETE')).status).toBe(400);
    }
    expect((await call('/service-agreements/3', admin, 'PATCH', { paymentModel: 'PREPAID', status: 'DRAFT' })).status).toBe(400);
    // Avval qoralamaga qaytarib, keyin o'chirish yo'li ham yopiq
    mocks.agrFindUnique.mockResolvedValue(agreement);
    expect((await call('/service-agreements/3', admin, 'PATCH', { paymentModel: 'PREPAID', status: 'DRAFT' })).status).toBe(400);
    expect(mocks.agrDelete).not.toHaveBeenCalled();
    expect(mocks.agrUpdate).not.toHaveBeenCalled();
  });

  it("tekshiruv bilan yozuv orasida holat o'zgarsa saqlanmaydi", async () => {
    mocks.agrFindUnique.mockResolvedValue(agreement);
    mocks.agrUpdate.mockRejectedValue({ code: 'P2025' });
    expect((await call('/service-agreements/3', manager, 'PATCH', { paymentModel: 'PREPAID', status: 'ACTIVE' })).status).toBe(400);
    expect(mocks.agrUpdate.mock.lastCall![0].where).toEqual({ id: 3, status: 'ACTIVE' });
  });
});
