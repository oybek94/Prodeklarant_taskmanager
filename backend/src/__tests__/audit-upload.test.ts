import type { AddressInfo } from 'net';
import type { Server } from 'http';
import { readFileSync, readdirSync, statSync } from 'fs';
import path from 'path';
import express from 'express';
import multer from 'multer';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ auditCreate: vi.fn() }));
vi.mock('../prisma', () => ({ prisma: { auditLog: { create: mocks.auditCreate } } }));

import { auditApi } from '../middleware/audit';
import { AuthRequest } from '../middleware/auth';
import { FORM_FIELD_LIMITS } from '../middleware/body-limits';

const sources = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (name === '__tests__') return [];
    return statSync(full).isDirectory() ? sources(full) : full.endsWith('.ts') ? [full] : [];
  });

describe('fayl yuklash jurnali', () => {
  let server: Server;
  let url: string;
  beforeAll(async () => {
    const app = express();
    app.use((req, _res, next) => { (req as AuthRequest).user = { id: 1, role: 'ADMIN', branchId: null, name: 'A' } as unknown as AuthRequest['user']; next(); });
    app.use('/api', auditApi);
    app.post('/api/documents/task/5', multer({ storage: multer.memoryStorage(), limits: FORM_FIELD_LIMITS }).array('files'), (_req, res) => { res.json({ ok: true }); });
    app.use((_err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => { res.status(400).json({}); });
    await new Promise<void>((resolve) => { server = app.listen(0, '127.0.0.1', resolve); });
    url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/documents/task/5`;
  });
  afterAll(() => new Promise<void>((resolve) => { server.close(() => resolve()); }));
  beforeEach(() => { mocks.auditCreate.mockReset().mockResolvedValue({}); });

  const upload = (fieldCount: number) => {
    const form = new FormData();
    for (let i = 0; i < fieldCount; i++) form.append(`f${i}`, 'x');
    form.append('files', new Blob(['12345']), 'Сертификат.pdf');
    return fetch(url, { method: 'POST', body: form });
  };

  it('haqiqiy fayl nomi (kirillcha) va hajmi yoziladi', async () => {
    expect((await upload(3)).status).toBe(200);
    await vi.waitFor(() => expect(mocks.auditCreate).toHaveBeenCalledTimes(1));
    expect(mocks.auditCreate.mock.calls[0][0].data).toMatchObject({ entity: 'DOCUMENT', entityId: 5, payload: { files: [{ name: 'Сертификат.pdf', size: 5 }] } });
  });

  it('nomidagi NUL belgi yozuvni yo\'qotmaydi', async () => {
    const body = ['--b', "Content-Disposition: form-data; name=\"files\"; filename*=utf-8''a%00.pdf", 'Content-Type: application/pdf', '', 'x', '--b--', ''].join('\r\n');
    expect((await fetch(url, { method: 'POST', headers: { 'content-type': 'multipart/form-data; boundary=b' }, body })).status).toBe(200);
    await vi.waitFor(() => expect(mocks.auditCreate).toHaveBeenCalledTimes(1));
    const saved = JSON.stringify(mocks.auditCreate.mock.calls[0][0].data.payload);
    expect(saved).toContain('.pdf');
    expect(saved).not.toContain('\\u0000');
  });

  it("maydonlar bilan to'ldirilgan forma rad etiladi", async () => {
    expect((await upload(21)).status).toBe(400);
  });

  it('har bir multer({...}) da forma maydonlari chegarasi bor', () => {
    const missing = sources(path.join(__dirname, '..')).filter((file) => {
      const code = readFileSync(file, 'utf8');
      return (code.match(/\bmulter\(\{/g)?.length ?? 0) !== (code.match(/\.\.\.FORM_FIELD_LIMITS/g)?.length ?? 0);
    });
    expect(missing).toEqual([]);
  });
});
