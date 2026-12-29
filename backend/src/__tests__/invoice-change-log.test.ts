import { describe, expect, it } from 'vitest';
import { appendInvoiceChanges, diffInvoice } from '../services/invoice-change-log';

const ITEM = { name: 'Olma', unit: 'kg', quantity: 10, grossWeight: 110, netWeight: 100, unitPrice: 1.235, totalPrice: 123.5 };
const BASE = { invoiceNumber: '5', currency: 'USD', totalAmount: 123.5, date: new Date('2026-12-01T00:00:00Z'), additionalInfo: { vehicleNumber: '01A' }, items: [ITEM] };
const ALI = { id: 7, name: 'Ali' };

describe('diffInvoice', () => {
  it("o'zgarmagan saqlash bo'sh: yaxlitlash, 0/null va yuborilmagan maydon o'zgarish emas", () => {
    const saved = { ...BASE, items: [{ ...ITEM, packagesCount: null, unitPrice: '1.235', netWeight: '100.00' }] };
    expect(diffInvoice(saved, { date: '2026-12-01', totalAmount: 123.5000001, additionalInfo: {}, items: [{ ...ITEM, packagesCount: 0, netWeight: 100.001 }] })).toEqual([]);
  });

  it("narx, mashina raqami va tovar qo'shilishi/o'chirilishi yoziladi", () => {
    expect(diffInvoice(BASE, { ...BASE, additionalInfo: { vehicleNumber: '02B' }, items: [{ ...ITEM, unitPrice: 2 }, { ...ITEM, name: 'Nok' }] })).toEqual([
      { fieldLabel: 'Avtomobil raqami', oldValue: '01A', newValue: '02B' },
      { fieldLabel: 'Tovar 1 — Цена за ед.изм.', oldValue: '1.235', newValue: '2' },
      { fieldLabel: 'Tovar 2', oldValue: '—', newValue: "Qo'shildi: Nok, нетто 100, цена 1.235, сумма 123.5" },
    ]);
    expect(diffInvoice(BASE, { ...BASE, items: [] })).toEqual([{ fieldLabel: 'Tovar 1', oldValue: 'Olma, нетто 100, цена 1.235, сумма 123.5', newValue: "O'chirildi" }]);
  });

  it("uzun matn oxiridagi o'zgarish ham ko'rinadi", () => {
    const long = 'x'.repeat(1500);
    const [change, ...rest] = diffInvoice({ notes: `${long} 100 USD` }, { notes: `${long} 900 USD` });
    expect(rest).toEqual([]);
    expect(change.oldValue).toMatch(/^….*100 USD$/);
    expect(change.newValue).toMatch(/^….*900 USD$/);
  });

  it("ro'yxatda yo'q maydon, shartnoma ID, inglizcha nom va qo'shimcha ustunlar yoziladi; kalit tartibi va bo'sh qiymat o'zgarish emas", () => {
    const prev = { contractId: 1, additionalInfo: { customFields: [{ id: '1', label: 'a', value: 'b' }] }, items: [{ ...ITEM, nameEn: 'Apple', customFields: { k: '1' } }] };
    expect(diffInvoice(prev, { contractId: 1, additionalInfo: { customFields: [{ value: 'b', label: 'a', id: '1' }], tax: 0, boshqa: {}, changeLog: [1] }, items: prev.items })).toEqual([]);
    expect(diffInvoice(prev, { contractId: 2, additionalInfo: { yashirin: 'q' }, items: [{ ...ITEM, nameEn: 'Pear', customFields: { k: '2' } }] }).map((c) => c.fieldLabel)).toEqual([
      'Shartnoma (ID)', 'Boshqa maydon: yashirin', 'Tovar 1 — Inglizcha nomi', "Tovar 1 — Qo'shimcha ustunlar",
    ]);
  });
});

it("dastur qisqartirgan standart ustun nomi o'zgarish emas, xodim yozgan nom esa o'zgarish", () => {
  const saved = { additionalInfo: { columnLabels: { tnved: 'Код ТН ВЭД', name: 'Наименование товара', net: 'Нетто' } } };
  const labels = { tnved: 'ТН ВЭД', name: 'Наименование', net: 'Нетто' };
  expect(diffInvoice(saved, { additionalInfo: { columnLabels: labels } })).toEqual([]);
  expect(diffInvoice(saved, { additionalInfo: { columnLabels: { ...labels, name: 'Товар' } } }).map((c) => c.fieldLabel)).toEqual(['Ustun nomlari']);
});

describe('appendInvoiceChanges', () => {
  const at = new Date('2026-12-26T09:05:00Z');
  const change = (oldValue: string, newValue: string) => [{ fieldLabel: 'Narx', oldValue, newValue }];

  it("eski yozuvlar saqlanadi, avto-saqlashning ketma-ket tahriri bitta yozuvga yig'iladi", () => {
    const first = appendInvoiceChanges([{ eski: 1 }], change('1', '2'), ALI, at);
    expect(first).toEqual([{ eski: 1 }, { fieldLabel: 'Narx', oldValue: '1', newValue: '2', changedAt: '26.12.2026 14:05', at: at.toISOString(), by: 'Ali', userId: 7 }]);
    expect(appendInvoiceChanges(first, change('2', '25'), ALI, new Date(at.getTime() + 60_000))).toMatchObject([{ eski: 1 }, { oldValue: '1', newValue: '25' }]);
  });

  it("ko'p yozuv eskisini siqib chiqarmaydi", () => {
    const many = Array.from({ length: 3000 }, (_, i) => ({ fieldLabel: `f${i}`, oldValue: '1', newValue: '2' }));
    const log = appendInvoiceChanges([{ eski: 1 }], many, ALI, at);
    expect(log[0]).toEqual({ eski: 1 });
    expect(log).toHaveLength(302);
    expect(log[301]).toMatchObject({ fieldLabel: "Boshqa o'zgarishlar", newValue: expect.stringContaining('yana 2700 ta') });
  });

  it("brauzer yuborgan kalit haqiqiy maydon nomini ololmaydi", () => {
    expect(diffInvoice({}, { additionalInfo: { 'Jami summa': '5' } })[0].fieldLabel).toBe('Boshqa maydon: Jami summa');
  });

  it("boshqa xodim, uzoq vaqt yoki asliga qaytarish alohida yozuv bo'ladi", () => {
    const first = appendInvoiceChanges([], change('1', '2'), ALI, at);
    expect(appendInvoiceChanges(first, change('2', '3'), { id: 8, name: 'Vali' }, at)).toHaveLength(2);
    expect(appendInvoiceChanges(first, change('2', '3'), ALI, new Date(at.getTime() + 3_600_000))).toHaveLength(2);
    expect(appendInvoiceChanges(first, change('2', '1'), ALI, at)).toHaveLength(2);
  });
});
