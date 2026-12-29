import type { AddressInfo } from 'net';
import type { Server } from 'http';
import express from 'express';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({
  role: 'ADMIN',
  details: [] as unknown[],
  toUser: vi.fn(),
  db: {
    faq: { findMany: vi.fn(), findUnique: vi.fn(), create: vi.fn(), update: vi.fn(), updateMany: vi.fn(), delete: vi.fn(), aggregate: vi.fn() },
    user: { findMany: vi.fn() },
    notification: { createMany: vi.fn() },
  },
}));
vi.mock('../prisma', () => ({ prisma: { ...m.db, $transaction: (ops: Promise<unknown>[]) => Promise.all(ops) } }));
vi.mock('../middleware/auth', () => ({
  requireAuth: (...roles: string[]) => (_req: unknown, res: express.Response, next: () => void) => {
    if (roles.length > 0 && !roles.includes(m.role)) { res.status(403).json({ error: 'Forbidden' }); return; }
    next();
  },
}));
vi.mock('../middleware/audit', () => ({ setAuditDetail: (_res: unknown, detail: unknown) => { m.details.push(detail); } }));
vi.mock('../services/socketEmitter', () => ({ socketEmitter: { toUser: m.toUser } }));

import faq from '../routes/faq';

let server: Server;
let base: string;
beforeAll(async () => {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => { (req as unknown as { user: unknown }).user = { id: 7, role: m.role, name: 'Aziz' }; next(); });
  app.use('/faq', faq);
  server = app.listen(0);
  await new Promise<void>((resolve) => server.once('listening', () => resolve()));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));
beforeEach(() => {
  m.role = 'ADMIN';
  m.details = [];
  m.toUser.mockReset();
  for (const table of Object.values(m.db)) for (const fn of Object.values(table)) fn.mockReset();
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

const call = async (method: string, path: string, body?: unknown) => {
  const response = await fetch(`${base}${path}`, { method, headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await response.text();
  return { status: response.status, body: text ? JSON.parse(text) : null };
};
const valid = { question: ' CMR nima? ', answer: 'Yuk xati' };

describe('savol-javob', () => {
  it.each(['SELLER', 'MANAGER', 'DEKLARANT', 'CERTIFICATE_WORKER'])("%s o'qiydi va savol yuboradi, lekin o'zgartira olmaydi", async (role) => {
    m.role = role;
    m.db.faq.findMany.mockResolvedValue([]);
    m.db.user.findMany.mockResolvedValue([{ id: 1 }]);
    expect((await call('GET', '/faq')).status).toBe(200);
    expect((await call('POST', '/faq/questions', { question: 'Qanday qilinadi?' })).status).toBe(201);
    expect((await call('POST', '/faq', valid)).status).toBe(403);
    expect((await call('PUT', '/faq/1', valid)).status).toBe(403);
    expect((await call('PUT', '/faq/order', { ids: [1] })).status).toBe(403);
    expect((await call('DELETE', '/faq/1')).status).toBe(403);
  });

  it("ro'yxat tartib raqami, teng bo'lsa qo'shilgan navbati bilan chiqadi", async () => {
    m.db.faq.findMany.mockResolvedValue([]);
    await call('GET', '/faq');
    expect(m.db.faq.findMany).toHaveBeenCalledWith({ orderBy: [{ orderIndex: 'asc' }, { id: 'asc' }] });
  });

  it("yangi savol ro'yxat oxiriga tushadi, bo'sh maydonlar null bo'ladi", async () => {
    m.db.faq.aggregate.mockResolvedValue({ _max: { orderIndex: 4 } });
    m.db.faq.create.mockResolvedValue({ id: 9 });
    expect((await call('POST', '/faq', { ...valid, topic: ' ', imageUrl: '', imageDescription: '' })).status).toBe(201);
    expect(m.db.faq.create).toHaveBeenCalledWith({ data: { question: 'CMR nima?', answer: 'Yuk xati', topic: null, imageUrl: null, imageDescription: null, orderIndex: 5 } });
  });

  it("tahrirlash savolning o'rnini o'zgartirmaydi", async () => {
    m.db.faq.findUnique.mockResolvedValue({ id: 3 });
    m.db.faq.update.mockResolvedValue({ id: 3 });
    expect((await call('PUT', '/faq/3', { ...valid, orderIndex: 0 })).status).toBe(200);
    expect(m.db.faq.update.mock.calls[0][0].data).not.toHaveProperty('orderIndex');
  });

  it("tartib bir martada saqlanadi, takror yoki bo'sh ro'yxat rad etiladi", async () => {
    m.db.faq.updateMany.mockResolvedValue({ count: 1 });
    expect((await call('PUT', '/faq/order', { ids: [5, 2] })).status).toBe(200);
    expect(m.db.faq.updateMany.mock.calls.map(([args]) => [args.where.id, args.data.orderIndex])).toEqual([[5, 0], [2, 1]]);
    for (const ids of [[], [1, 1], ['a']]) expect((await call('PUT', '/faq/order', { ids })).status).toBe(400);
  });

  it("xato o'zbekcha matn bo'ladi, xavfli manzil qabul qilinmaydi, yo'q savol 404", async () => {
    expect((await call('POST', '/faq', { question: ' ', answer: 'a' })).body).toEqual({ error: 'Savolni yozing' });
    expect((await call('POST', '/faq', { question: 'a' })).body).toEqual({ error: 'Javobni yozing' });
    expect((await call('POST', '/faq', { ...valid, imageUrl: 'javascript:alert(1)' })).status).toBe(400);
    m.db.faq.findUnique.mockResolvedValue(null);
    expect((await call('PUT', '/faq/99', valid)).status).toBe(404);
    expect((await call('DELETE', '/faq/99')).status).toBe(404);
    expect((await call('DELETE', '/faq/abc')).status).toBe(404);
  });

  it("o'chirilgan savolning matni jurnalda qoladi", async () => {
    m.db.faq.findUnique.mockResolvedValue({ id: 3, question: 'CMR nima?' });
    expect((await call('DELETE', '/faq/3')).status).toBe(204);
    expect(m.details).toEqual([{ name: 'CMR nima?' }]);
  });
});

describe('savol yuborish', () => {
  beforeEach(() => { m.role = 'DEKLARANT'; m.db.user.findMany.mockResolvedValue([{ id: 1 }, { id: 2 }]); });

  it("hamma faol adminga yetib boradi, ichida \"invoys\" so'zi bo'lsa ham", async () => {
    expect((await call('POST', '/faq/questions', { question: 'Invoys raqami qayerda?' })).status).toBe(201);
    expect(m.db.user.findMany.mock.calls[0][0].where).toEqual({ role: 'ADMIN', active: true });
    expect(m.db.notification.createMany.mock.calls[0][0].data).toMatchObject([1, 2].map((userId) => ({
      userId, type: 'SYSTEM', message: 'Aziz: Invoys raqami qayerda?', actionUrl: `/faq?yangi=${encodeURIComponent('Invoys raqami qayerda?')}`,
    })));
    expect(m.toUser).toHaveBeenCalledTimes(2);
  });

  it('yetib bormasa "yuborildi" demaydi', async () => {
    m.db.notification.createMany.mockRejectedValue(new Error('db'));
    expect((await call('POST', '/faq/questions', { question: 'Qanday qilinadi?' })).status).toBe(500);
    m.db.user.findMany.mockResolvedValue([]);
    expect((await call('POST', '/faq/questions', { question: 'Qanday qilinadi?' })).status).toBe(500);
    expect((await call('POST', '/faq/questions', { question: ' a ' })).body).toEqual({ error: "Savolni to'liqroq yozing" });
  });
});
