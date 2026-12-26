import type { AddressInfo } from 'net';
import type { Server } from 'http';
import express from 'express';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({
  sendMail: vi.fn(), sendAlert: vi.fn(), auditCreate: vi.fn(), auditFind: vi.fn(), contracts: vi.fn(),
}));
vi.mock('../prisma', () => ({
  prisma: {
    task: { findUnique: vi.fn().mockResolvedValue({ id: 1, clientId: 7, title: 'AVTO 1', client: { name: 'Test MChJ', email: 'Card@Client.uz' } }) },
    taskDocument: { findMany: vi.fn().mockResolvedValue([]) },
    client: { findUnique: vi.fn().mockResolvedValue({ name: 'Test MChJ', email: 'Card@Client.uz' }) },
    contract: { findMany: m.contracts },
    auditLog: { create: m.auditCreate, findMany: m.auditFind },
  },
}));
vi.mock('../middleware/auth', () => ({
  STAFF_ROLES: ['DEKLARANT'],
  requireAuth: () => (_req: unknown, _res: unknown, next: () => void) => next(),
}));
vi.mock('../services/backup.service', () => ({ BackupService: { sendAlert: m.sendAlert } }));
vi.mock('../services/validation.service', () => ({ ValidationService: class { canUserAccessTask = async () => true; } }));
vi.mock('../services/mail.service', () => ({ sendMail: m.sendMail, requireSmtpConfig: () => undefined }));

import router from '../routes/send-task-email';
import { auditApi } from '../middleware/audit';
import { EMAIL_LIMITS, findNewAddresses, resetEmailUsage, watchSavedAddresses } from '../services/email-guard';
import type { AuthRequest } from '../middleware/auth';

let server: Server;
let url: string;
beforeAll(async () => {
  const app = express().use(express.json());
  app.use((req, _res, next) => { (req as AuthRequest).user = { id: 1, name: 'Ali', role: 'DEKLARANT', branchId: 1 } as AuthRequest['user']; next(); });
  app.use('/api', auditApi);
  app.use('/api/send-task-email', router);
  await new Promise<void>((resolve) => { server = app.listen(0, '127.0.0.1', resolve); });
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/send-task-email`;
});
afterAll(() => { server.close(); });
beforeEach(() => {
  resetEmailUsage();
  Object.values(m).forEach((mock) => mock.mockReset());
  m.sendMail.mockResolvedValue(undefined);
  m.auditCreate.mockResolvedValue({});
  m.auditFind.mockResolvedValue([]);
  m.contracts.mockResolvedValue([{ emails: 'buyer@shop.ru; second@shop.ru' }, { emails: null }]);
});

const send = (body: Record<string, unknown> = {}, signal?: AbortSignal) =>
  fetch(url, {
    method: 'POST', signal, headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ task_id: 1, subject: 'S', recipients: ['buyer@shop.ru'], ...body }),
  });
const journal = () => m.auditCreate.mock.calls.map(([{ data }]) => data);

describe('xat yuborish nazorati', () => {
  it("tanish manzilga xabarsiz ketadi: karta, shartnoma va o'z arxivimiz", async () => {
    expect((await send({ recipients: ['BUYER@shop.ru', 'second@shop.ru'], cc: ['arxiv.prodeklarant@mail.ru'] })).status).toBe(200);
    expect(m.sendAlert).not.toHaveBeenCalled();
    await vi.waitFor(() => expect(journal()).toHaveLength(1));
    expect(journal()[0]).toMatchObject({ action: 'EMAIL_SENT', payload: { detail: { clientId: 7 } } });
    expect(journal()[0].payload.detail).not.toHaveProperty('newAddresses');
  });

  it('yangi manzil (yashirin nusxada ham) adminga xabar qilinadi va jurnalda belgilanadi', async () => {
    expect((await send({ bcc: ['thief@evil.com'] })).status).toBe(200);
    expect(m.sendAlert).toHaveBeenCalledTimes(1);
    expect(m.sendAlert.mock.calls[0][0]).toContain('thief@evil.com');
    expect(m.sendAlert.mock.calls[0][0]).not.toContain('buyer@shop.ru');
    await vi.waitFor(() => expect(journal()[0].payload.detail.newAddresses).toEqual(['thief@evil.com']));
  });

  it("shu mijozga avval xat ketgan manzil yangi emas; so'rov faqat shu mijoz bo'yicha", async () => {
    m.auditFind.mockResolvedValue([{ payload: { detail: { to: ['old@x.uz'], cc: ['cc@x.uz'] } } }, { payload: null }]);
    expect(await findNewAddresses(7, ['old@x.uz', 'cc@x.uz', 'new@x.uz'])).toEqual(['new@x.uz']);
    expect(m.auditFind.mock.calls[0][0].where).toEqual({ action: 'EMAIL_SENT', payload: { path: ['detail', 'clientId'], equals: 7 } });
  });

  it('kunlik chegaradan oshgani ketmaydi (parallel ham), adminga bir marta xabar boradi', async () => {
    const statuses = (await Promise.all(Array.from({ length: EMAIL_LIMITS.perDay + 3 }, () => send()))).map((res) => res.status);
    expect(statuses.filter((status) => status === 429)).toHaveLength(3);
    expect(m.sendMail).toHaveBeenCalledTimes(EMAIL_LIMITS.perDay);
    expect(m.sendAlert).toHaveBeenCalledTimes(1);
    expect(journal().filter((row) => row.action === 'EMAIL_BLOCKED')).toHaveLength(1);
  });

  it("ketmagan xat hisobga olinmaydi va xabar bermaydi", async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    m.sendMail.mockRejectedValue(new Error('smtp down'));
    for (let i = 0; i < EMAIL_LIMITS.perDay; i++) expect((await send({ bcc: ['new@x.uz'] })).status).toBe(500);
    expect(m.sendAlert).not.toHaveBeenCalled();
    m.sendMail.mockResolvedValue(undefined);
    expect((await send()).status).toBe(200);
  });

  it("bitta xatda manzillar soni cheklangan", async () => {
    const recipients = Array.from({ length: EMAIL_LIMITS.addressesPerEmail }, (_, i) => `a${i}@x.uz`);
    expect((await send({ recipients })).status).toBe(400);
    expect(m.sendMail).not.toHaveBeenCalled();
  });

  it('javobni kutmay uzilsa ham jurnalda iz qoladi va xabar ketadi', async () => {
    let finish = (): void => undefined;
    m.sendMail.mockImplementation(() => new Promise<void>((resolve) => { finish = resolve; }));
    const abort = new AbortController();
    const request = send({ recipients: ['thief@evil.com'] }, abort.signal).catch(() => undefined);
    await vi.waitFor(() => expect(m.sendMail).toHaveBeenCalled());
    abort.abort();
    await request;
    await vi.waitFor(() => expect(journal()[0]).toMatchObject({ action: 'EMAIL_SENT', payload: { aborted: true, detail: { clientId: 7, newAddresses: ['thief@evil.com'] } } }));
    finish();
    await vi.waitFor(() => expect(m.sendAlert).toHaveBeenCalledTimes(1));
  });

  it("ko'p yoki uzun manzil haqiqiysini xabardan siqib chiqarmaydi", async () => {
    const req = { user: { id: 1, name: 'Ali' }, ip: '1.2.3.4' } as unknown as AuthRequest;
    const long = Array.from({ length: 40 }, (_, i) => `${'x'.repeat(230)}${i}@pad.uz`);
    (await watchSavedAddresses(req, { newClientName: 'Yangi' }, ['thief@evil.com', ...long].join(',')))();
    const text = m.sendAlert.mock.calls[0][0] as string;
    for (const part of ['thief@evil.com', '41 ta', 'va yana 16 ta', '1.2.3.4', 'Kutilmagan']) expect(text).toContain(part);
  });

  it("shartnomaga yozilgan yangi manzil saqlangandan keyin xabar qilinadi, tanishi emas", async () => {
    const req = { user: { id: 1, name: 'Ali' } } as unknown as AuthRequest;
    (await watchSavedAddresses(req, 7, 'buyer@shop.ru'))();
    expect(m.sendAlert).not.toHaveBeenCalled();
    const announce = await watchSavedAddresses(req, 7, 'buyer@shop.ru, thief@evil.com');
    expect(m.sendAlert).not.toHaveBeenCalled();
    announce();
    expect(m.sendAlert.mock.calls[0][0]).toContain('thief@evil.com');
  });
});
