import type { AddressInfo } from 'net';
import type { Server } from 'http';
import express from 'express';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({ findPayment: vi.fn(), updatePayment: vi.fn(), findBalance: vi.fn(), updateBalance: vi.fn(), createBalance: vi.fn(), contracts: vi.fn(), client: vi.fn() }));
vi.mock('../prisma', () => {
  const prisma = {
    transaction: { findUnique: m.findPayment, update: m.updatePayment },
    accountBalance: { findUnique: m.findBalance, update: m.updateBalance, create: m.createBalance },
    contract: { findMany: m.contracts },
    client: { findUnique: m.client },
  };
  return { prisma: { ...prisma, $transaction: (run: (tx: typeof prisma) => unknown) => run(prisma) } };
});
vi.mock('../middleware/auth', () => ({ requireAuth: () => (_req: unknown, _res: unknown, next: () => void) => next() }));
vi.mock('../services/email-guard', () => ({ watchSavedAddresses: vi.fn() }));
vi.mock('../services/client-debt', async (original) => ({
  ...(await original<typeof import('../services/client-debt')>()),
  loadUsdRateAt: async () => ({ rateAt: () => 12_000, latest: 12_000 }),
}));

import { Decimal } from '@prisma/client/runtime/library';
import { ClientRepository } from '../repositories/client.repository';
import contractsRouter from '../routes/contracts';
import transactionsRouter from '../routes/transactions';
import { ClientService } from '../services/client.service';

let server: Server;
let base: string;
beforeAll(async () => {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => { (req as unknown as { user: unknown }).user = { id: 1, role: 'ADMIN', name: 'Admin' }; next(); });
  app.use('/transactions', transactionsRouter);
  app.use('/contracts', contractsRouter);
  server = app.listen(0);
  await new Promise<void>((resolve) => server.once('listening', () => resolve()));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => { server.close(); });
beforeEach(() => { Object.values(m).forEach((mock) => mock.mockReset()); });

describe("to'lovni tuzatish", () => {
  const old = { id: 7, type: 'INCOME', amount: new Decimal(1_000_000), originalAmount: new Decimal(1_000_000), currency: 'UZS', originalCurrency: 'UZS', paymentMethod: 'CASH', clientId: 5, taskId: 44, branchId: 2, workerId: null };
  const put = (body: object) => fetch(`${base}/transactions/7`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

  it("ish va filialga bog'lanishi uzilmaydi: forma ularni yubormaydi", async () => {
    m.findPayment.mockResolvedValue(old);
    m.updatePayment.mockImplementation(async ({ data }) => ({ id: 7, ...data }));
    m.findBalance.mockImplementation(async ({ where }) => ({ id: where.type_currency.type === 'CASH' ? 1 : 2, balance: new Decimal(5_000_000) }));
    const res = await put({ type: 'INCOME', clientId: 5, amount: 1_500_000, currency: 'UZS', date: '2026-12-01T09:30:00.000Z', comment: '', paymentMethod: 'CARD' });
    expect(res.status).toBe(200);
    const { data } = m.updatePayment.mock.calls[0][0];
    // Prisma undefined maydonga tegmaydi, null esa bo'shatadi
    expect(data.taskId).toBeUndefined();
    expect(data.branchId).toBeUndefined();
    expect(Number(data.amount_uzs)).toBe(1_500_000);
    // Naqddan eski summa qaytadi, kartaga yangisi tushadi
    expect(m.updateBalance.mock.calls.map(([{ where, data: { balance } }]) => [where.id, Number(balance)])).toEqual([[1, 4_000_000], [2, 6_500_000]]);
  });
});

it("shartnomalar ro'yxatida nechta invoysi borligi ketadi", async () => {
  m.contracts.mockResolvedValue([{ id: 9, contractNumber: '12', _count: { invoices: 3 } }]);
  const res = await fetch(`${base}/contracts/client/5?selectList=true`);
  expect(await res.json()).toEqual([{ id: 9, contractNumber: '12', invoicesCount: 3 }]);
});

it("mijoz kartasidagi to'lovda usuli bor; xodimga to'lovlar ketmaydi", async () => {
  m.client.mockResolvedValue({
    id: 5, name: 'Iqbol', dealAmount: new Decimal(100), dealAmountCurrency: 'UZS', dealAmount_currency: 'UZS', initialDebt: null, initialDebtCurrency: null, tasks: [],
    transactions: [{ id: 7, amount: new Decimal(10), currency: 'UZS', date: new Date('2026-12-01'), amount_uzs: new Decimal(10), exchange_rate: new Decimal(1), comment: null, paymentMethod: 'CARD' }],
  });
  const service = new ClientService(new ClientRepository());
  expect((await service.getClientById(5, true))!.transactions).toEqual([expect.objectContaining({ id: 7, paymentMethod: 'CARD' })]);
  expect((await service.getClientById(5, false))!.transactions).toEqual([]);
  expect(m.client.mock.calls[0][0].include.transactions.select).toMatchObject({ paymentMethod: true });
});
