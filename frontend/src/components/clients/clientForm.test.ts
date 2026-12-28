import { describe, expect, it } from 'vitest';
import { formErrors, formFrom, payloadFor } from './clientForm';
import { debtState, groupMoney, parseMoney } from './clientMoney';
import type { Client } from './clientTypes';
import { contractFormFrom, contractPayload, withTnvedProducts } from './contractForm';

const client = (over: Partial<Client> = {}): Client => ({
  id: 5, name: 'Iqbol', phone: '901234567', inn: null, assignedUserId: null, assignedUser: null, dealAmount: '2700000', dealAmountCurrency: 'UZS', balanceCurrency: 'UZS',
  contractPaymentType: 'CASH_ALL_INCLUSIVE', serviceFeeTransferUzs: null, initialDebt: null, initialDebtCurrency: 'UZS', creditType: null, creditLimit: null, creditStartDate: null,
  defaultAfterHoursPayer: 'CLIENT', emailSubjectInvoiceOnly: false, createdAt: '2026-01-10T05:00:00Z', ...over,
});

describe('summa', () => {
  it("yozilayotganda guruhlanadi, vergul nuqtaga aylanadi, tiyin ikki xonadan oshmaydi", () => {
    expect(['2700000', '2 700 0005', '1234,567', '007', 'abc', '.5'].map(groupMoney)).toEqual(['2 700 000', '27 000 005', '1 234.56', '7', '', '.5']);
    expect(['2 700 000', '1 234.5', '', '.'].map(parseMoney)).toEqual([2_700_000, 1234.5, null, null]);
  });
  it("manfiy qoldiq qarz emas, avans; tiyin ichidagi farq hisobga olinmaydi", () => {
    expect(debtState(500)).toMatchObject({ kind: 'debt', amount: 500 });
    expect(debtState(-500_000)).toEqual({ kind: 'advance', label: 'Avans', amount: 500_000 });
    expect(debtState(0.004)).toMatchObject({ kind: 'none', label: "Qarz yo'q" });
  });
});

describe('mijoz formasi', () => {
  it("hech narsa o'zgarmasa hech narsa yuborilmaydi; o'zgarsa faqat o'zi", () => {
    const initial = formFrom(client());
    expect(payloadFor(initial, initial)).toEqual({});
    expect(payloadFor({ ...initial, phone: '' }, initial)).toEqual({ phone: null });
  });
  it("summa valyutasi bilan birga ketadi, bo'shatilgani null bo'ladi", () => {
    const initial = formFrom(client());
    expect(payloadFor({ ...initial, dealAmount: '220', dealAmountCurrency: 'USD' }, initial)).toEqual({ dealAmount: 220, dealAmountCurrency: 'USD' });
    expect(payloadFor({ ...initial, dealAmount: '' }, initial)).toEqual({ dealAmount: null, dealAmountCurrency: 'UZS' });
  });
  it("eski qarz saqlangan valyutasida ko'rinadi; qarzi yo'q mijozda narx valyutasi taklif qilinadi", () => {
    expect(formFrom(client({ initialDebt: '5000', initialDebtCurrency: null }))).toMatchObject({ initialDebt: '5 000', initialDebtCurrency: 'USD' });
    expect(formFrom(client({ initialDebtCurrency: null }))).toMatchObject({ initialDebt: '', initialDebtCurrency: 'UZS' });
  });
  it("valyutasi yo'qolgan mijozga narx kiritilsa so'mdan boshlanadi", () => {
    expect(formFrom(client({ dealAmount: null, dealAmountCurrency: null, balanceCurrency: 'USD' })).dealAmountCurrency).toBe('UZS');
    expect(formFrom(client({ dealAmount: '220', dealAmountCurrency: null, balanceCurrency: 'USD' })).dealAmountCurrency).toBe('USD');
  });
  it("so'mdagi summa dollar deb belgilansa oldindan aytiladi", () => {
    const form = { ...formFrom(client()), dealAmountCurrency: 'USD' as const, initialDebt: '5 000 000', initialDebtCurrency: 'USD' as const };
    expect(Object.keys(formErrors(form))).toEqual(['dealAmount', 'initialDebt']);
    expect(formErrors(formFrom(client()))).toEqual({});
  });
  it('nasiya limitsiz va sanasiz saqlanmaydi', () => {
    expect(Object.keys(formErrors({ ...formFrom(client()), creditType: 'TASK_COUNT' }))).toEqual(['creditLimit', 'creditStartDate']);
  });
});

describe('shartnoma formasi', () => {
  const api = {
    contractNumber: '12', contractDate: '2026-03-01T00:00:00.000Z', contractCurrency: 'RUB', sellerName: 'Sotuvchi', buyerName: 'Xaridor', gln: '478', deliveryTerms: 'FCA\n\nDAP', customsAddress: null,
    shipperName: 'Yuk', consigneeName: 'Qabul', destinationPlaces: 'Moskva\nQozon', specification: '[{"productName":"Olma","quantity":2,"unitPrice":3}]', files: null,
  };
  it("serverdan kelgan qiymatlar o'zgarmay qaytadi, bo'sh qatorlar o'rnida qoladi", () => {
    const payload = contractPayload(contractFormFrom(api), { clientId: 5, hasShipper: true, hasConsignee: false });
    expect(payload).toMatchObject({ clientId: 5, contractNumber: '12', contractDate: '2026-03-01', contractCurrency: 'RUB', gln: '478', deliveryTerms: 'FCA\n\nDAP', destinationPlaces: 'Moskva\nQozon', shipperName: 'Yuk', consigneeName: '' });
    expect(payload.customsAddress).toBeUndefined();
    expect(payload.specification).toEqual([expect.objectContaining({ productName: 'Olma', quantity: 2, unitPrice: 3, totalPrice: 6 })]);
  });
  it("Sozlamalardagi mahsulotlar qo'shiladi, borining kodi to'ldiriladi", () => {
    const rows = withTnvedProducts(contractFormFrom(api).specification, [{ id: '1', name: 'Olma', code: '0808' }, { id: '2', name: 'Uzum', code: '0806', botanicalName: 'Vitis' }]);
    expect(rows).toEqual([expect.objectContaining({ productName: 'Olma', tnvedCode: '0808', quantity: 2 }), expect.objectContaining({ productName: 'Uzum', tnvedCode: '0806', botanicalName: 'Vitis', quantity: 0 })]);
  });
});
