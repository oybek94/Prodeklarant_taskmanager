import type { AddressInfo } from 'net';
import type { Server } from 'http';
import express from 'express';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => {
  const table = () => ({ findFirst: vi.fn(), findUnique: vi.fn(), findMany: vi.fn(), count: vi.fn(), create: vi.fn(), update: vi.fn(), upsert: vi.fn(), delete: vi.fn() });
  return {
    role: 'ADMIN',
    details: [] as unknown[],
    db: {
      companySettings: table(), yearlyGoalConfig: table(), bXMConfig: table(), kpiConfig: table(), statePayment: table(), certifierFeeConfig: table(),
      regionCode: table(), tnvedProduct: table(), packagingType: table(), branch: table(), processSettings: table(), task: table(), invoice: table(),
    },
  };
});
vi.mock('../prisma', () => ({ prisma: { ...m.db, $transaction: (ops: Promise<unknown>[]) => Promise.all(ops) } }));
vi.mock('../middleware/auth', () => ({
  requireAuth: (...roles: string[]) => (_req: unknown, res: express.Response, next: () => void) => {
    if (roles.length > 0 && !roles.includes(m.role)) { res.status(403).json({ error: 'Forbidden' }); return; }
    next();
  },
  requireSelfOrAdmin: () => (_req: unknown, _res: unknown, next: () => void) => next(),
}));
vi.mock('../middleware/audit', () => ({ setAuditDetail: (_res: unknown, detail: unknown) => { m.details.push(detail); } }));
vi.mock('../services/dashboard-stats.service', () => ({ DEFAULT_YEARLY_GOAL: 2000 }));
vi.mock('../services/notificationService', () => ({ markProcessNotificationsRead: vi.fn() }));
vi.mock('../services/stage.service', () => ({}));

import branches from '../routes/branches';
import bxm from '../routes/bxm';
import certifierFees from '../routes/certifier-fee-config';
import company from '../routes/company-settings';
import kpi from '../routes/kpi';
import packaging from '../routes/packaging-types';
import process from '../routes/process';
import regions from '../routes/region-codes';
import statePayments from '../routes/state-payments';
import tnved from '../routes/tnved-products';
import goals from '../routes/yearly-goal-config';

let server: Server;
let base: string;
beforeAll(async () => {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => { (req as unknown as { user: unknown }).user = { id: 1, role: m.role }; next(); });
  for (const [path, router] of Object.entries({ branches, bxm, certifierFees, company, kpi, packaging, process, regions, statePayments, tnved, goals })) app.use(`/${path}`, router);
  server = app.listen(0);
  await new Promise<void>((resolve) => server.once('listening', () => resolve()));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));
beforeEach(() => {
  m.role = 'ADMIN';
  m.details = [];
  for (const table of Object.values(m.db)) for (const fn of Object.values(table)) fn.mockReset();
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

const call = async (method: string, path: string, body?: unknown) => {
  const response = await fetch(`${base}${path}`, { method, headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await response.text();
  // Express'ning o'z 404 javobi HTML
  return { status: response.status, body: text && !text.startsWith('<') ? JSON.parse(text) : null };
};
const at = (day: number) => new Date(Date.now() + day * 86_400_000);

describe('kompaniya', () => {
  const required = { name: ' Pro ', legalAddress: 'A', actualAddress: 'B' };

  it("bo'sh yuborilgan maydon bazada ham bo'shaydi, yuborilmagani tegilmaydi", async () => {
    m.db.companySettings.findFirst.mockResolvedValue({ id: 1 });
    m.db.companySettings.update.mockResolvedValue({ id: 1 });
    expect((await call('POST', '/company', { ...required, phone: '', email: '', inn: ' 123 ' })).status).toBe(200);
    expect(m.db.companySettings.update).toHaveBeenCalledWith({ where: { id: 1 }, data: { name: 'Pro', legalAddress: 'A', actualAddress: 'B', phone: null, email: null, inn: '123' } });
  });

  it("xato o'zbekcha matn bo'lib qaytadi", async () => {
    expect(await call('POST', '/company', { ...required, name: '  ' })).toEqual({ status: 400, body: { error: 'Kompaniya nomini yozing' } });
    expect(await call('POST', '/company', { ...required, email: 'x' })).toEqual({ status: 400, body: { error: "Email noto'g'ri yozilgan" } });
  });
});

it("yillik maqsad: keyingi yilniki ham qaytadi, joriy yil kiritilmagan bo'lsa odatiy son, bazaga yozilmaydi", async () => {
  const year = new Date().getFullYear();
  m.db.yearlyGoalConfig.findMany.mockResolvedValue([{ year: year + 1, targetTasks: 3000 }]);
  expect((await call('GET', '/goals')).body).toEqual([{ year, targetTasks: 2000 }, { year: year + 1, targetTasks: 3000 }]);
  expect(m.db.yearlyGoalConfig.create).not.toHaveBeenCalled();
  expect((await call('POST', '/goals', { year, targetTasks: 0 })).status).toBe(400);
});

describe('BXM', () => {
  it("ustidan yozib bo'lmaydi, yangi qiymat sanasi bilan qo'shiladi", async () => {
    expect((await call('PUT', '/bxm/1', { amountUzs: 1, amountUsd: 1 })).status).toBe(404);
    m.db.bXMConfig.create.mockResolvedValue({ id: 2 });
    expect((await call('POST', '/bxm', { amountUzs: 450000, amountUsd: 36, effectiveFrom: '2027-01-01T00:00:00+05:00', note: '' })).status).toBe(201);
    expect(m.db.bXMConfig.create).toHaveBeenCalledWith({ data: { amountUzs: 450000, amountUsd: 36, effectiveFrom: new Date('2026-12-31T19:00:00Z'), note: null } });
    expect((await call('POST', '/bxm', { amountUzs: 0, amountUsd: 36 })).status).toBe(400);
  });

  it("amaldagi yagona qiymat o'chmaydi, rejadagisi o'chadi", async () => {
    m.db.bXMConfig.count.mockResolvedValue(1);
    m.db.bXMConfig.findUnique.mockResolvedValue({ id: 1, amountUzs: 412000, effectiveFrom: at(-1) });
    expect((await call('DELETE', '/bxm/1')).status).toBe(400);
    expect(m.db.bXMConfig.delete).not.toHaveBeenCalled();
    m.db.bXMConfig.findUnique.mockResolvedValue({ id: 2, amountUzs: 450000, effectiveFrom: at(5) });
    expect((await call('DELETE', '/bxm/2')).status).toBe(200);
  });
});

describe('ish haqi narxlari', () => {
  it("bosqich qo'shish, o'chirish va bor narx ustidan yozish yo'q", async () => {
    expect((await call('POST', '/kpi/stages', { stageName: 'X', price: 1 })).status).toBe(404);
    expect((await call('DELETE', '/kpi/stages/Invoys')).status).toBe(404);
    expect((await call('PUT', '/kpi/configs', { configs: [] })).status).toBe(404);
  });

  it("yangi narx yozuv qo'shadi, jurnalda eskisi bilan turadi", async () => {
    m.db.kpiConfig.findFirst.mockResolvedValue({ price: 30000 });
    m.db.kpiConfig.create.mockImplementation(async ({ data }: { data: object }) => ({ id: 5, ...data }));
    expect((await call('POST', '/kpi/configs/batch', { effectiveFrom: at(1).toISOString(), prices: [{ stageName: 'Invoys', price: 40000 }] })).status).toBe(200);
    expect(m.details).toEqual([{ changes: [{ fieldLabel: 'Invoys', oldValue: '30000', newValue: '40000' }] }]);
    expect((await call('POST', '/kpi/configs/batch', { prices: [] })).body.error).toBe("Hech bir narx o'zgarmagan");
    expect((await call('POST', '/kpi/configs/batch', { effectiveFrom: 'ertaga', prices: [{ stageName: 'Invoys', price: 1 }] })).body.error).toBe('Sanani tanlang');
  });

  it("kuchga kirgan narx o'chmaydi, rejadagisi bekor bo'ladi", async () => {
    m.db.kpiConfig.findUnique.mockResolvedValue({ id: 1, stageName: 'Invoys', price: 1, effectiveFrom: at(-1) });
    expect((await call('DELETE', '/kpi/configs/1')).status).toBe(400);
    expect(m.db.kpiConfig.delete).not.toHaveBeenCalled();
    m.db.kpiConfig.findUnique.mockResolvedValue({ id: 2, stageName: 'Invoys', price: 1, effectiveFrom: at(1) });
    expect((await call('DELETE', '/kpi/configs/2')).status).toBe(200);
  });
});

it("davlat to'lovi: har yozuv nechta vazifaga ta'sir qilishi bilan keladi", async () => {
  const [newer, older] = [at(-1), at(-30)];
  m.db.statePayment.findMany.mockResolvedValue([{ id: 2, createdAt: newer }, { id: 1, createdAt: older }]);
  m.db.task.count.mockResolvedValueOnce(4).mockResolvedValueOnce(120);
  expect((await call('GET', '/statePayments')).body.map(({ id, taskCount }: { id: number; taskCount: number }) => [id, taskCount])).toEqual([[2, 4], [1, 120]]);
  expect(m.db.task.count.mock.calls.map(([{ where }]) => where.createdAt)).toEqual([{ gte: newer }, { gte: older, lt: newer }]);
});

it('sertifikatchi tarifi: amaldagisi va oldingisi filial bilan', async () => {
  const fee = (id: number, st1Rate: number) => ({ id, st1Rate, fitoRate: 0, aktRate: 0, fumigationRate: 0, hiredWorkerRate: 0, serviceFeeTaxRatePercent: 9.5, createdAt: at(-id) });
  m.db.branch.findMany.mockResolvedValue([{ id: 1, name: 'Oltiariq', isActive: true, certifierFeeConfigs: [fee(2, 200), fee(1, 100)] }, { id: 2, name: 'Toshkent', isActive: true, certifierFeeConfigs: [] }]);
  const { body } = await call('GET', '/certifierFees');
  expect(body[0]).toMatchObject({ branch: { id: 1, name: 'Oltiariq', isActive: true }, current: { st1Rate: 200 }, previous: { st1Rate: 100 } });
  expect(body[1]).toMatchObject({ current: null, previous: null });
});

describe("ro'yxatlar", () => {
  const lists = [['tnved', m.db.tnvedProduct], ['packaging', m.db.packagingType], ['regions', m.db.regionCode]] as const;
  const item = { name: ' Olma ', code: '0808', internalCode: '1', externalCode: '2' };

  it.each(lists)("%s: xodim qo'shadi va o'zgartiradi, o'chirish faqat adminda, sotuvchiga yopiq", async (path, table) => {
    table.create.mockResolvedValue({ id: 1, name: 'Olma', code: '0808' });
    table.update.mockResolvedValue({ id: 1, name: 'Olma', code: '0808' });
    table.findUnique.mockResolvedValue({ id: 1, name: 'Olma' });
    table.delete.mockResolvedValue({ id: 1, name: 'Olma' });
    m.role = 'DEKLARANT';
    expect((await call('POST', `/${path}`, item)).status).toBeLessThan(300);
    expect(table.create.mock.calls[0][0].data.name).toBe('Olma');
    expect((await call('PUT', `/${path}/1`, item)).status).toBe(200);
    expect((await call('DELETE', `/${path}/1`)).status).toBe(403);
    m.role = 'SELLER';
    expect((await call('POST', `/${path}`, item)).status).toBe(403);
    expect((await call('PUT', `/${path}/1`, item)).status).toBe(403);
    expect(table.delete).not.toHaveBeenCalled();
    m.role = 'ADMIN';
    expect((await call('DELETE', `/${path}/1`)).status).toBeLessThan(300);
    expect(m.details).toEqual([{ name: 'Olma' }]);
  });

  describe("tumanlar tartibi", () => {
    const region = (id: number, name: string, internalCode: string) => ({ id, name, internalCode, externalCode: `17${internalCode}` });
    const used = (fssRegionName?: string, fssRegionInternalCode?: string) => ({ additionalInfo: { fssRegionName, fssRegionInternalCode } });
    const names = async (path: string) => (await call('GET', path)).body.map((r: { name: string }) => r.name);
    beforeEach(() => {
      m.db.regionCode.findMany.mockResolvedValue([region(1, 'Andijon', '01'), region(2, 'Bekobod', '02'), region(3, 'Quva', '03'), region(4, 'Zangiota', '04')]);
    });

    it("invoys oynasi uchun: ko'p ishlatilgani tepada, tengi va ishlatilmagani alifbo bo'yicha", async () => {
      m.db.invoice.findMany.mockResolvedValue([used('Zangiota', '04'), used('Quva', '03'), used('Zangiota', '04'), used(), { additionalInfo: null }]);
      expect(await names('/regions?sort=usage')).toEqual(['Zangiota', 'Quva', 'Andijon', 'Bekobod']);
      // Hamma invoys emas, faqat so'nggilari o'qiladi
      expect(m.db.invoice.findMany).toHaveBeenCalledWith({ select: { additionalInfo: true }, orderBy: { id: 'desc' }, take: 1000 });
    });

    it("nomi yoki kodi keyin tuzatilgan tuman eski invoyslarini yo'qotmaydi", async () => {
      m.db.invoice.findMany.mockResolvedValue([used('Кува', ' 03 '), used('Кува', '03'), used('Bekobod', '99'), used("O'chirilgan", '77')]);
      expect(await names('/regions?sort=usage')).toEqual(['Quva', 'Bekobod', 'Andijon', 'Zangiota']);
    });

    it("bir xil ichki kodli tumanlar nomi bo'yicha ajratiladi", async () => {
      m.db.regionCode.findMany.mockResolvedValue([region(1, 'Andijon', '01'), region(2, 'Bekobod', '01')]);
      m.db.invoice.findMany.mockResolvedValue([used('Bekobod', '01')]);
      expect(await names('/regions?sort=usage')).toEqual(['Bekobod', 'Andijon']);
    });

    it('sozlamalarda alifbo tartibi qoladi, invoyslar sanalmaydi', async () => {
      expect(await names('/regions')).toEqual(['Andijon', 'Bekobod', 'Quva', 'Zangiota']);
      expect(m.db.invoice.findMany).not.toHaveBeenCalled();
    });
  });

  it.each(lists)("%s: baza xatosi bo'sh ro'yxat bo'lib ko'rinmaydi", async (path, table) => {
    table.findMany.mockRejectedValue(new Error('x'));
    expect((await call('GET', `/${path}`)).status).toBe(500);
  });

  it("nomi yo'q yoki allaqachon o'chirilgan yozuv", async () => {
    expect((await call('POST', '/tnved', { name: ' ' })).body.error).toBe('Mahsulot nomini yozing');
    m.db.packagingType.findUnique.mockResolvedValue(null);
    expect((await call('PUT', '/packaging/9', { name: 'Quti' })).status).toBe(404);
    expect((await call('POST', '/packaging', { name: 'Quti', tareMin: 3, tareMax: 1 })).body.error).toBe("Taraning eng kami eng ko'pidan katta bo'lmaydi");
  });
});

it("eslatmalar: daqiqalar o'sib borishi shart, o'zgarish jurnalga tushadi", async () => {
  m.db.processSettings.findMany.mockResolvedValue([{ processType: 'TIR', reminder1: 10, reminder2: 20, reminder3: 40 }]);
  const save = (reminder1: number, reminder2: number, reminder3: number) => call('PUT', '/process/settings', { settings: [{ processType: 'TIR', reminder1, reminder2, reminder3 }] });
  expect((await save(20, 20, 40)).body.error).toBe("Har bir eslatma oldingisidan keyinroq bo'lishi kerak");
  expect((await save(0, 20, 40)).status).toBe(400);
  expect((await save(15, 30, 60)).status).toBe(200);
  expect(m.db.processSettings.upsert.mock.calls[0][0].update).toEqual({ reminder1: 15, reminder2: 30, reminder3: 60 });
  expect(m.details).toEqual([{ changes: [{ fieldLabel: 'TIR-SMR eslatmalari, daqiqa', oldValue: '10, 20, 40', newValue: '15, 30, 60' }] }]);
});

it('yangi filial viloyat matni bilan saqlanadi', async () => {
  m.db.branch.findUnique.mockResolvedValue(null);
  m.db.branch.create.mockResolvedValue({ id: 3 });
  expect((await call('POST', '/branches', { name: ' Yangi ', regionText: ' Ферганская область ' })).status).toBe(201);
  expect(m.db.branch.create).toHaveBeenCalledWith({ data: { name: 'Yangi', defaultRegionCodeId: null, regionText: 'Ферганская область' } });
  expect((await call('POST', '/branches', { name: '' })).body.error).toBe('Filial nomini yozing');
});
