import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Prisma } from '@prisma/client';

const m = vi.hoisted(() => ({
  findUnique: vi.fn(), upsert: vi.fn(), companies: vi.fn(), clients: vi.fn(),
  offerDelete: vi.fn(), offerCreate: vi.fn(), certDelete: vi.fn(), certCreate: vi.fn(), certFind: vi.fn(),
  expFindUnique: vi.fn(), expUpsert: vi.fn(), expCompanies: vi.fn(), contractDelete: vi.fn(), contractCreate: vi.fn(),
}));
vi.mock('../prisma', () => {
  const prisma = {
    karantinCompany: { findUnique: m.findUnique, upsert: m.upsert, findMany: m.companies },
    karantinOffer: { deleteMany: m.offerDelete, createMany: m.offerCreate },
    karantinCertificate: { deleteMany: m.certDelete, createMany: m.certCreate, findMany: m.certFind },
    expertizaCompany: { findUnique: m.expFindUnique, upsert: m.expUpsert, findMany: m.expCompanies },
    expertizaContract: { deleteMany: m.contractDelete, createMany: m.contractCreate },
    client: { findMany: m.clients },
    $transaction: (run: (tx: unknown) => unknown) => run(prisma),
  };
  return { prisma };
});

import { saveExpertizaSnapshot } from '../services/expertiza.service';
import { findCertificate, getOfferMessages, saveSnapshot } from '../services/karantin.service';

const NOW = new Date('2026-12-29T12:00:00Z');
const input = (capturedAt: string) => ({
  tin: '123456789',
  companyName: 'TEST MCHJ',
  capturedAt: new Date(capturedAt),
  offers: [{ number: '20260400001', serviceType: 4, region: 'Agentlik', balance: '600.00' }],
  certificates: [{ number: '26120000001', transportNumber: '40001AAA/400002BA', issuedAt: new Date('2026-12-28T20:30:00Z') }],
});

describe('karantin.service', () => {
  beforeEach(() => {
    Object.values(m).forEach((fn) => fn.mockReset());
    m.upsert.mockResolvedValue({ id: 7 });
    m.expUpsert.mockResolvedValue({ id: 9 });
    m.expCompanies.mockResolvedValue([]);
  });

  it("yangi holat eskisini to'liq almashtiradi", async () => {
    m.findUnique.mockResolvedValue({ capturedAt: new Date('2026-12-29T10:00:00Z') });
    expect(await saveSnapshot(input('2026-12-29T11:00:00Z'), 5, NOW)).toBe(true);
    expect(m.offerDelete).toHaveBeenCalledWith({ where: { companyId: 7 } });
    expect(m.offerCreate.mock.calls[0][0].data).toEqual([{ companyId: 7, number: '20260400001', serviceType: 4, region: 'Agentlik', balance: '600.00' }]);
    expect(m.certCreate.mock.calls[0][0].data[0]).toMatchObject({ companyId: 7, number: '26120000001' });
  });

  it("eskiroq yoki shu paytdagi ma'lumot yozilmaydi", async () => {
    m.findUnique.mockResolvedValue({ capturedAt: new Date('2026-12-29T11:00:00Z') });
    expect(await saveSnapshot(input('2026-12-29T11:00:00Z'), 5, NOW)).toBe(false);
    expect(await saveSnapshot(input('2026-12-29T10:00:00Z'), 5, NOW)).toBe(false);
    expect(m.upsert).not.toHaveBeenCalled();
    expect(m.offerDelete).not.toHaveBeenCalled();
  });

  it("kompyuter soati oldinda bo'lsa server vaqti yoziladi", async () => {
    m.findUnique.mockResolvedValue(null);
    await saveSnapshot(input('2027-05-01T00:00:00Z'), 5, NOW);
    expect(m.upsert.mock.calls[0][0].create.capturedAt).toEqual(NOW);
  });

  it("sertifikat faqat oxirgi 3 kundan olinadi, sanasi Toshkent kuni bo'yicha", async () => {
    m.certFind.mockResolvedValue(input('2026-12-29T11:00:00Z').certificates);
    expect(await findCertificate('123 456 789', '40001AAA/400002BA', NOW)).toEqual({ number: '26120000001', date: '2026-12-29' });
    expect(m.certFind.mock.calls[0][0].where).toEqual({ company: { tin: '123456789' }, issuedAt: { gte: new Date('2026-12-26T12:00:00Z') } });
    expect(await findCertificate('', '40001AAA')).toBeNull();
    expect(m.certFind).toHaveBeenCalledTimes(1);
  });

  it("mijozga faqat o'z korxonasi ko'rinadi", async () => {
    const offers = [{ number: 'N', serviceType: 4, region: '', balance: new Prisma.Decimal(600) }];
    m.companies.mockResolvedValue([
      { tin: '111111111', name: 'BIRINCHI', capturedAt: NOW, offers },
      { tin: '222222222', name: 'IKKINCHI', capturedAt: NOW, offers },
    ]);
    m.clients.mockResolvedValue([
      { id: 1, inn: '111111111', contracts: [] },
      { id: 2, inn: '222222222', contracts: [{ sellerInn: '111111111', shipperInn: null }] },
    ]);
    expect((await getOfferMessages(1)).join()).toContain('BIRINCHI');
    expect((await getOfferMessages(1)).join()).not.toContain('IKKINCHI');
    expect((await getOfferMessages(2)).join()).not.toContain('BIRINCHI');
    expect(await getOfferMessages(3)).toEqual([]);
  });

  it("ekspertiza balansi ham faqat o'z mijoziga, karantin ma'lumoti bo'lmasa ham chiqadi", async () => {
    const contracts = [{ number: '1-TEST', branch: '', endDate: null, balance: new Prisma.Decimal(500) }];
    m.companies.mockResolvedValue([]);
    m.expCompanies.mockResolvedValue([{ tin: '111111111', name: 'BIRINCHI', capturedAt: NOW, contracts }]);
    m.clients.mockResolvedValue([
      { id: 1, inn: '111111111', contracts: [] },
      { id: 2, inn: '222222222', contracts: [{ sellerInn: '111111111', shipperInn: null }] },
    ]);
    expect(await getOfferMessages(1)).toEqual([expect.stringContaining("№ 1-TEST: 500 so'm")]);
    expect(await getOfferMessages(2)).toEqual([]);
  });

  it("ekspertiza holati to'liq almashadi, eskirog'i yozilmaydi", async () => {
    const contract = { siteId: 11, number: '1-TEST', branch: 'Filial', endDate: null, balance: null };
    const at = (capturedAt: string) => ({ tin: '123456789', companyName: 'TEST MCHJ', capturedAt: new Date(capturedAt), contracts: [contract] });
    m.expFindUnique.mockResolvedValue({ capturedAt: new Date('2026-12-29T10:00:00Z') });
    expect(await saveExpertizaSnapshot(at('2026-12-29T10:00:00Z'), 5, NOW)).toBe(false);
    expect(m.contractDelete).not.toHaveBeenCalled();
    expect(await saveExpertizaSnapshot(at('2027-05-01T00:00:00Z'), 5, NOW)).toBe(true);
    expect(m.expUpsert.mock.calls[0][0].update).toMatchObject({ capturedAt: NOW, capturedById: 5 });
    expect(m.contractDelete).toHaveBeenCalledWith({ where: { companyId: 9 } });
    expect(m.contractCreate.mock.calls[0][0].data).toEqual([{ companyId: 9, ...contract }]);
  });
});
