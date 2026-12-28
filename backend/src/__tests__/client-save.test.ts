import type { AddressInfo } from 'net';
import type { Server } from 'http';
import express from 'express';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => {
  const randomKey = () => Array.from({ length: 48 }, () => Math.floor(Math.random() * 36).toString(36)).join('');
  process.env.JWT_SECRET = randomKey();
  process.env.JWT_REFRESH_SECRET = randomKey();
  return { create: vi.fn(), update: vi.fn(), findUnique: vi.fn(), findUser: vi.fn(), rate: vi.fn() };
});
vi.mock('../prisma', () => ({
  prisma: { client: { create: mocks.create, update: mocks.update, findUnique: mocks.findUnique }, user: { findUnique: mocks.findUser } },
}));
vi.mock('../middleware/auth', () => ({ requireAuth: () => (_req: unknown, _res: unknown, next: () => void) => next() }));
vi.mock('../services/exchange-rate', () => ({ getLatestExchangeRate: mocks.rate }));
vi.mock('../services/portal.service', () => ({}));
vi.mock('../services/econtract.service', () => ({}));
vi.mock('../services/client-cargo-bot-link.service', () => ({}));
vi.mock('../services/client-cargo-bot-commands', () => ({}));

import { Decimal } from '@prisma/client/runtime/library';
import clientsRouter from '../routes/clients';

let server: Server;
let base: string;
beforeAll(async () => {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => { (req as unknown as { user: unknown }).user = { id: 1, role: 'ADMIN', name: 'Admin' }; next(); });
  app.use('/api/clients', clientsRouter);
  server = app.listen(0);
  await new Promise<void>((resolve) => server.once('listening', () => resolve()));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/clients`;
});
afterAll(() => { server.close(); });

const stored = (over = {}) => ({
  dealAmount: new Decimal(2_700_000), dealAmountCurrency: 'UZS', dealAmountExchangeRate: new Decimal(1), dealAmount_exchange_source: 'CBU',
  initialDebt: null, initialDebtCurrency: 'UZS', ...over,
});
beforeEach(() => {
  Object.values(mocks).forEach((mock) => mock.mockReset());
  mocks.findUnique.mockResolvedValue(stored());
  mocks.findUser.mockResolvedValue({ id: 7 });
  mocks.rate.mockResolvedValue(new Decimal(12_000));
  mocks.create.mockImplementation(async ({ data }) => ({ id: 1, ...data }));
  mocks.update.mockImplementation(async ({ data }) => ({ id: 5, ...data }));
});
const send = async (method: 'POST' | 'PATCH', body: object, path = method === 'PATCH' ? '/5' : '') => {
  const res = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  return { status: res.status, body: await res.json() as { error?: string } };
};
/** Bazaga yozilgan qiymatlar: Decimal songa, yuborilmaganlari olib tashlanadi */
const saved = () => {
  const { data } = (mocks.update.mock.calls[0] ?? mocks.create.mock.calls[0])[0] as { data: Record<string, unknown> };
  return Object.fromEntries(Object.entries(data).filter(([, v]) => v !== undefined).map(([k, v]) => [k, Decimal.isDecimal(v) ? Number(v) : v]));
};

describe('mijozni tahrirlash', () => {
  it("faqat yuborilgan maydon o'zgaradi, pulga tegilmaydi", async () => {
    expect((await send('PATCH', { phone: '90 123 45 67' })).status).toBe(200);
    expect(saved()).toEqual({ phone: '90 123 45 67' });
  });

  it("bo'shatilgan telefon, STIR, narx va eski qarz o'chadi", async () => {
    mocks.findUnique.mockResolvedValue(stored({ initialDebt: new Decimal(500_000) }));
    await send('PATCH', { phone: '', inn: ' ', dealAmount: null, dealAmountCurrency: 'UZS', initialDebt: null, initialDebtCurrency: 'UZS' });
    expect(saved()).toMatchObject({ phone: null, inn: null, dealAmount: null, dealAmount_amount_original: null, dealAmountInUzs: null, initialDebt: null, initialDebtInUzs: null });
  });

  it("narx bo'sh bo'lsa ham valyuta so'mda qoladi: oldin o'chib, mijoz dollarga o'tib ketardi", async () => {
    mocks.findUnique.mockResolvedValue(stored({ dealAmount: null }));
    await send('PATCH', { dealAmountCurrency: 'UZS', initialDebtCurrency: 'UZS' });
    expect(saved()).toMatchObject({ dealAmountCurrency: 'UZS', dealAmount_currency: 'UZS', initialDebtCurrency: 'UZS' });
  });

  it("so'mdagi narx barcha ustunlarga birga yoziladi", async () => {
    await send('PATCH', { dealAmount: 3_000_000, dealAmountCurrency: 'UZS' });
    expect(saved()).toEqual({
      dealAmount: 3_000_000, dealAmountCurrency: 'UZS', dealAmountExchangeRate: 1, dealAmountInUzs: 3_000_000,
      dealAmount_amount_original: 3_000_000, dealAmount_currency: 'UZS', dealAmount_exchange_rate: 1, dealAmount_amount_uzs: 3_000_000, dealAmount_exchange_source: 'CBU',
    });
  });

  it("dollarli mijozning saqlangan kursi qoladi, valyuta almashsa yangi kurs olinadi", async () => {
    mocks.findUnique.mockResolvedValue(stored({ dealAmount: new Decimal(220), dealAmountCurrency: 'USD', dealAmountExchangeRate: new Decimal(11_500) }));
    await send('PATCH', { dealAmount: 200, dealAmountCurrency: 'USD' });
    expect(saved()).toMatchObject({ dealAmountExchangeRate: 11_500, dealAmountInUzs: 2_300_000 });
    expect(mocks.rate).not.toHaveBeenCalled();

    mocks.update.mockClear();
    mocks.findUnique.mockResolvedValue(stored());
    await send('PATCH', { dealAmount: 200, dealAmountCurrency: 'USD' });
    expect(saved()).toMatchObject({ dealAmountExchangeRate: 12_000, dealAmountInUzs: 2_400_000 });
  });

  it("so'mdagi eski qarz dollar deb belgilansa rad etiladi, haqiqiy dollar qarz o'tadi", async () => {
    const wrong = await send('PATCH', { initialDebt: 5_000_000, initialDebtCurrency: 'USD' });
    expect(wrong).toMatchObject({ status: 400, body: { error: expect.stringContaining("valyutani so'm qiling") } });
    expect(mocks.update).not.toHaveBeenCalled();
    expect((await send('PATCH', { initialDebt: 20_475.5, initialDebtCurrency: 'USD' })).status).toBe(200);
    expect(saved()).toMatchObject({ initialDebt: 20_475.5, initialDebtInUzs: 245_706_000 });
  });

  it("nasiya turi olib tashlansa limit va sana ham o'chadi; limitsiz nasiya saqlanmaydi", async () => {
    await send('PATCH', { creditType: null, creditLimit: 5 });
    expect(saved()).toEqual({ creditType: null, creditLimit: null, creditStartDate: null });
    expect(await send('PATCH', { creditType: 'TASK_COUNT', creditLimit: null })).toMatchObject({ status: 400, body: { error: 'Nasiya limitini kiriting' } });
  });

  it("noto'g'ri qiymat, yo'q xodim va yo'q mijoz tushunarli xato beradi", async () => {
    expect((await send('PATCH', { dealAmount: -5 })).body.error).toBe("Bir ish narxi manfiy bo'lmaydi");
    expect((await send('PATCH', { name: '  ' })).body.error).toBe('Mijoz nomini yozing');
    mocks.findUser.mockResolvedValue(null);
    expect((await send('PATCH', { assignedUserId: 99 })).body.error).toBe("Mas'ul xodim topilmadi");
    mocks.findUnique.mockResolvedValue(null);
    expect((await send('PATCH', { phone: '1' })).status).toBe(404);
    expect((await send('PATCH', { phone: '1' }, '/abc')).status).toBe(404);
  });

  it("kurs olinmasa saqlanmaydi va sababi aytiladi", async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    mocks.rate.mockRejectedValue(new Error('CBU'));
    expect(await send('PATCH', { dealAmount: 200, dealAmountCurrency: 'USD' })).toMatchObject({ status: 400, body: { error: expect.stringContaining('Dollar kursini') } });
    expect(mocks.update).not.toHaveBeenCalled();
  });
});

describe('yangi mijoz', () => {
  it("nom, telefon, STIR va so'mdagi narx saqlanadi", async () => {
    expect((await send('POST', { name: ' Iqbol ', phone: '901234567', inn: '123456789', dealAmount: 2_700_000, dealAmountCurrency: 'UZS' })).status).toBe(201);
    expect(saved()).toMatchObject({ name: 'Iqbol', phone: '901234567', inn: '123456789', dealAmountInUzs: 2_700_000 });
  });

  it("qarzsiz mijozga eski sahifa yuborgan \"USD\" yozilmaydi", async () => {
    await send('POST', { name: 'Iqbol', dealAmountCurrency: 'UZS', initialDebtCurrency: 'USD', creditType: null, creditLimit: null, creditStartDate: null });
    expect(saved()).not.toHaveProperty('initialDebtCurrency');
    expect(saved()).toMatchObject({ dealAmountCurrency: 'UZS', dealAmount_currency: 'UZS' });
  });

  it('nomsiz mijoz ochilmaydi', async () => {
    expect((await send('POST', { phone: '1' })).status).toBe(400);
    expect(mocks.create).not.toHaveBeenCalled();
  });
});
