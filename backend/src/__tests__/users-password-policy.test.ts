import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from 'vitest';
import express from 'express';
import { randomBytes } from 'crypto';
import type { AddressInfo } from 'net';
import type { Server } from 'http';

// config.ts JWT secret'larsiz process.exit qiladi — importlardan oldin o'rnatamiz.
// Qiymatlar har ishga tushishda tasodifiy: manbada qotirilgan kalit yo'q.
const mocks = vi.hoisted(() => {
  const randomKey = () => Array.from({ length: 48 }, () => Math.floor(Math.random() * 36).toString(36)).join('');
  process.env.JWT_SECRET = randomKey();
  process.env.JWT_REFRESH_SECRET = randomKey();
  return {
    userFindUnique: vi.fn(),
    userFindFirst: vi.fn(),
    userFindMany: vi.fn(),
    userCreate: vi.fn(),
    userUpdate: vi.fn(),
    userDelete: vi.fn(),
    count: vi.fn(),
    branchFindFirst: vi.fn(),
  };
});

vi.mock('../prisma', () => ({
  prisma: {
    user: {
      findUnique: mocks.userFindUnique,
      findFirst: mocks.userFindFirst,
      findMany: mocks.userFindMany,
      create: mocks.userCreate,
      update: mocks.userUpdate,
      delete: mocks.userDelete,
    },
    ...Object.fromEntries(['task', 'taskStage', 'taskError', 'taskVersion', 'kpiLog', 'transaction', 'taskDocument', 'archiveDocument', 'workerPayment', 'previousYearWorkerDebt'].map((table) => [table, { count: mocks.count }])),
    branch: { findFirst: mocks.branchFindFirst },
  },
}));

import usersRouter from '../routes/users';
import { signAccessToken } from '../utils/jwt';
import { hashPassword } from '../utils/hash';

let server: Server;
let baseUrl: string;

const adminToken = signAccessToken({ sub: 1, role: 'ADMIN', branchId: 1, name: 'Admin' });
const longPassword = randomBytes(9).toString('base64url'); // 12 belgi
const shortPassword = longPassword.slice(0, 7);

const adminPassword = randomBytes(9).toString('base64url');
let adminHash: string;

// Admin o'z parolini tasdiqlaydi (currentPassword); `currentPassword: undefined` — tasdiqsiz so'rov
const send = (method: 'POST' | 'PUT' | 'DELETE', path: string, body: unknown) =>
  fetch(`${baseUrl}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({ currentPassword: adminPassword, ...(body as object) }),
  });

beforeAll(async () => {
  adminHash = await hashPassword(adminPassword);
  const app = express();
  app.use(express.json());
  app.use('/api/users', usersRouter);
  server = app.listen(0);
  await new Promise<void>((resolve) => server.once('listening', () => resolve()));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(() => {
  server.close();
});

beforeEach(() => {
  Object.values(mocks).forEach((mock) => mock.mockReset());
  mocks.userFindUnique.mockResolvedValue({ id: 10, role: 'DEKLARANT', branchId: 1, active: true, phone: '+998901234567', email: 'a@b.test', passwordHash: adminHash });
  mocks.userFindFirst.mockResolvedValue(null);
  mocks.userFindMany.mockResolvedValue([]);
  mocks.count.mockResolvedValue(0);
  mocks.branchFindFirst.mockResolvedValue({ id: 1 });
  mocks.userCreate.mockResolvedValue({ id: 10, name: 'Yangi', email: 'a@b.test', role: 'DEKLARANT', branchId: 1 });
  mocks.userUpdate.mockResolvedValue({ id: 10, name: 'Yangi', email: 'a@b.test', role: 'DEKLARANT', branchId: 1, active: true });
});

describe('kirish huquqini berish admin parolini talab qiladi', () => {
  const newUser = { name: 'Yangi xodim', password: longPassword, role: 'DEKLARANT', branchId: 1, phone: '901234567' };
  const cases = [
    ['xodim yaratish', 'POST', '/api/users', newUser],
    ['parol almashtirish', 'PUT', '/api/users/10', { password: longPassword }],
    ['ADMIN roli berish', 'PUT', '/api/users/10', { role: 'ADMIN' }],
    ['menejer roli berish', 'PUT', '/api/users/10', { role: 'MANAGER' }],
    ['filial cheklovini olib tashlash', 'PUT', '/api/users/10', { branchId: null }],
    ['kirish telefonini almashtirish', 'PUT', '/api/users/10', { phone: '907654321' }],
    ['Google manzilini berish', 'PUT', '/api/users/10', { googleEmail: 'yangi@gmail.com' }],
    ['emailni almashtirish', 'PUT', '/api/users/10', { email: 'boshqa@b.test' }],
  ] as const;

  it.each(cases)('%s: tasdiqsiz — 400, noto\'g\'ri parol — 403, hech narsa yozilmaydi', async (_name, method, path, body) => {
    const missing = await send(method, path, { ...body, currentPassword: undefined });
    expect(missing.status).toBe(400);
    expect(((await missing.json()) as { code: string }).code).toBe('PASSWORD_REQUIRED');
    const wrong = await send(method, path, { ...body, currentPassword: 'notogri' });
    expect(wrong.status).toBe(403);
    expect(((await wrong.json()) as { code: string }).code).toBe('PASSWORD_INVALID');
    expect(mocks.userCreate).not.toHaveBeenCalled();
    expect(mocks.userUpdate).not.toHaveBeenCalled();
    expect((await send(method, path, body)).ok).toBe(true); // hisob nolga qaytadi
  });

  it('bloklangan xodimni qayta faollashtirish parol talab qiladi, bloklash esa yo\'q', async () => {
    expect((await send('PUT', '/api/users/10', { active: false, currentPassword: undefined })).status).toBe(200);
    mocks.userUpdate.mockClear();
    mocks.userFindUnique.mockResolvedValue({ id: 10, role: 'ADMIN', branchId: 1, active: false, passwordHash: adminHash });
    expect((await send('PUT', '/api/users/10', { active: true, currentPassword: undefined })).status).toBe(400);
    expect(mocks.userUpdate).not.toHaveBeenCalled();
    expect((await send('PUT', '/api/users/10', { active: true })).status).toBe(200);
  });

  it('o\'zgarmagan telefon va email parol so\'ramaydi', async () => {
    const same = { phone: '90 123 45 67', email: 'a@b.test', role: 'DEKLARANT', branchId: 1, active: true, currentPassword: undefined };
    expect((await send('PUT', '/api/users/10', same)).status).toBe(200);
  });

  it('oddiy tahrirlash parol so\'ramaydi', async () => {
    expect((await send('PUT', '/api/users/10', { name: 'Yangi ism', currentPassword: undefined })).status).toBe(200);
  });
});

describe("xodim ma'lumotini tahrirlash", () => {
  it("oylikni tozalash saqlanadi va parol so'ramaydi", async () => {
    expect((await send('PUT', '/api/users/10', { salary: null, currentPassword: undefined })).status).toBe(200);
    expect(mocks.userUpdate.mock.calls[0][0].data).toMatchObject({ salary: null });
  });

  it('sertifikat xodimi qo\'shiladi va shu rolda saqlanadi', async () => {
    expect((await send('POST', '/api/users', { name: 'Yangi xodim', password: longPassword, role: 'CERTIFICATE_WORKER', branchId: 1, phone: '901234567' })).status).toBe(201);
    expect((await send('PUT', '/api/users/10', { role: 'CERTIFICATE_WORKER' })).status).toBe(200);
  });

  it("xato matni o'zbekcha", async () => {
    const res = await send('PUT', '/api/users/10', { name: 'A' });
    expect([res.status, await res.json()]).toEqual([400, { error: "Ism kamida 2 ta harfdan iborat bo'lsin" }]);
  });
});

describe('xodim paroli — minimal uzunlik (8 belgi)', () => {
  it('qisqa parol bilan xodim yaratilmaydi', async () => {
    const res = await send('POST', '/api/users', { name: 'Yangi xodim', password: shortPassword, role: 'DEKLARANT', branchId: 1, phone: '901234567' });
    expect(res.status).toBe(400);
    expect(mocks.userCreate).not.toHaveBeenCalled();
  });

  it('yetarli uzunlikdagi parol bilan xodim yaratiladi', async () => {
    const res = await send('POST', '/api/users', { name: 'Yangi xodim', password: longPassword, role: 'DEKLARANT', branchId: 1, phone: '901234567' });
    expect(res.status).toBe(201);
    expect(mocks.userCreate).toHaveBeenCalledTimes(1);
  });

  it('parolni qisqasiga almashtirib bo\'lmaydi', async () => {
    const res = await send('PUT', '/api/users/10', { password: shortPassword });
    expect(res.status).toBe(400);
    expect(mocks.userUpdate).not.toHaveBeenCalled();
  });

  it('parolsiz tahrirlash (masalan faqat ism) odatdagidek ishlaydi', async () => {
    const res = await send('PUT', '/api/users/10', { name: 'Yangi ism' });
    expect(res.status).toBe(200);
    expect(mocks.userUpdate).toHaveBeenCalledTimes(1);
  });

  describe('tokenlarni bekor qilish (tokenVersion)', () => {
    const sentData = () => mocks.userUpdate.mock.calls[0][0].data;

    it('Google manzili normallashtiriladi; birinchi marta berilsa sessiya yopilmaydi, almashsa yoki olib tashlansa yopiladi', async () => {
      await send('PUT', '/api/users/10', { googleEmail: ' Yangi@Gmail.com ' });
      expect(sentData()).toMatchObject({ googleEmail: 'yangi@gmail.com' });
      expect(sentData().tokenVersion).toBeUndefined();
      mocks.userUpdate.mockClear();
      mocks.userFindUnique.mockResolvedValue({ id: 10, role: 'DEKLARANT', branchId: 1, active: true, googleEmail: 'eski@gmail.com', passwordHash: adminHash });
      await send('PUT', '/api/users/10', { googleEmail: '' });
      expect(sentData()).toMatchObject({ googleEmail: null, tokenVersion: { increment: 1 } });
    });

    it('boshqa xodimdagi Google manzili — 400', async () => {
      mocks.userFindFirst.mockResolvedValue({ id: 11 });
      expect((await send('PUT', '/api/users/10', { googleEmail: 'band@gmail.com' })).status).toBe(400);
      expect(mocks.userUpdate).not.toHaveBeenCalled();
    });

    it('parol almashsa versiya oshadi', async () => {
      await send('PUT', '/api/users/10', { password: 'yetarlicha-uzun-1' });
      expect(sentData().tokenVersion).toEqual({ increment: 1 });
    });

    it('rol yoki filial haqiqatan o\'zgarsa versiya oshadi', async () => {
      await send('PUT', '/api/users/10', { role: 'SELLER' });
      expect(sentData().tokenVersion).toEqual({ increment: 1 });
      mocks.userUpdate.mockClear();
      await send('PUT', '/api/users/10', { branchId: 2 });
      expect(sentData().tokenVersion).toEqual({ increment: 1 });
    });

    it('bloklansa versiya oshadi', async () => {
      await send('PUT', '/api/users/10', { active: false });
      expect(sentData().tokenVersion).toEqual({ increment: 1 });
    });

    it('forma o\'zgarmagan rol/filial/faollikni yuborsa — xodim tizimdan chiqarilmaydi', async () => {
      await send('PUT', '/api/users/10', { name: 'Yangi ism', role: 'DEKLARANT', branchId: 1, active: true, password: '' });
      expect(sentData()).not.toHaveProperty('tokenVersion');
    });
  });
});

describe("admin o'zini yopib qo'ymaydi: tizimda doim faol admin qoladi", () => {
  const admin = { id: 1, role: 'ADMIN', branchId: 1, active: true, phone: '+998901234567', email: 'a@b.test' };
  beforeEach(() => mocks.userFindUnique.mockResolvedValue({ ...admin, passwordHash: adminHash }));

  it.each([
    ['arxivlash', 'PUT', { active: false }, "O'zingizni arxivlab bo'lmaydi"],
    ['rolini almashtirish', 'PUT', { role: 'DEKLARANT' }, "O'z rolingizni o'zgartirib bo'lmaydi"],
    ["o'chirish", 'DELETE', {}, "O'zingizni o'chirib bo'lmaydi"],
  ] as const)('%s', async (_name, method, body, error) => {
    const response = await send(method, '/api/users/1', body);
    expect([response.status, await response.json()]).toEqual([400, { error }]);
    expect(mocks.userUpdate).not.toHaveBeenCalled();
    expect(mocks.userDelete).not.toHaveBeenCalled();
  });

  it("o'z ismini esa o'zgartiradi (forma rolni ham yuboradi)", async () => {
    expect((await send('PUT', '/api/users/1', { name: 'Yangi ism', role: 'ADMIN' })).status).toBe(200);
  });
});

describe("xodimni o'chirish", () => {
  it("ish tarixi bor xodim o'chmaydi va indamay arxivlanmaydi: sababi aytiladi", async () => {
    mocks.count.mockResolvedValueOnce(3);
    const response = await send('DELETE', '/api/users/10', {});
    expect(response.status).toBe(409);
    expect(((await response.json()) as { error: string }).error).toContain('ish tarixi bor');
    expect(mocks.userDelete).not.toHaveBeenCalled();
    expect(mocks.userUpdate).not.toHaveBeenCalled();
  });

  it("boshqa bog'lanishi bor xodim ham xuddi shunday", async () => {
    mocks.userDelete.mockRejectedValue(Object.assign(new Error('fk'), { code: 'P2003' }));
    expect((await send('DELETE', '/api/users/10', {})).status).toBe(409);
    expect(mocks.userUpdate).not.toHaveBeenCalled();
  });

  it("tarixi yo'q xodim o'chadi", async () => {
    expect((await send('DELETE', '/api/users/10', {})).status).toBe(204);
    expect(mocks.userDelete).toHaveBeenCalledWith({ where: { id: 10 } });
  });
});
