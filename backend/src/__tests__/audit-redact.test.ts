import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from 'vitest';
import express from 'express';
import { randomBytes } from 'crypto';
import type { AddressInfo } from 'net';
import type { Server } from 'http';

const mocks = vi.hoisted(() => ({ auditCreate: vi.fn() }));

vi.mock('../prisma', () => ({
  prisma: { auditLog: { create: mocks.auditCreate } },
}));

import { auditApi, compactPayload, redactSensitive, setAuditDetail } from '../middleware/audit';
import type { AuthRequest } from '../middleware/auth';

describe('redactSensitive', () => {
  it('parol va token maydonlarini yashiradi', () => {
    expect(
      redactSensitive({ name: 'Ali', password: 'p1', passwordHash: 'h1', refreshToken: 'r', accessToken: 'a' })
    ).toEqual({
      name: 'Ali',
      password: '[REDACTED]',
      passwordHash: '[REDACTED]',
      refreshToken: '[REDACTED]',
      accessToken: '[REDACTED]',
    });
  });

  it('ichma-ich obyekt va massivlar ichida ham yashiradi', () => {
    expect(redactSensitive({ users: [{ id: 1, password: 'a' }], meta: { nested: { token: 't', keep: 2 } } })).toEqual({
      users: [{ id: 1, password: '[REDACTED]' }],
      meta: { nested: { token: '[REDACTED]', keep: 2 } },
    });
  });

  it('maxfiy bo\'lmagan qiymatlarga tegmaydi va kiruvchi obyektni o\'zgartirmaydi', () => {
    const input = { amount: 5000, comment: 'oylik', password: 'x' };
    expect(redactSensitive(input)).toEqual({ amount: 5000, comment: 'oylik', password: '[REDACTED]' });
    expect(input.password).toBe('x');
    expect(redactSensitive('matn')).toBe('matn');
    expect(redactSensitive(null)).toBeNull();
  });
});

describe('auditApi middleware', () => {
  let server: Server;
  let baseUrl: string;

  beforeAll(async () => {
    const app = express();
    app.use(express.json());
    app.use((req, _res, next) => {
      (req as AuthRequest).user = { id: 1, role: String(req.headers['x-role'] ?? 'ADMIN'), branchId: null, name: 'Admin' };
      next();
    });
    app.use('/api', auditApi);
    app.post('/api/users', (_req, res) => { res.status(201).json({ id: 9 }); });
    app.delete('/api/documents/:id', (_req, res) => { setAuditDetail(res, { name: 'CMR.pdf', taskId: 5 }); res.json({ success: true }); });
    app.post('/api/system/backup', (_req, res) => { res.end('zip'); });
    app.post('/api/yangi-bolim/12/amal', (_req, res) => { res.json({ ok: true }); });
    app.post('/api/leads', (_req, res) => { res.status(403).json({ error: 'yoq' }); });
    app.get('/api/users', (_req, res) => { res.json([]); });
    app.post('/api/notifications/read', (_req, res) => { res.json({}); });
    server = app.listen(0);
    await new Promise<void>((resolve) => server.once('listening', () => resolve()));
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  afterAll(() => {
    server.close();
  });

  beforeEach(() => {
    mocks.auditCreate.mockReset();
    mocks.auditCreate.mockResolvedValue({});
  });

  it('so\'rov tanasidagi parolni bazaga ochiq yozmaydi', async () => {
    const plainPassword = randomBytes(9).toString('base64url');
    const res = await fetch(`${baseUrl}/api/users`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Yangi xodim', password: plainPassword }),
    });
    expect(res.status).toBe(201);

    await vi.waitFor(() => expect(mocks.auditCreate).toHaveBeenCalledTimes(1));
    const payload = JSON.stringify(mocks.auditCreate.mock.calls[0][0].data.payload);
    expect(payload).not.toContain(plainPassword);
    expect(payload).toContain('[REDACTED]');
    expect(payload).toContain('Yangi xodim');
  });

  const send = async (method: string, path: string, headers: Record<string, string> = {}) => {
    await (await fetch(`${baseUrl}${path}`, { method, headers })).text();
    await new Promise((resolve) => setTimeout(resolve, 50));
    return mocks.auditCreate.mock.calls.map(([arg]) => arg.data);
  };

  it("hujjat o'chirish: nomi va IP bilan", async () => {
    const [row] = await send('DELETE', '/api/documents/33');
    expect(row).toMatchObject({ userId: 1, action: 'DELETE', entity: 'DOCUMENT', entityId: 33, payload: { detail: { name: 'CMR.pdf', taskId: 5 } } });
    expect(row.payload.ip).toBeTruthy();
  });

  it('JSON qaytarmaydigan amal (baza nusxasi) ham yoziladi', async () => {
    expect(await send('POST', '/api/system/backup')).toMatchObject([{ action: 'BACKUP_DOWNLOAD', entity: 'SYSTEM' }]);
  });

  it("200 tadan ortiq maydonli so'rov rad etiladi", async () => {
    const body = JSON.stringify(Object.fromEntries(Array.from({ length: 201 }, (_, i) => [`k${i}`, i])));
    const res = await fetch(`${baseUrl}/api/users`, { method: 'POST', headers: { 'content-type': 'application/json' }, body });
    expect(res.status).toBe(400);
  });

  it("yangi bo'lim alohida ulanmasa ham yoziladi", async () => {
    expect(await send('POST', '/api/yangi-bolim/12/amal')).toMatchObject([{ action: 'CREATE', entity: 'YANGI_BOLIM', entityId: 12 }]);
  });

  it("o'qish, rad etilgan so'rov, bildirishnoma va mijoz portali yozilmaydi", async () => {
    await send('GET', '/api/users');
    await send('POST', '/api/leads');
    await send('POST', '/api/notifications/read');
    expect(await send('POST', '/api/users', { 'x-role': 'PORTAL' })).toEqual([]);
  });
});

describe('compactPayload', () => {
  it("ulkan maydon qolganlarini yashira olmaydi, hajm chegaralangan", () => {
    const result = compactPayload({ amount: 500, password: 'x', izoh: 'a'.repeat(50_000), ichki: { b: 'c'.repeat(5000) } }) as Record<string, unknown>;
    expect(result).toMatchObject({ amount: 500, password: '[REDACTED]' });
    expect(JSON.stringify(result).length).toBeLessThan(1000);
  });

  it("ortiqcha maydonlar soni yoziladi, uzun kalit qisqaradi", () => {
    const body = Object.fromEntries(Array.from({ length: 250 }, (_, i) => [`${i}${'k'.repeat(500)}`, i]));
    const result = compactPayload(body) as Record<string, unknown>;
    expect(result.omittedFields).toBe(50);
    expect(JSON.stringify(result).length).toBeLessThan(30_000);
    expect(Object.keys(result)).toHaveLength(202);
  });
});
