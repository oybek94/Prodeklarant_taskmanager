import { describe, expect, it } from 'vitest';
import { findInvoiceProblem, getItemErrors } from './invoiceErrors';
import type { InvoiceItem } from './types';

const good = { name: 'Uzum', unit: 'кг', quantity: 10, packagesCount: 10, packageType: 'Коробка', tnvedCode: '0806', grossWeight: 110, netWeight: 100, unitPrice: 2, totalPrice: 200 } as InvoiceItem;
const errors = (patch: Partial<InvoiceItem>) => getItemErrors({ ...good, ...patch });

describe('getItemErrors — xato aynan qaysi katakda va nega', () => {
  it("to'g'ri qatorda xato yo'q", () => expect(getItemErrors(good)).toEqual({}));

  it("bo'sh maydonlar har biri o'z katagida aytiladi", () => {
    expect(errors({ tnvedCode: ' ', name: '', packageType: '', netWeight: 0, unitPrice: 0, totalPrice: 0 })).toEqual({
      tnved: 'Kodni kiriting', name: 'Nomini kiriting', package: 'Qadoqni tanlang', net: 'Nettoni kiriting', unitPrice: 'Narxni kiriting',
    });
  });

  it('netto va brutto: qadoqli tovarda netto kichik, Навалом da teng bo‘lishi mumkin', () => {
    expect(errors({ netWeight: 110 })).toEqual({ net: 'Brutto bilan teng bo‘lmasin' });
    expect(errors({ netWeight: 120 })).toEqual({ net: 'Bruttodan katta bo‘lmasin' });
    expect(errors({ packageType: 'НАВАЛОМ', netWeight: 110 })).toEqual({});
    expect(errors({ packageType: 'Навалом', netWeight: 111 })).toEqual({ net: 'Bruttodan katta bo‘lmasin' });
    expect(errors({ grossWeight: undefined })).toEqual({ gross: 'Bruttoni kiriting' });
    expect(errors({ grossWeight: undefined, netWeight: undefined })).toEqual({ gross: 'Bruttoni kiriting', net: 'Nettoni kiriting' });
  });

  it("jami 0 bo'lsa, sababi bo'lgan katak ko'rsatiladi", () => {
    expect(errors({ unit: 'шт.', totalPrice: 0 })).toEqual({ shtCount: 'Donasini kiriting' });
    expect(errors({ unit: 'кор.', packagesCount: 0, totalPrice: 0 })).toEqual({ packagesCount: 'Sonini kiriting' });
    expect(errors({ unitPrice: 0.00001, totalPrice: 0 })).toEqual({ unitPrice: 'Jami 0 chiqyapti' });
  });
});

describe('findInvoiceProblem — birinchi xato', () => {
  const base = { invoiceNumber: '12', numberWarning: null, date: '2026-01-05', originalDate: null, items: [good] };
  it("hammasi to'g'ri bo'lsa null", () => expect(findInvoiceProblem(base)).toBeNull());
  it('avval raqam va sana, keyin qatorlar', () => {
    const items = [good, { ...good, name: '' }];
    expect(findInvoiceProblem({ ...base, invoiceNumber: ' ', items })).toEqual({ message: 'Raqamni kiriting' });
    expect(findInvoiceProblem({ ...base, numberWarning: 'Bu raqam band', items })).toEqual({ message: 'Bu raqam band' });
    expect(findInvoiceProblem({ ...base, date: '', items })).toEqual({ message: 'Sanani kiriting' });
    expect(findInvoiceProblem({ ...base, date: '2999-01-01', items })).toEqual({ message: 'Bugundan keyingi sana bo‘lmaydi' });
    expect(findInvoiceProblem({ ...base, items })).toEqual({ message: 'Nomini kiriting', row: 1, column: 'name' });
    // Kursor jadvaldagi tartibda: avval brutto, keyin netto
    expect(findInvoiceProblem({ ...base, items: [{ ...good, grossWeight: 0, netWeight: 0 }] })).toMatchObject({ column: 'gross' });
    expect(findInvoiceProblem({ ...base, items: [] })).toEqual({ message: "Kamida bitta tovar qo'shing" });
  });
});
