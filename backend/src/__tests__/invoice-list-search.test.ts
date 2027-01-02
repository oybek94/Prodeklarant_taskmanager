import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import express from 'express';
import type { AddressInfo } from 'net';
import type { Server } from 'http';

const mocks = vi.hoisted(() => ({ findMany: vi.fn(), count: vi.fn(), queryRaw: vi.fn(), contractFindFirst: vi.fn() }));
vi.mock('../prisma', () => ({
  prisma: {
    invoice: { findMany: mocks.findMany, count: mocks.count },
    contract: { findFirst: mocks.contractFindFirst },
    $queryRaw: mocks.queryRaw,
  },
}));
vi.mock('../server', () => ({ io: { emit: vi.fn(), to: vi.fn() } }));
vi.mock('../middleware/auth', async (original) => ({
  ...(await original<typeof import('../middleware/auth')>()),
  requireAuth: () => (_req: unknown, _res: unknown, next: () => void) => next(),
}));
vi.mock('../services/audit.service', async (original) => ({
  ...(await original<typeof import('../services/audit.service')>()),
  recordExport: vi.fn(),
}));

import invoicesRouter from '../routes/invoices';

let server: Server;
let baseUrl: string;
beforeAll(async () => {
  const app = express();
  app.use((req, _res, next) => { (req as unknown as { user: unknown }).user = { id: 1, role: 'ADMIN', branchId: null, name: 'X' }; next(); });
  app.use('/invoices', invoicesRouter);
  server = app.listen(0);
  await new Promise<void>((resolve) => server.once('listening', () => resolve()));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => { server.close(); });
beforeEach(() => {
  Object.values(mocks).forEach((mock) => mock.mockReset());
  mocks.findMany.mockResolvedValue([]);
  mocks.count.mockResolvedValue(0);
  mocks.queryRaw.mockResolvedValue([]);
});

const searchWhere = async (q: string) => {
  const response = await fetch(`${baseUrl}/invoices?page=1&limit=20&search=${encodeURIComponent(q)}`);
  expect(response.status).toBe(200);
  return mocks.findMany.mock.calls[0][0].where as { OR: Record<string, unknown>[] };
};

describe("invoyslar ro'yxatida qidiruv", () => {
  it("qo'shimcha ma'lumotdan faqat avtomobil va pritsep raqami qidiriladi, butun matn emas", async () => {
    const { OR } = await searchWhere('12');
    expect(mocks.queryRaw).not.toHaveBeenCalled();
    const paths = OR.flatMap((c) => ('additionalInfo' in c ? [(c.additionalInfo as { path: string[] }).path.join('.')] : []));
    expect([...new Set(paths)].sort()).toEqual(['trailerNumber', 'vehicleNumber']);
  });

  it('avto raqami kichik harfda yozilsa ham topiladi', async () => {
    const { OR } = await searchWhere('01a100bc');
    expect(OR).toContainEqual({ additionalInfo: { path: ['vehicleNumber'], string_contains: '01A100BC' } });
  });

  it("invoys va shartnoma raqami, mijoz va vazifa nomi ham qidiriladi", async () => {
    const { OR } = await searchWhere('alfa');
    const contains = { contains: 'alfa', mode: 'insensitive' };
    expect(OR).toEqual(expect.arrayContaining([
      { invoiceNumber: contains },
      { contractNumber: contains },
      { contract: { contractNumber: contains } },
      { client: { name: contains } },
      { task: { title: contains } },
    ]));
  });
});

describe('holat tablari', () => {
  const list = async (query: string) => {
    const response = await fetch(`${baseUrl}/invoices?page=1&limit=20${query}`);
    return { where: mocks.findMany.mock.calls[0][0].where, include: mocks.findMany.mock.calls[0][0].include, body: await response.json() as { stats: Record<string, number> } };
  };

  it('«Boshlanmagan» tabi faqat boshlanmaganlarni beradi', async () => {
    expect((await list('&status=new')).where).toEqual({ AND: [{ task: { status: 'BOSHLANMAGAN' } }] });
  });

  it("«Xatolik» yakunlanganlarni sanamaydi: u yerda e'tibor kerak emas", async () => {
    expect((await list('&status=err')).where).toEqual({ AND: [{ task: { errors: { some: {} }, status: { not: 'YAKUNLANDI' } } }] });
  });

  it("sonlar: boshlanmaganlar alohida, 7 kunda — shu kunlarda tugaganlar (yaratilganlar emas)", async () => {
    mocks.count.mockImplementation(async ({ where }: { where: object }) => {
      const text = JSON.stringify(where);
      if (text.includes('"status":"BOSHLANMAGAN"')) return 11;
      if (text.includes('completedAt')) return text.includes('createdAt') ? 0 : 7;
      return 1;
    });
    const { body } = await list('');
    expect(body.stats).toMatchObject({ new: 11, weekDone: 7 });
  });

  it('xato qaysi bosqichda ekani ham keladi, summasi esa kelmaydi', async () => {
    expect((await list('')).include.task.select.errors).toEqual({ select: { stageName: true } });
  });
});

describe('hisobotdagi valyuta', () => {
  const reportCurrency = async (contract: object | null) => {
    mocks.findMany.mockResolvedValue([{ invoiceNumber: '7', contractNumber: 'SH-1', clientId: 5, date: new Date(), totalAmount: '500000', currency: 'USD', additionalInfo: null, client: { name: 'Alfa' }, task: { title: 'T' }, contract, items: [] }]);
    const body = await (await fetch(`${baseUrl}/invoices/report`)).json() as { rows: { currency: string }[] };
    return body.rows[0].currency;
  };

  it("ro'yxatdagidek shartnoma valyutasi: rubl shartnoma dollar bo'lib chiqmaydi", async () => {
    expect(await reportCurrency({ sellerName: 'A', buyerName: 'B', contractNumber: 'SH-1', contractCurrency: 'RUB' })).toBe('RUB');
    expect(mocks.findMany.mock.calls[0][0].select.contract.select.contractCurrency).toBe(true);
  });

  it("shartnomada valyuta yo'q bo'lsa invoysniki", async () => {
    expect(await reportCurrency({ sellerName: 'A', buyerName: 'B', contractNumber: 'SH-1', contractCurrency: null })).toBe('USD');
  });
});
