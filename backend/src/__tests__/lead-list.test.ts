import type { AddressInfo } from 'net';
import type { Server } from 'http';
import express from 'express';
import { LeadStage } from '@prisma/client';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => {
  const randomKey = () => Array.from({ length: 48 }, () => Math.floor(Math.random() * 36).toString(36)).join('');
  process.env.JWT_SECRET = randomKey();
  process.env.JWT_REFRESH_SECRET = randomKey();
  return { findMany: vi.fn(), count: vi.fn(), create: vi.fn(), createMany: vi.fn() };
});
vi.mock('../prisma', () => ({ prisma: { lead: { findMany: mocks.findMany, count: mocks.count, create: mocks.create }, leadActivity: { createMany: mocks.createMany }, client: { findMany: vi.fn(async () => []) } } }));
// socketEmitter butun serverni import qiladi
vi.mock('../services/socketEmitter', () => ({ socketEmitter: {} }));
vi.mock('../services/notificationService', () => ({ notify: vi.fn(), getAdminUserIds: vi.fn() }));

import leadsRouter from '../routes/leads';
import { compareDueCalls, isLeadDue } from '../utils/lead-due';
import { compareLeads, leadListWhere, matchesVolume, parseVolume, regionVariants } from '../utils/lead-list';

const lead = (id: number, over = {}) => ({
  id, companyName: `Firma ${id}`, region: null, exportedCountries: null, partners: null, estimatedExportVolume: null as string | null,
  stage: 'COLD' as LeadStage, nextCallAt: null as Date | null, ...over,
});

describe('hajm', () => {
  it('matn ichidagi son olinadi: "100 tonna" ham filtrga tushadi', () => {
    expect(['100', '100 tonna', '1 200,5', 'katta', '', null].map(parseVolume)).toEqual([100, 100, 1200.5, null, null, null]);
    const rows = ['5', '10', '30 t', '31', 'katta', null].map((estimatedExportVolume) => ({ estimatedExportVolume }));
    const pick = (kind?: string) => rows.filter(matchesVolume(kind)).map((r) => r.estimatedExportVolume);
    expect(pick('low')).toEqual(['5']);
    expect(pick('medium')).toEqual(['10', '30 t']);
    expect(pick('high')).toEqual(['31']);
    expect(pick()).toHaveLength(6);
  });
});

describe('saralash', () => {
  it('bosqichlar sotuv tartibida, alifboda emas; hech bir bosqich unutilmagan', () => {
    const rows = Object.values(LeadStage).sort().map((stage, i) => lead(i, { stage }));
    expect(rows.sort(compareLeads('stage', 'asc')).map((r) => r.stage))
      .toEqual(['COLD', 'IN_PROGRESS', 'MEETING', 'FOLLOW_UP', 'CLOSED_WON', 'CLOSED_LOST', 'WRONG_NUMBER', 'UNREACHABLE']);
  });

  it.each(['asc', 'desc'] as const)('bo‘sh qiymat %s tartibda ham oxirida', (order) => {
    const rows = [lead(1), lead(2, { estimatedExportVolume: '9 tonna' }), lead(3, { estimatedExportVolume: '100' })];
    const ids = rows.sort(compareLeads('estimatedExportVolume', order)).map((r) => r.id);
    expect(ids).toEqual(order === 'asc' ? [2, 3, 1] : [3, 2, 1]);
  });

  it('qo‘ng‘iroq navbati: bugungilar soat bo‘yicha, keyin kechikkanlar yaqinidan', () => {
    const now = new Date('2026-12-28T07:00:00Z'); // Toshkentda 12:00
    const at = (iso: string) => ({ nextCallAt: new Date(iso) });
    const rows = ['2026-12-20T05:00Z', '2026-12-28T13:00Z', '2026-12-27T05:00Z', '2026-12-28T04:00Z', '2026-12-27T19:30Z'].map(at);
    expect(rows.sort(compareDueCalls(now)).map((r) => r.nextCallAt.toISOString().slice(5, 16)))
      .toEqual(['12-27T19:30', '12-28T04:00', '12-28T13:00', '12-27T05:00', '12-20T05:00']);
  });
});

describe('filtr shartlari', () => {
  it('viloyat tutuq belgisining har xil yozuvida topiladi', () => {
    expect(regionVariants("Farg'ona")).toEqual(expect.arrayContaining(["Farg'ona", 'Fargʻona', 'Fargona']));
    expect(regionVariants('Namangan')).toEqual(['Namangan']);
  });

  it('sotuvchi: tanlangan, biriktirilmagan yoki hammasi; notanish bosqich tashlab yuboriladi', () => {
    const where = (query: Record<string, unknown>) => leadListWhere(query, new Date());
    expect(where({ assignedToId: '7' })).toEqual({ AND: [{ assignedToId: 7 }] });
    expect(where({ assignedToId: 'none' })).toEqual({ AND: [{ assignedToId: null }] });
    expect(where({ stage: 'YOQ', region: { a: 1 } })).toEqual({ AND: [] });
  });
});

describe('API', () => {
  let server: Server;
  let base = '';
  beforeAll(async () => {
    const app = express().use((req, _res, next) => { (req as any).user = { id: 1, role: 'ADMIN' }; next(); }).use('/leads', leadsRouter);
    await new Promise<void>((done) => { server = app.listen(0, done); });
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/leads`;
  });
  afterAll(() => new Promise<void>((done) => { server.close(() => done()); }));
  beforeEach(() => { vi.clearAllMocks(); });

  it('tablardagi sonlar: bosqichga bog‘liq emas, kechikkan va bugungi qo‘ng‘iroqlar alohida', async () => {
    const past = new Date(Date.now() - 86_400_000);
    mocks.findMany.mockResolvedValue([lead(1), lead(2, { nextCallAt: past }), lead(3, { stage: 'WRONG_NUMBER', nextCallAt: past }), lead(4, { stage: 'MEETING', estimatedExportVolume: '50' })]);
    const body: any = await (await fetch(`${base}/counts?stage=MEETING&search=abc`)).json();
    expect(body).toEqual({ total: 4, due: 1, byStage: { COLD: 2, WRONG_NUMBER: 1, MEETING: 1 } });
    expect(JSON.stringify(mocks.findMany.mock.calls[0][0].where)).not.toContain('MEETING');
    expect(await (await fetch(`${base}/counts?exportVolume=high`)).json()).toEqual({ total: 1, due: 0, byStage: { MEETING: 1 } });
  });

  it('«Bugun qo‘ng‘iroq» ro‘yxati ustun tanlanmasa navbat tartibida', async () => {
    const rows = [lead(1, { nextCallAt: new Date(Date.now() - 5 * 86_400_000) }), lead(2, { nextCallAt: new Date() })];
    mocks.findMany.mockResolvedValue(rows);
    const body: any = await (await fetch(`${base}?reminder=due`)).json();
    expect(body.data.map((l: { id: number }) => l.id)).toEqual([2, 1]);
  });

  it('qo‘ng‘iroq sanasi bo‘yicha saralashda sanasizlar oxirida', async () => {
    mocks.findMany.mockResolvedValue([]); mocks.count.mockResolvedValue(0);
    await fetch(`${base}?sortField=nextCallAt&sortOrder=desc`);
    expect(mocks.findMany.mock.calls[0][0].orderBy).toEqual({ nextCallAt: { sort: 'desc', nulls: 'last' } });
  });

  it('import: qo‘shilgan va nomi yo‘qligi uchun o‘tkazib yuborilgan qatorlar soni qaytadi', async () => {
    mocks.create.mockImplementation(async ({ data }) => ({ id: 1, ...data }));
    const form = new FormData();
    form.append('file', new Blob(['Firma nomi;Viloyat\nIqbol;Namangan\n;Andijon\n']), 'lidlar.csv');
    const body: any = await (await fetch(`${base}/import`, { method: 'POST', body: form })).json();
    expect(body).toMatchObject({ imported: 1, skipped: 1 });
  });

  it('isLeadDue ro‘yxat filtri bilan bir xil: ishi tugagan lid kirmaydi', () => {
    const now = new Date();
    expect(isLeadDue({ nextCallAt: now, stage: 'UNREACHABLE' }, now)).toBe(true);
    expect(isLeadDue({ nextCallAt: now, stage: 'CLOSED_LOST' }, now)).toBe(false);
    expect(isLeadDue({ nextCallAt: null, stage: 'COLD' }, now)).toBe(false);
  });
});
