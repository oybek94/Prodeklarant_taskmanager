import type { AddressInfo } from 'net';
import type { Server } from 'http';
import fs from 'fs';
import os from 'os';
import path from 'path';
import express from 'express';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ auditCreate: vi.fn(), sendAlert: vi.fn() }));
vi.mock('../prisma', () => ({ prisma: { auditLog: { create: mocks.auditCreate } } }));
vi.mock('../services/backup.service', () => ({ BackupService: { sendAlert: mocks.sendAlert } }));

import type { AuthRequest } from '../middleware/auth';
import { blockPrivateUploads, serveSecureUpload } from '../middleware/secure-uploads';
import { allowDownload, countInvoiceDocument, DOWNLOAD_LIMITS, resetDownloadUsage } from '../services/download-guard';
import { listPagination } from '../utils/list-pagination';

const { alertPerHour, perHour, perDay } = DOWNLOAD_LIMITS;
const ROOT = path.resolve('/uploads-test');
const files = (from: number, count: number, dir = 'documents') => Array.from({ length: count }, (_, i) => path.join(ROOT, dir, `${from + i}.pdf`));
const attempt = (paths: string[], userId = 1) => {
  const status = vi.fn().mockReturnValue({ json: vi.fn() });
  const req = { user: { id: userId, name: 'Ali', role: 'DEKLARANT' }, ip: '10.0.0.1', get: () => undefined } as unknown as AuthRequest;
  return allowDownload(req, { status } as never, ROOT, paths);
};
const actions = () => mocks.auditCreate.mock.calls.map(([arg]) => arg.data.action);

beforeEach(() => {
  resetDownloadUsage();
  mocks.auditCreate.mockReset().mockResolvedValue({});
  mocks.sendAlert.mockReset().mockResolvedValue(undefined);
  vi.useRealTimers();
});

describe('hujjat yuklab olish chegarasi', () => {
  it("bir hujjatni qayta ochish sanalmaydi va qayta yozilmaydi; darslik rasmi umuman sanalmaydi", () => {
    for (let i = 0; i < perHour * 2; i++) expect(attempt(files(1, 1))).toBe(true);
    expect(attempt(files(1, perHour + 1, 'images'))).toBe(true);
    expect(actions()).toEqual(['DOWNLOAD']);
    expect(mocks.auditCreate.mock.calls[0][0].data.payload.detail).toEqual({ files: ['1.pdf'], count: 1 });
  });

  it("ko'p bo'lsa adminga bir marta xabar, chegarada to'xtaydi, boshqa xodimga ta'sir qilmaydi", () => {
    for (let i = 0; i < perHour; i++) expect(attempt(files(i, 1))).toBe(true);
    expect(mocks.sendAlert).toHaveBeenCalledTimes(1);
    expect(attempt(files(perHour, 1))).toBe(false);
    expect(attempt(files(perHour + 1, 1))).toBe(false);
    expect(attempt(files(0, 1))).toBe(true);
    expect(mocks.sendAlert).toHaveBeenCalledTimes(2);
    expect(actions().filter((a) => a === 'DOWNLOAD_BLOCKED')).toHaveLength(1);
    expect(attempt(files(perHour, 1), 2)).toBe(true);
  });

  it('ZIP ichidagi har bir fayl sanaladi', () => {
    expect(attempt(files(0, perHour + 1))).toBe(false);
    expect(attempt(files(0, alertPerHour + 1))).toBe(true);
  });

  it('invoysdan yasalgan hujjatlar ham shu hisobda', () => {
    const call = (id: string, kind: string) => {
      const next = vi.fn();
      const req = { user: { id: 1, name: 'Ali', role: 'DEKLARANT' }, params: { id }, get: () => undefined } as unknown as AuthRequest;
      countInvoiceDocument(kind)(req, { status: () => ({ json: vi.fn() }) } as never, next);
      return next.mock.calls.length === 1;
    };
    expect(attempt(files(0, perHour - 1))).toBe(true);
    expect(call('5', 'cmr')).toBe(true);
    expect(call('005', 'cmr')).toBe(true);
    expect(call('5', 'tir')).toBe(false);
    expect(mocks.auditCreate.mock.calls[1][0].data.payload.detail.files).toEqual(['invoys-5-cmr']);
  });

  it("invoices.ts dagi har bir hujjat yo'li sanaladi", () => {
    const code = fs.readFileSync(path.join(__dirname, '../routes/invoices.ts'), 'utf8');
    const routes = [...code.matchAll(/router\.get\('\/:id\/([a-z0-9-]+)'.*/g)];
    expect(routes.length).toBeGreaterThan(5);
    expect(routes.filter(([line, kind]) => !line.includes(`countInvoiceDocument('${kind}')`)).map(([, kind]) => kind)).toEqual([]);
  });

  it("bir soatdan keyin ochiladi, lekin sutkalik chegara saqlanadi", () => {
    vi.useFakeTimers();
    let taken = 0;
    while (taken + perHour <= perDay) {
      expect(attempt(files(taken, perHour))).toBe(true);
      taken += perHour;
      vi.advanceTimersByTime(61 * 60 * 1000);
    }
    expect(attempt(files(taken, perDay - taken + 1))).toBe(false);
    vi.advanceTimersByTime(24 * 60 * 60 * 1000);
    expect(attempt(files(taken, 1))).toBe(true);
  });
});

describe('fayl yo\'llari orqali', () => {
  let server: Server;
  let base: string;
  let root: string;
  beforeAll(async () => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-dl-'));
    fs.mkdirSync(path.join(root, 'documents'));
    for (let i = 0; i <= perHour; i++) fs.writeFileSync(path.join(root, 'documents', `${i}.txt`), 'x');
    const app = express();
    app.use((req, _res, next) => { (req as AuthRequest).user = { id: 5, name: 'V', role: 'DEKLARANT' } as unknown as AuthRequest['user']; next(); });
    app.use('/uploads', blockPrivateUploads(root), express.static(root));
    app.get('/api/secure-uploads/*path', serveSecureUpload(root));
    await new Promise<void>((resolve) => { server = app.listen(0, '127.0.0.1', resolve); });
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterAll(() => { server.close(); fs.rmSync(root, { recursive: true, force: true }); });

  it("ikkala yo'l bitta hisobda: chegaradan keyin 429", async () => {
    const statuses = new Set<number>();
    for (let i = 0; i < perHour; i++) statuses.add((await fetch(`${base}${i % 2 ? '/uploads' : '/api/secure-uploads'}/documents/${i}.txt`)).status);
    expect([...statuses]).toEqual([200]);
    expect((await fetch(`${base}/uploads/documents/${perHour}.txt`)).status).toBe(429);
    expect((await fetch(`${base}/api/secure-uploads/documents/${perHour}.txt`)).status).toBe(429);
  }, 30_000); // 200 ta haqiqiy so'rov: kompyuter band bo'lsa 5 soniyaga sig'maydi
});

describe('listPagination', () => {
  it("chegara va noto'g'ri qiymatlar", () => {
    expect(listPagination({ page: '3', limit: '20' }, 15)).toEqual({ page: 3, limit: 20, skip: 40 });
    expect(listPagination({ limit: '100000' }, 15).limit).toBe(100);
    for (const bad of ['-5', '0', 'abc', '', ['1', '2'], undefined]) expect(listPagination({ page: bad, limit: bad }, 15)).toEqual({ page: 1, limit: 15, skip: 0 });
  });
});
