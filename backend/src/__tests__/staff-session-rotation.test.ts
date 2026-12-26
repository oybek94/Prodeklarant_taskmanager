import { describe, it, expect, vi, beforeAll, afterAll, beforeEach, afterEach } from 'vitest';
import express from 'express';
import { randomBytes } from 'crypto';
import type { AddressInfo } from 'net';
import type { Server } from 'http';

interface Row {
  id: string; userId: number; tokenHash: string; tokenVersion: number;
  rotatedAt: Date; expiresAt: Date; revokedAt: Date | null;
}

// Xotiradagi soxta jadval: rotatsiya mantig'i haqiqiy ketma-ketlikda sinaladi
const db = vi.hoisted(() => {
  const randomKey = () => Array.from({ length: 48 }, () => Math.floor(Math.random() * 36).toString(36)).join('');
  process.env.JWT_SECRET = randomKey();
  process.env.JWT_REFRESH_SECRET = randomKey();
  return { rows: new Map<string, unknown>(), user: {} as Record<string, unknown> };
});
const rows = db.rows as Map<string, Row>;

vi.mock('../prisma', () => {
  type Where = { id?: string; userId?: number; tokenHash?: string; revokedAt?: null };
  const matches = (r: Row, w: Where) =>
    (w.id === undefined || r.id === w.id) && (w.userId === undefined || r.userId === w.userId) &&
    (w.tokenHash === undefined || r.tokenHash === w.tokenHash) && (w.revokedAt === undefined || r.revokedAt === null);
  const table = db.rows as Map<string, Row>;
  return {
    prisma: {
      $transaction: (ops: Promise<unknown>[]) => Promise.all(ops),
      user: {
        findFirst: async () => ({ ...db.user }),
        findUnique: async () => ({ ...db.user }),
        update: async () => { db.user.tokenVersion = (db.user.tokenVersion as number) + 1; },
      },
      staffSession: {
        deleteMany: async () => ({ count: 0 }),
        create: async ({ data }: { data: Row }) => { table.set(data.id, { ...data, revokedAt: null }); },
        findUnique: async ({ where }: { where: { id: string } }) => {
          const row = table.get(where.id);
          return row ? { ...row, user: { ...db.user } } : null;
        },
        updateMany: async ({ where, data }: { where: Where; data: Partial<Row> }) => {
          const hit = [...table.values()].filter((r) => matches(r, where));
          hit.forEach((r) => Object.assign(r, data));
          return { count: hit.length };
        },
      },
    },
  };
});
vi.mock('../utils/staff-session', async () => vi.importActual('../utils/staff-session'));

import authRouter from '../routes/auth';
import { authenticateApi } from '../middleware/auth';
import { hashPassword } from '../utils/hash';
import { clearStaffSessionCache } from '../utils/staff-session';

const password = randomBytes(9).toString('base64url');
let server: Server;
let base: string;
let passwordHash: string;

beforeAll(async () => {
  passwordHash = await hashPassword(password);
  const app = express();
  app.use(express.json());
  app.use('/api', authenticateApi);
  app.use('/api/auth', authRouter);
  app.get('/api/any', (_req, res) => { res.json({ ok: true }); });
  server = app.listen(0);
  await new Promise<void>((resolve) => server.once('listening', () => resolve()));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
});
afterAll(() => { server.close(); });

beforeEach(() => {
  rows.clear();
  clearStaffSessionCache();
  Object.assign(db.user, { id: 4, name: 'A', role: 'ADMIN', branchId: null, active: true, tokenVersion: 0, passwordHash });
});
afterEach(() => { vi.restoreAllMocks(); });

const cookieOf = (res: Response) => res.headers.getSetCookie()[0]?.split(';')[0] ?? '';
const post = (path: string, cookie = '', headers: Record<string, string> = {}, body = '{}') =>
  fetch(`${base}/auth/${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: cookie, ...headers }, body });
const login = async () => {
  const res = await post('login', '', {}, JSON.stringify({ phone: '90 111 00 01', password }));
  const body = (await res.json()) as Record<string, unknown>;
  return { res, body, cookie: cookieOf(res), token: String(body.accessToken) };
};
const callApi = (token: string) => fetch(`${base}/any`, { headers: { Authorization: `Bearer ${token}` } });
const age = (ms: number) => rows.forEach((r) => { r.rotatedAt = new Date(r.rotatedAt.getTime() - ms); });

describe('xodim sessiyasi', () => {
  it("kirish: refresh token faqat httpOnly/Strict cookie'da, javob tanasida yo'q, bazada ochiq saqlanmaydi", async () => {
    const { res, body, cookie } = await login();
    expect(res.status).toBe(200);
    expect(body).not.toHaveProperty('refreshToken');
    const raw = res.headers.getSetCookie()[0];
    expect(raw).toMatch(/HttpOnly/);
    expect(raw).toMatch(/SameSite=Strict/);
    expect(raw).toMatch(/Path=\/api\/auth/);
    expect(JSON.stringify([...rows.values()])).not.toContain(cookie.split('.')[1]);
  });

  it('yangilanish cookie ni almashtiradi va yangi access token ishlaydi', async () => {
    const { cookie } = await login();
    const res = await post('refresh', cookie);
    expect(res.status).toBe(200);
    expect(cookieOf(res)).not.toBe(cookie);
    expect((await callApi(((await res.json()) as { accessToken: string }).accessToken)).status).toBe(200);
    expect((await post('refresh', cookieOf(res))).status).toBe(200);
  });

  it('ikki oyna bir vaqtda yangilasa ikkalasi ham bir xil yangi cookie oladi', async () => {
    const { cookie } = await login();
    const both = await Promise.all([post('refresh', cookie), post('refresh', cookie)]);
    expect(both.map((r) => r.status)).toEqual([200, 200]);
    expect(cookieOf(both[0])).toBe(cookieOf(both[1]));
  });

  it("eski (o'g'irlangan) token keyinroq ishlatilsa butun sessiya yopiladi, access token ham", async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { cookie, token } = await login();
    const fresh = cookieOf(await post('refresh', cookie));
    expect((await callApi(token)).status).toBe(200);
    age(61_000);
    expect((await post('refresh', cookie)).status).toBe(401);
    expect((await post('refresh', fresh)).status).toBe(401);
    expect((await callApi(token)).status).toBe(401);
  });

  it('2 kun ishlatilmagan sessiya tugaydi', async () => {
    const { cookie } = await login();
    rows.forEach((r) => {
      expect(r.expiresAt.getTime() - Date.now()).toBeGreaterThan(47 * 3600_000);
      expect(r.expiresAt.getTime() - Date.now()).toBeLessThanOrEqual(48 * 3600_000);
      r.expiresAt = new Date(Date.now() - 1);
    });
    expect((await post('refresh', cookie)).status).toBe(401);
  });

  it('chiqish: refresh ham, access token ham darhol yaroqsiz; boshqa qurilma ishlayveradi', async () => {
    const here = await login();
    const other = await login();
    expect((await callApi(here.token)).status).toBe(200);
    expect((await post('logout', here.cookie)).status).toBe(204);
    expect((await callApi(here.token)).status).toBe(401);
    expect((await post('refresh', here.cookie)).status).toBe(401);
    expect((await callApi(other.token)).status).toBe(200);
  });

  it("maxfiy qismi noto'g'ri token begona sessiyani yopa olmaydi", async () => {
    const { cookie, token } = await login();
    const forged = `${cookie.split('.')[0]}.${randomBytes(32).toString('base64url')}`;
    await post('logout', forged);
    expect((await callApi(token)).status).toBe(200);
  });

  it('hamma qurilmadan chiqish barcha sessiyalarni yopadi', async () => {
    const a = await login();
    const b = await login();
    expect((await post('logout-all', a.cookie, { Authorization: `Bearer ${a.token}` })).status).toBe(204);
    for (const s of [a, b]) {
      expect((await callApi(s.token)).status).toBe(401);
      expect((await post('refresh', s.cookie)).status).toBe(401);
    }
  });

  it('parol almashgan yoki bloklangan xodim yangilay olmaydi', async () => {
    const { cookie } = await login();
    db.user.tokenVersion = 1;
    expect((await post('refresh', cookie)).status).toBe(401);
    db.user.tokenVersion = 0;
    db.user.active = false;
    expect((await post('refresh', cookie)).status).toBe(401);
  });

  it("begona origin'dan yangilash va chiqish rad etiladi", async () => {
    const { cookie } = await login();
    const headers = { Origin: 'https://my.prodeklarant.uz' };
    expect((await post('refresh', cookie, headers)).status).toBe(403);
    expect((await post('logout', cookie, headers)).status).toBe(403);
    const csrf = await post('login', '', headers, JSON.stringify({ phone: '90 111 00 01', password }));
    expect(csrf.status).toBe(403);
    expect(csrf.headers.getSetCookie()).toEqual([]);
    expect((await post('refresh', cookie, { Origin: 'https://app.prodeklarant.uz' })).status).toBe(200);
  });
});
