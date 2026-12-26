import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import express from 'express';
import fs from 'fs';
import path from 'path';
import type { AddressInfo } from 'net';
import type { Server } from 'http';

const m = vi.hoisted(() => {
  const key = () => Array.from({ length: 48 }, () => Math.floor(Math.random() * 36).toString(36)).join('');
  process.env.JWT_SECRET = key();
  process.env.JWT_REFRESH_SECRET = key();
  return { archive: vi.fn(), docs: vi.fn(), task: vi.fn(), allow: vi.fn() };
});
vi.mock('../prisma', () => ({ prisma: { archiveDocument: { findMany: m.archive }, taskDocument: { findMany: m.docs }, task: { findUnique: m.task } } }));
vi.mock('../services/download-guard', () => ({ allowDownload: m.allow }));
vi.mock('../services/socketEmitter', () => ({ socketEmitter: {} }));
vi.mock('../middleware/auth', () => ({ requireAuth: () => (_req: unknown, _res: unknown, next: () => void) => next() }));

import documentsRouter from '../routes/documents';

const dir = path.resolve(__dirname, '../../uploads/documents');
const file = `zip-test-${process.pid}-${Date.now()}`;
const doc = (name: string) => ({ name: `${name}.pdf`, fileUrl: `/uploads/documents/${file}-${name}.pdf` });
const NAMES = ['joriy', 'keyin_yuklangan', 'ochirilgan'];
let server: Server;
let url: string;

beforeAll(async () => {
  fs.mkdirSync(dir, { recursive: true });
  for (const name of NAMES) fs.writeFileSync(path.join(dir, `${file}-${name}.pdf`), 'data');
  server = express().use('/documents', documentsRouter).listen(0);
  await new Promise<void>((resolve) => server.once('listening', () => resolve()));
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/documents/task/5/download-all`;
  m.task.mockResolvedValue({ title: '12 АВТО', client: null, branch: null });
  m.allow.mockReturnValue(true);
  m.archive.mockResolvedValue([doc('joriy'), doc('ochirilgan')]);
});
afterAll(() => {
  server.close();
  for (const name of NAMES) fs.rmSync(path.join(dir, `${file}-${name}.pdf`), { force: true });
});

it("ZIP faqat vazifada ko'rinadigan hujjatlardan: arxivdagi o'chirilgan nusxa tushmaydi, keyin yuklangani tushadi", async () => {
  m.docs.mockResolvedValue([doc('joriy'), doc('keyin_yuklangan')]);
  const res = await fetch(url);
  expect(res.status).toBe(200);
  const zip = Buffer.from(await res.arrayBuffer()).toString('latin1');
  expect(zip).toContain('joriy.pdf');
  expect(zip).toContain('keyin_yuklangan.pdf');
  expect(zip).not.toContain('ochirilgan');
});

it("vazifada hujjat qolmagan bo'lsa arxivdan berilmaydi", async () => {
  m.docs.mockResolvedValue([]);
  expect((await fetch(url)).status).toBe(404);
});
