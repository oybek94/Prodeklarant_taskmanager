import { beforeEach, describe, expect, it } from 'vitest';
import { decryptSecret, encryptSecret, isSecretBoxReady } from '../utils/secret-box';
import { buildContractDetail, buildSnapshot, totalsByCurrency, type RawContract } from '../services/econtract-debt';

const raw = (over: Partial<RawContract>): RawContract => ({
  idn: '1', oldIdn: null, docNo: '1', docDate: '2026-07-08', contractorForName: 'ООО "Тест"', contractorUzName: 'TEST MCHJ', contractorUzInn: '300000000',
  currCode1: '840', currCode2: null, receivableTotal1: 0, receivableOverdue1: '0', receivableTotal2: 0, receivableOverdue2: 0, ...over,
});

describe('secret-box', () => {
  beforeEach(() => { process.env.ECONTRACT_ENC_KEY = 'ab'.repeat(32); });

  it('shifrlaydi, ochadi va har safar boshqa matn beradi', () => {
    const a = encryptSecret('Pa$$ "wörd');
    expect(decryptSecret(a)).toBe('Pa$$ "wörd');
    expect(a).not.toContain('Pa$$');
    expect(encryptSecret('Pa$$ "wörd')).not.toBe(a);
  });

  it("o'zgartirilgan matn yoki boshqa kalit rad etiladi", () => {
    const box = encryptSecret('secret');
    const parts = box.split(':');
    const body = Buffer.from(parts[3], 'base64');
    body[0] ^= 1;
    expect(() => decryptSecret([...parts.slice(0, 3), body.toString('base64')].join(':'))).toThrow();
    process.env.ECONTRACT_ENC_KEY = 'cd'.repeat(32);
    expect(() => decryptSecret(box)).toThrow();
  });

  it("kalit yo'q yoki noto'g'ri bo'lsa tayyor emas", () => {
    process.env.ECONTRACT_ENC_KEY = 'qisqa';
    expect(isSecretBoxReady()).toBe(false);
    expect(() => encryptSecret('x')).toThrow();
  });
});

describe('buildSnapshot', () => {
  it("manfiy receivableTotal qarz sifatida musbat chiqadi va o'z valyutasida qoladi", () => {
    const s = buildSnapshot([raw({ currCode1: '643', currCode2: '840', receivableTotal2: '-51727.98', receivableOverdue2: '-100.5' })]);
    expect(s.contracts[0].debts).toEqual([{ currency: 'USD', total: '51727.98', overdue: '100.50' }]);
    expect(s.contracts[0]).toMatchObject({ number: '1', date: '2026-07-08', buyer: 'ООО "Тест"' });
  });

  it("boshqa bankka o'tgan shartnomaning eski nusxasi hisobga olinmaydi", () => {
    const s = buildSnapshot([raw({ idn: 'old', receivableTotal1: '-10' }), raw({ idn: 'new', oldIdn: 'old', receivableTotal1: '-10' })]);
    expect(s.contracts.map((c) => c.idn)).toEqual(['new']);
    expect(totalsByCurrency(s.contracts)).toEqual([{ currency: 'USD', total: '10.00', overdue: '0.00' }]);
  });

  it("muddati o'tgani birinchi, keyin kattasi; qarzsiz shartnoma debts bo'sh", () => {
    const s = buildSnapshot([
      raw({ idn: 'a', receivableTotal1: 0 }),
      raw({ idn: 'b', receivableTotal1: '-5' }),
      raw({ idn: 'c', receivableTotal1: '-50' }),
      raw({ idn: 'd', receivableTotal1: '-1', receivableOverdue1: '-1' }),
    ]);
    expect(s.contracts.map((c) => c.idn)).toEqual(['d', 'c', 'b', 'a']);
    expect(s.contracts[3].debts).toEqual([]);
  });

  it("valyutalar qo'shilmaydi va o'nli aniqlik yo'qolmaydi", () => {
    const s = buildSnapshot([
      raw({ idn: 'a', receivableTotal1: '-0.1' }),
      raw({ idn: 'b', receivableTotal1: '-0.2' }),
      raw({ idn: 'c', currCode1: '643', receivableTotal1: '-7' }),
    ]);
    expect(totalsByCurrency(s.contracts)).toEqual([
      { currency: 'USD', total: '0.30', overdue: '0.00' },
      { currency: 'RUB', total: '7.00', overdue: '0.00' },
    ]);
  });

  it("noma'lum valyuta kodi o'zi ko'rsatiladi; tushunarsiz summa jim 0 bo'lib qolmaydi", () => {
    expect(buildSnapshot([raw({ currCode1: '999', receivableTotal1: '-1' })]).contracts[0].debts[0].currency).toBe('999');
    expect(() => buildSnapshot([raw({ receivableTotal1: 'abc' })])).toThrow();
  });
});

describe('buildContractDetail', () => {
  it("yuklama va to'lov jami, yozuvlar yangisidan boshlab ko'pi bilan 10 ta", () => {
    const journal = [
      { operDate: '2026-07-01', operName: 'Внесение нового контракта', shipmentSum1: '0', paymentSum1: '0', shipmentSum2: null, paymentSum2: null },
      ...Array.from({ length: 12 }, (_, i) => ({ operDate: `2026-08-${String(i + 1).padStart(2, '0')}`, operName: 'Оформление ЭК10', shipmentSum1: '10.10', paymentSum1: '0', shipmentSum2: '0', paymentSum2: '0' })),
      { operDate: '2026-09-09', operName: 'Поступление средств (Экспорт)', shipmentSum1: '0', paymentSum1: '100', shipmentSum2: '0', paymentSum2: '0' },
    ];
    const d = buildContractDetail(journal, ['USD', null]);
    expect(d.totals).toEqual([{ currency: 'USD', shipped: '121.20', paid: '100.00' }]);
    expect(d.shipments).toHaveLength(10);
    expect(d.shipments[0]).toEqual({ date: '2026-08-12', amount: '10.10', currency: 'USD' });
    expect(d.payments).toEqual([{ date: '2026-09-09', amount: '100.00', currency: 'USD' }]);
  });
});
