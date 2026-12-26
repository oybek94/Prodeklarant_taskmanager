import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import express from 'express';
import fs from 'fs';
import path from 'path';
import type { AddressInfo } from 'net';
import type { Server } from 'http';

const m = vi.hoisted(() => {
  const key = () => Array.from({ length: 48 }, () => Math.floor(Math.random() * 36).toString(36)).join('');
  process.env.JWT_SECRET = key();
  process.env.JWT_REFRESH_SECRET = key();
  return { archive: vi.fn(), docs: vi.fn(), task: vi.fn(), user: vi.fn(), audit: vi.fn(), allow: vi.fn() };
});
vi.mock('../prisma', () => ({ prisma: {
  archiveDocument: { findMany: m.archive }, taskDocument: { findMany: m.docs }, task: { findUnique: m.task }, user: { findUnique: m.user },
} }));
vi.mock('../services/audit.service', () => ({ recordAudit: m.audit, requestOrigin: () => ({}) }));
vi.mock('../services/download-guard', () => ({ allowDownload: m.allow }));
vi.mock('../middleware/branch-access', () => ({ taskBranchParam: (_req: unknown, _res: unknown, next: () => void) => next() }));
vi.mock('../middleware/auth', () => ({ requireAuth: () => (req: { user?: unknown }, _res: unknown, next: () => void) => { req.user = { id: 7, role: 'MANAGER', name: 'Ali' }; next(); } }));

import { documentShareRouter, publicDocumentShareRouter } from '../routes/document-share';
import { createShareToken, readShareToken, SHARE_TTL_MS } from '../services/document-share.service';

const dir = path.resolve(__dirname, '../../uploads/documents');
const file = `share-test-${process.pid}-${Date.now()}`;
const doc = (id: number, ext: string, name: string) => ({ id, name, fileUrl: `/uploads/documents/${file}${ext}`, fileSize: 4 });

let server: Server;
let base: string;
beforeAll(async () => {
  fs.mkdirSync(dir, { recursive: true });
  for (const ext of ['.pdf', '.html']) fs.writeFileSync(path.join(dir, file + ext), 'data');
  const app = express();
  app.use('/api/tasks', documentShareRouter);
  app.use('/api/document-share', publicDocumentShareRouter);
  server = app.listen(0);
  await new Promise<void>((resolve) => server.once('listening', () => resolve()));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
});
afterAll(() => {
  server.close();
  for (const ext of ['.pdf', '.html']) fs.rmSync(path.join(dir, file + ext), { force: true });
});
beforeEach(() => {
  vi.clearAllMocks();
  m.archive.mockResolvedValue([doc(9, '.pdf', 'ochirilgan.pdf')]);
  m.docs.mockResolvedValue([doc(1, '.pdf', 'Инвойс.pdf'), doc(2, '.html', 'soxta.pdf'), { id: 3, name: 'yoq.pdf', fileUrl: '/uploads/documents/yoq.pdf', fileSize: 1 }, { id: 4, name: 'baza', fileUrl: '/uploads/backups/x.dump', fileSize: 1 }]);
  m.task.mockResolvedValue({ title: '12 АВТО 01A' });
  m.user.mockResolvedValue({ active: true, tokenVersion: 3 });
  m.allow.mockReturnValue(true);
});

const open = (token: string, rest = '') => fetch(`${base}/document-share/${token}${rest}`);

describe('vaqtinchalik hujjat linki', () => {
  it("token 24 soat amal qiladi; o'zgartirilgani va boshqa vazifaniki o'tmaydi", () => {
    const now = Date.UTC(2026, 11, 26);
    const { token, expiresAt } = createShareToken(55, 7, 3, now);
    expect(expiresAt - now).toBe(24 * 60 * 60 * 1000);
    expect(readShareToken(token, now + SHARE_TTL_MS - 1)).toEqual({ taskId: 55, userId: 7, tokenVersion: 3, expiresAt });
    expect(readShareToken(token, now + SHARE_TTL_MS)).toBe('expired');
    const parts = token.split('-');
    expect(readShareToken(token.replace(parts[0], (56).toString(36)), now)).toBeNull();
    expect(readShareToken(token.replace(parts[3], (expiresAt + 1e9).toString(36)), now)).toBeNull();
    expect(readShareToken('axlat', now)).toBeNull();
  });

  it("xodim yaratadi, loginsiz ochiladi: yo'q fayl va yopiq papka ro'yxatga tushmaydi, manzili ko'rinmaydi", async () => {
    const created = await (await fetch(`${base}/tasks/55/share-link`, { method: 'POST' })).json() as { path: string; count: number };
    expect(created.count).toBe(2);
    expect(m.allow).toHaveBeenCalledTimes(1);
    const res = await open(created.path.replace('/d/', ''));
    const body = await res.json() as { documents: { key: string; name: string }[] };
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(body.documents.map(({ key }) => key)).toEqual(['1', '2']);
    expect(JSON.stringify(body)).not.toContain('uploads');
    // Vazifadan o'chirilgan hujjatning arxivdagi nusxasi chiqmasin
    expect(JSON.stringify(body)).not.toContain('ochirilgan');
  });

  it("faqat link yaratilgungacha yuklangan hujjatlar so'raladi", async () => {
    const { token, expiresAt } = createShareToken(55, 7, 3);
    await open(token);
    expect(m.docs.mock.calls[0][0].where).toEqual({ taskId: 55, createdAt: { lte: new Date(expiresAt - SHARE_TTL_MS) } });
  });

  it("ko'rish inline, yuklab olish attachment; html fayl nomi .pdf bo'lsa ham brauzerda ochilmaydi", async () => {
    const { token } = createShareToken(55, 7, 3);
    const view = await open(token, '/file/1?view=1');
    expect(view.status).toBe(200);
    expect(await view.text()).toBe('data');
    expect(view.headers.get('content-disposition')).toMatch(/^inline/);
    expect(view.headers.get('cache-control')).toBe('no-store');
    expect((await open(token, '/file/1')).headers.get('content-disposition')).toMatch(/^attachment/);
    expect((await open(token, '/file/2?view=1')).headers.get('content-disposition')).toMatch(/^attachment/);
    expect((await open(token, '/file/99')).status).toBe(404);
    expect(m.audit).toHaveBeenCalledWith(expect.objectContaining({ action: 'SHARE_OPENED', entityId: 55, userId: null }));
  });

  it("Range sarlavhasi bilan ham jurnalga yoziladi, qismlab o'qish esa bitta yozuv beradi", async () => {
    const { token } = createShareToken(77, 7, 3);
    for (const range of ['bytes=1-', 'bytes=0-1', 'bytes=2-3']) {
      const res = await fetch(`${base}/document-share/${token}/file/1`, { headers: { Range: range } });
      expect(res.status).toBe(206);
      await res.arrayBuffer();
    }
    expect(m.audit).toHaveBeenCalledTimes(1);
  });

  it('ZIP', async () => {
    const res = await open(createShareToken(55, 7, 3).token, '/zip');
    expect(Buffer.from(await res.arrayBuffer()).subarray(0, 2).toString()).toBe('PK');
  });

  it("muddat tugasa, vazifa o'chsa yoki xodim o'chirilsa yoki sessiyalari bekor qilinsa hammasi yopiladi", async () => {
    const old = createShareToken(55, 7, 3, Date.now() - SHARE_TTL_MS - 1).token;
    for (const rest of ['', '/zip', '/file/1']) expect((await open(old, rest)).status).toBe(410);
    const { token } = createShareToken(55, 7, 3);
    m.user.mockResolvedValue({ active: false, tokenVersion: 3 });
    expect((await open(token, '/file/1')).status).toBe(410);
    m.user.mockResolvedValue({ active: true, tokenVersion: 3 });
    m.user.mockResolvedValue({ active: true, tokenVersion: 4 });
    expect((await open(token)).status).toBe(410);
    m.user.mockResolvedValue({ active: true, tokenVersion: 3 });
    m.task.mockResolvedValue(null);
    expect((await open(token)).status).toBe(410);
  });

  it("hujjatsiz vazifaga link berilmaydi, yuklab olish chegarasi link orqali aylanib o'tilmaydi", async () => {
    m.allow.mockImplementation((_req: unknown, res: { status: (code: number) => { json: (body: unknown) => void } }) => { res.status(429).json({}); return false; });
    expect((await fetch(`${base}/tasks/55/share-link`, { method: 'POST' })).status).toBe(429);
    m.docs.mockResolvedValue([]);
    expect((await fetch(`${base}/tasks/55/share-link`, { method: 'POST' })).status).toBe(404);
  });
});
