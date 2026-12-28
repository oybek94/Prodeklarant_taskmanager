import type { AddressInfo } from 'net';
import type { Server } from 'http';
import express from 'express';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => {
  const randomKey = () => Array.from({ length: 48 }, () => Math.floor(Math.random() * 36).toString(36)).join('');
  process.env.JWT_SECRET = randomKey();
  process.env.JWT_REFRESH_SECRET = randomKey();
  return {
    findUnique: vi.fn(), update: vi.fn(), activityCreate: vi.fn(), activityFindFirst: vi.fn(),
    clientFindFirst: vi.fn(), notificationCreate: vi.fn(), notify: vi.fn(), toUser: vi.fn(),
  };
});
vi.mock('../prisma', () => {
  const prisma = {
    lead: { findUnique: mocks.findUnique, update: mocks.update },
    leadActivity: { create: mocks.activityCreate, findFirst: mocks.activityFindFirst },
    client: { findFirst: mocks.clientFindFirst },
    notification: { create: mocks.notificationCreate },
    $transaction: (work: (tx: unknown) => unknown) => work(prisma),
  };
  return { prisma };
});
vi.mock('../services/socketEmitter', () => ({ socketEmitter: { toUser: mocks.toUser } }));
vi.mock('../services/notificationService', () => ({ notify: mocks.notify, getAdminUserIds: vi.fn(async () => [1]) }));

import leadsRouter from '../routes/leads';

const SELLER = { id: 7, role: 'SELLER', name: 'Dilshod' };
let stored: Record<string, unknown>;
let server: Server;
let url: string;
beforeAll(async () => {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => { (req as unknown as { user: unknown }).user = SELLER; next(); });
  app.use('/api/leads', leadsRouter);
  server = app.listen(0);
  await new Promise<void>((resolve) => server.once('listening', () => resolve()));
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/leads/5`;
});
afterAll(() => { server.close(); });
beforeEach(() => {
  Object.values(mocks).forEach((mock) => mock.mockReset());
  stored = { id: 5, companyName: 'Iqbol', phone: '901234567', stage: 'COLD', nextCallAt: null, clientId: null, estimatedExportVolume: null, contactPerson: null, assignedToId: 7, assignedTo: { id: 7, name: 'Dilshod' } };
  mocks.findUnique.mockImplementation(async () => ({ ...stored, activities: [] }));
  mocks.update.mockImplementation(async ({ data }) => { stored = { ...stored, ...data }; return stored; });
  mocks.activityCreate.mockImplementation(async ({ data }) => ({ id: 90, ...data }));
  mocks.activityFindFirst.mockResolvedValue(null);
  mocks.clientFindFirst.mockResolvedValue(null);
});
const put = async (body: unknown) => {
  const res = await fetch(url, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  return { status: res.status, body: await res.json() as Record<string, unknown> };
};
const written = () => mocks.activityCreate.mock.calls.map(([arg]) => arg.data as { type: string; note: string; createdAt: Date });

describe("qo'ng'iroq natijasi bitta so'rovda saqlanadi", () => {
  it("yozuv, bosqich va keyingi vaqt birga; xodim yozgani bosqich yozuvidan keyin turadi", async () => {
    const { status, body } = await put({ activity: { type: 'call', note: " Narx so'radi " }, stage: 'IN_PROGRESS', nextCallAt: '2026-12-29T05:00:00.000Z' });
    expect(status).toBe(200);
    expect(mocks.update.mock.calls[0][0].data).toEqual({ stage: 'IN_PROGRESS', nextCallAt: new Date('2026-12-29T05:00:00.000Z'), reminderSent: false });
    const [stage, call] = written();
    expect(stage).toMatchObject({ type: 'stage_change', note: 'Bosqich: Yangi → Aloqada' });
    expect(call).toMatchObject({ type: 'call', note: "Narx so'radi" });
    expect(call.createdAt.getTime()).toBeGreaterThan(stage.createdAt.getTime());
    // Javob — sahifaning to'liq ma'lumoti: saqlangach yana so'rash shart emas
    expect(body).toMatchObject({ id: 5, stage: 'IN_PROGRESS', activities: [], client: null });
  });

  it("vaqt null bo'lsa o'chadi, yuborilmasa tegilmaydi", async () => {
    await put({ nextCallAt: null });
    await put({ companyName: 'Iqbol Trade' });
    expect(mocks.update.mock.calls.map(([arg]) => arg.data)).toEqual([{ nextCallAt: null, reminderSent: false }, { companyName: 'Iqbol Trade' }]);
    expect(written()).toEqual([]);
  });

  it.each([{ stage: 'YOQ' }, { nextCallAt: 'ertaga' }, { activity: { type: 'import', note: 'x' } }, { activity: { type: 'call', note: '  ' } }])("noto'g'ri qiymat saqlanmaydi: %j", async (body) => {
    expect((await put(body)).status).toBe(400);
    expect(mocks.update).not.toHaveBeenCalled();
  });
});

describe('sotuvchi lidni mijozga o‘tkazadi', () => {
  it('lid darhol o‘tadi, adminga karta ochish haqida alohida xabar boradi', async () => {
    const { status, body } = await put({ stage: 'CLOSED_WON' });
    expect(status).toBe(200);
    expect(body.stage).toBe('CLOSED_WON');
    expect(mocks.notify).toHaveBeenCalledWith(expect.objectContaining({ userIds: [1], title: 'Mijoz kartasini oching', actionUrl: '/leads/5', excludeUserId: 7 }));
    expect(mocks.toUser).toHaveBeenCalledWith(1, 'LEAD_WON', expect.objectContaining({ companyName: 'Iqbol' }));
  });

  it('karta bilan birga o‘tsa yoki keyin faqat karta biriktirilsa, xabar yuborilmaydi', async () => {
    await put({ stage: 'CLOSED_WON', clientId: 3 });
    expect(mocks.notify).not.toHaveBeenCalled();
    mocks.toUser.mockClear();
    await put({ stage: 'CLOSED_WON', clientId: 3 });
    expect(mocks.toUser).not.toHaveBeenCalled();
  });
});

describe('mijoz kartasi', () => {
  const client = async () => (await (await fetch(url)).json() as { client: unknown }).client;

  it('biriktirilgani bo‘lmasa nomi yoki telefoni bo‘yicha topiladi; mijoz bo‘lmagan lidda qidirilmaydi', async () => {
    expect(await client()).toBeNull();
    expect(mocks.clientFindFirst).not.toHaveBeenCalled();
    stored.stage = 'CLOSED_WON';
    mocks.clientFindFirst.mockResolvedValue({ id: 3, name: 'Iqbol' });
    expect(await client()).toEqual({ id: 3, name: 'Iqbol' });
    expect(mocks.clientFindFirst.mock.calls[0][0].where).toEqual({ OR: [{ name: 'Iqbol' }, { phone: '901234567' }] });
    stored.clientId = 3;
    await client();
    expect(mocks.clientFindFirst.mock.calls[1][0].where).toEqual({ id: 3 });
  });

  it('lid yo‘q — 404', async () => {
    mocks.findUnique.mockResolvedValue(null);
    expect((await fetch(url)).status).toBe(404);
  });
});
