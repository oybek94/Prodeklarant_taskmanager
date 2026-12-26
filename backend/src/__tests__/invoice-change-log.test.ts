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
      { fieldLabel: 'Tovar 2', oldValue: '—', newValue: "Qo'shildi: Nok" },
    ]);
    expect(diffInvoice(BASE, { ...BASE, items: [] })).toEqual([{ fieldLabel: 'Tovar 1', oldValue: 'Olma', newValue: "O'chirildi" }]);
  });
});

describe('appendInvoiceChanges', () => {
  const at = new Date('2026-12-26T09:05:00Z');
  const change = (oldValue: string, newValue: string) => [{ fieldLabel: 'Narx', oldValue, newValue }];

  it("eski yozuvlar saqlanadi, avto-saqlashning ketma-ket tahriri bitta yozuvga yig'iladi", () => {
    const first = appendInvoiceChanges([{ eski: 1 }], change('1', '2'), ALI, at);
    expect(first).toEqual([{ eski: 1 }, { fieldLabel: 'Narx', oldValue: '1', newValue: '2', changedAt: '26.12.2026 14:05', at: at.toISOString(), by: 'Ali', userId: 7 }]);
    expect(appendInvoiceChanges(first, change('2', '25'), ALI, new Date(at.getTime() + 60_000))).toMatchObject([{ eski: 1 }, { oldValue: '1', newValue: '25' }]);
  });

  it("boshqa xodim, uzoq vaqt yoki asliga qaytarish alohida yozuv bo'ladi", () => {
    const first = appendInvoiceChanges([], change('1', '2'), ALI, at);
    expect(appendInvoiceChanges(first, change('2', '3'), { id: 8, name: 'Vali' }, at)).toHaveLength(2);
    expect(appendInvoiceChanges(first, change('2', '3'), ALI, new Date(at.getTime() + 3_600_000))).toHaveLength(2);
    expect(appendInvoiceChanges(first, change('2', '1'), ALI, at)).toHaveLength(2);
  });
});
