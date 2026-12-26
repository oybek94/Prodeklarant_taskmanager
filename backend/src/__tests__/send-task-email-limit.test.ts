import type { AddressInfo } from 'net';
import type { Server } from 'http';
import express from 'express';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({ documents: vi.fn(), sendMail: vi.fn(), readFile: vi.fn() }));
vi.mock('fs/promises', () => ({ default: { readFile: m.readFile } }));
vi.mock('../prisma', () => ({
  prisma: {
    task: { findUnique: vi.fn().mockResolvedValue({ id: 1, clientId: 7, title: 'AVTO 1', client: null }) },
    taskDocument: { findMany: m.documents },
    auditLog: { create: vi.fn().mockResolvedValue({}), findMany: vi.fn().mockResolvedValue([]) },
    client: { findUnique: vi.fn().mockResolvedValue(null) },
    contract: { findMany: vi.fn().mockResolvedValue([]) },
  },
}));
vi.mock('../middleware/auth', () => ({
  STAFF_ROLES: ['DEKLARANT'],
  requireAuth: () => (req: { user?: unknown }, _res: unknown, next: () => void) => { req.user = { id: 1, name: 'Ali', role: 'DEKLARANT' }; next(); },
}));
vi.mock('../services/backup.service', () => ({ BackupService: { sendAlert: vi.fn() } }));
vi.mock('../services/validation.service', () => ({ ValidationService: class { canUserAccessTask = async () => true; } }));
vi.mock('../services/mail.service', () => ({ sendMail: m.sendMail, requireSmtpConfig: () => undefined }));

import router from '../routes/send-task-email';
import { DOWNLOAD_LIMITS, resetDownloadUsage } from '../services/download-guard';

describe('vazifa hujjatlarini xat bilan yuborish', () => {
  let server: Server;
  beforeAll(() => new Promise<void>((resolve) => {
    server = express().use(express.json()).use(router).listen(0, '127.0.0.1', resolve);
  }));
  afterAll(() => { server.close(); });
  beforeEach(() => {
    resetDownloadUsage();
    m.sendMail.mockReset().mockResolvedValue(undefined);
    m.readFile.mockReset().mockResolvedValue(Buffer.from('x'));
  });

  const send = async (from: number, count: number) => {
    m.documents.mockResolvedValue(Array.from({ length: count }, (_, i) => ({ id: i, name: `${from + i}.pdf`, fileUrl: `/uploads/documents/${from + i}.pdf` })));
    const res = await fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ task_id: 1, subject: 'S', recipients: ['a@example.com'] }),
    });
    return res.status;
  };

  it("oddiy xat ketadi, qayta yuborish sanalmaydi, chegaradan oshgani o'qilmaydi va yuborilmaydi", async () => {
    expect(await send(0, DOWNLOAD_LIMITS.perHour)).toBe(200);
    expect(await send(0, 10)).toBe(200);
    m.readFile.mockClear();
    expect(await send(1000, 1)).toBe(429);
    expect(m.readFile).not.toHaveBeenCalled();
    expect(m.sendMail).toHaveBeenCalledTimes(2);
  });
});
