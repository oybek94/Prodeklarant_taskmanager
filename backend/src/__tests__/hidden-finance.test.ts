import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Prisma } from '@prisma/client';

const m = vi.hoisted(() => ({ find: vi.fn(), findMany: vi.fn(), count: vi.fn() }));
vi.mock('../prisma', () => ({ prisma: { client: { findUnique: m.find, findMany: m.findMany, count: m.count } } }));
vi.mock('../services/client-debt', async (original) => ({
  ...(await original<typeof import('../services/client-debt')>()),
  loadUsdRateAt: async () => ({ rateAt: () => 12000, latest: 12000 }),
}));

import { ClientRepository } from '../repositories/client.repository';
import { ClientService } from '../services/client.service';
import { hideClientMoney, hideTaskPrices, invoiceClientSelect } from '../utils/hidden-finance';

const SECRET = 777123;
const clientFields = Prisma.dmmf.datamodel.models.find(({ name }) => name === 'Client')!.fields;
/** Client modelidagi HAR BIR son maydoni sir qiymat bilan: yangi summa ustuni qo'shilsa ham test uni ushlaydi */
const row = () => ({
  ...Object.fromEntries(clientFields.filter(({ type }) => type === 'Decimal').map(({ name }) => [name, new Prisma.Decimal(SECRET)])),
  id: 1, name: 'Mijoz', dealAmountCurrency: 'USD', contractPaymentType: 'SERVICE_FEE_ONLY', botLinkCode: 'maxfiy-kod',
  tasks: [], transactions: [], createdAt: new Date(),
});

beforeEach(() => { m.find.mockResolvedValue(row()); m.findMany.mockResolvedValue([row()]); m.count.mockResolvedValue(1); });

describe("xodimga moliya ma'lumoti chiqmaydi", () => {
  it("mijozlar ro'yxati va kartochkasi: birorta summa ham, bot kodi ham yo'q; admin ko'radi", async () => {
    const service = new ClientService(new ClientRepository());
    const list = (admin: boolean) => service.getClientsWithBalances({}, { skip: 0, take: 10 }, undefined, admin);
    for (const staff of [await list(false), await service.getClientById(1, false)]) {
      const text = JSON.stringify(staff);
      expect(text).not.toContain(String(SECRET));
      expect(text).not.toContain('maxfiy-kod');
      expect(text).toContain('Mijoz');
    }
    expect(JSON.stringify(await list(true))).toContain(String(SECRET));
    expect(JSON.stringify(await service.getClientById(1, true))).toContain(String(SECRET));
  });

  it("'qarzi bor' filtri xodimga ta'sir qilmaydi (kim qarzdorligi bilinmasin)", async () => {
    const service = new ClientService(new ClientRepository());
    const ids = async (filter: 'yes' | 'no', admin: boolean) => (await service.getClientsWithBalances({}, { skip: 0, take: 10 }, filter, admin)).data.length;
    expect(await ids('yes', false)).toBe(await ids('no', false));
    expect(await ids('yes', true)).not.toBe(await ids('no', true));
  });

  it('invoys javobida mijozning faqat id va nomi', () => {
    expect(Object.keys(invoiceClientSelect).sort()).toEqual(['id', 'name']);
  });

  it("valyuta qoladi, vazifadan faqat bojxona to'lovi qoladi", () => {
    expect(hideClientMoney({ dealAmount: 5, dealAmountCurrency: 'USD', dealAmount_currency: 'USD' })).toEqual({ dealAmount: 0, dealAmountCurrency: 'USD', dealAmount_currency: 'USD' });
    expect(hideTaskPrices({ id: 1, snapshotDealAmount: 5, snapshotWorkerPrice_amount_uzs: 6, snapshotCustomsPayment: 7 })).toEqual({ id: 1, snapshotCustomsPayment: 7 });
  });
});
