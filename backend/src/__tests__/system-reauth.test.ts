import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from 'vitest';
import express from 'express';
import { randomBytes } from 'crypto';
import path from 'path';
import type { AddressInfo } from 'net';
import type { Server } from 'http';

const mocks = vi.hoisted(() => ({ userFindUnique: vi.fn(), create: vi.fn(), restore: vi.fn(), alert: vi.fn() }));
vi.mock('../prisma', () => ({ prisma: { user: { findUnique: mocks.userFindUnique } } }));
vi.mock('../services/backup.service', () => ({
  RestoreValidationError: class extends Error {},
  BackupService: { createBackupArchive: mocks.create, restoreAllData: mocks.restore, sendAlert: mocks.alert },
}));

import systemRouter from '../routes/system';
import type { AuthRequest } from '../middleware/auth';
import { hashPassword } from '../utils/hash';

const right = randomBytes(9).toString('base64url');
const wrong = randomBytes(9).toString('base64url');
let userId = 1;
let server: Server;
let base: string;

beforeAll(async () => {
  const passwordHash = await hashPassword(right);
  mocks.userFindUnique.mockResolvedValue({ passwordHash });
  const app = express();
  app.use(express.json());
  app.use((req: AuthRequest, _res, next) => { req.user = { id: userId, role: 'ADMIN', branchId: null, name: 'Admin' }; next(); });
  app.use('/system', systemRouter);
  server = app.listen(0);
  await new Promise<void>((resolve) => server.once('listening', () => resolve()));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/system`;
});
afterAll(() => { server.close(); });
beforeEach(() => {
  userId += 1; // urinishlar hisobi testlar orasida aralashmasin
  mocks.create.mockReset().mockResolvedValue(path.resolve(__dirname, '../../package.json'));
  mocks.restore.mockReset().mockResolvedValue({ User: 1 });
  mocks.alert.mockReset().mockResolvedValue(undefined);
});

const backup = (password?: string) =>
  fetch(`${base}/backup`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password }) });
const restore = (password?: string) => {
  const form = new FormData();
  form.append('file', new Blob(['{"User":[]}']), 'zaxira.json');
  if (password) form.append('password', password);
  return fetch(`${base}/restore`, { method: 'POST', body: form });
};

describe('zaxira olish va tiklash parolni qayta so\'raydi', () => {
  it.each([['olish', backup, mocks.create], ['tiklash', restore, mocks.restore]] as const)(
    '%s: parolsiz 400, noto\'g\'ri parol 403, to\'g\'ri parol 200 va adminlarga xabar',
    async (_name, call, action) => {
      expect((await call()).status).toBe(400);
      expect((await call(wrong)).status).toBe(403);
      expect(action).not.toHaveBeenCalled();
      expect(mocks.alert).not.toHaveBeenCalled();
      expect((await call(right)).status).toBe(200);
      expect(action).toHaveBeenCalledTimes(1);
      expect(mocks.alert).toHaveBeenCalledTimes(1);
    },
  );

  it('eski GET /backup endi ishlamaydi', async () => {
    expect((await fetch(`${base}/backup`)).status).toBe(404);
  });

  it("5 ta xatodan keyin to'g'ri parol ham vaqtincha qabul qilinmaydi", async () => {
    for (let i = 0; i < 5; i++) expect((await backup(wrong)).status).toBe(403);
    expect((await backup(right)).status).toBe(429);
  });
});
