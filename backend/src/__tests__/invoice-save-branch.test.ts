import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import express from 'express';
import type { AddressInfo } from 'net';
import type { Server } from 'http';

const mocks = vi.hoisted(() => ({ task: vi.fn(), stage: vi.fn(), saveInvoice: vi.fn() }));

vi.mock('../prisma', () => ({
  prisma: { task: { findUnique: mocks.task }, taskStage: { findFirst: mocks.stage } },
}));
vi.mock('../server', () => ({ io: { emit: vi.fn(), to: vi.fn() } }));
vi.mock('../middleware/auth', async (original) => ({
  ...(await original<typeof import('../middleware/auth')>()),
  requireAuth: () => (_req: unknown, _res: unknown, next: () => void) => next(),
}));
vi.mock('../services/invoice-save.service', async (original) => ({
  ...(await original<typeof import('../services/invoice-save.service')>()),
  saveInvoice: mocks.saveInvoice,
}));

import invoicesRouter from '../routes/invoices';

let server: Server;
let url: string;
let user: { id: number; role: string; branchId: number | null; name: string };

beforeAll(async () => {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => { (req as unknown as { user: unknown }).user = user; next(); });
  app.use('/invoices', invoicesRouter);
  server = app.listen(0);
  await new Promise<void>((resolve) => server.once('listening', () => resolve()));
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/invoices`;
});
afterAll(() => { server.close(); });
beforeEach(() => {
  Object.values(mocks).forEach((mock) => mock.mockReset());
  mocks.stage.mockResolvedValue(null);
  mocks.saveInvoice.mockResolvedValue({ invoice: { id: 3, taskId: 5, totalAmount: 0, items: [] }, isNew: false, warnings: [], changes: [] });
  user = { id: 7, role: 'DEKLARANT', branchId: 1, name: 'X' };
});

const save = () => fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ taskId: 5, date: '2026-12-01', items: [] }) });

describe('POST /invoices — filial chegarasi', () => {
  it("boshqa filial vazifasi: 403, hech narsa saqlanmaydi", async () => {
    mocks.task.mockResolvedValue({ branchId: 2 });
    expect((await save()).status).toBe(403);
    expect(mocks.saveInvoice).not.toHaveBeenCalled();
  });

  it("o'z filiali saqlanadi", async () => {
    mocks.task.mockResolvedValue({ branchId: 1 });
    expect((await save()).status).toBe(200);
    expect(mocks.saveInvoice).toHaveBeenCalledOnce();
  });

  it("boshqa filial vazifasida bosqichi bor xodim saqlay oladi", async () => {
    mocks.task.mockResolvedValue({ branchId: 2 });
    mocks.stage.mockResolvedValue({ id: 1 });
    expect((await save()).status).toBe(200);
  });

  it.each(['ADMIN', 'MANAGER'])('%s istalgan filialnikini saqlaydi', async (role) => {
    user = { ...user, role };
    mocks.task.mockResolvedValue({ branchId: 2 });
    expect((await save()).status).toBe(200);
  });

  it("filial tekshiruvi yiqilsa saqlanmaydi", async () => {
    mocks.task.mockRejectedValue(new Error('db down'));
    expect((await save()).status).toBe(500);
    expect(mocks.saveInvoice).not.toHaveBeenCalled();
  });
});
