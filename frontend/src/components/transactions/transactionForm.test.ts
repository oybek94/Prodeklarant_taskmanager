import { describe, expect, it } from 'vitest';
import { buildPayload, emptyForm, formErrors, formOf, type TransactionFormData } from './transactionForm';
import type { Transaction } from './types';

const form = (over: Partial<TransactionFormData> = {}): TransactionFormData => ({ ...emptyForm(true), amount: '1 250 000', paymentMethod: 'CARD', comment: " 2-to'lov ", date: '2026-09-26', clientId: 3, ...over });
const saved: Transaction = { id: 1, type: 'INCOME', amount: '1250000.50', currency: 'UZS', paymentMethod: 'CASH', comment: 'Avans', date: '2026-12-20T09:30:00.000Z', client: { id: 5, name: 'Alfa' } };

describe('xatolar', () => {
  it('hammasi birdan aytiladi', () => {
    expect(formErrors(form({ amount: '', date: '', clientId: 0 }), true)).toEqual({ amount: 'Summani yozing', date: 'Sanani tanlang', clientId: 'Mijozni tanlang' });
    expect(formErrors(form({ amount: '0', type: 'EXPENSE', expenseCategory: '  ' }), true)).toEqual({ amount: 'Summani yozing', expenseCategory: 'Kategoriyani tanlang yoki yozing' });
    expect(formErrors(form({ type: 'SALARY' }), true)).toEqual({ workerId: 'Xodimni tanlang' });
    expect(formErrors(form(), true)).toEqual({});
  });
  it('xodim kelajakdagi sanaga yozmaydi, admin yozadi', () => {
    const tomorrow = form({ type: 'SALARY', workerId: '7', date: '2026-09-27' });
    expect(formErrors(tomorrow, false, '2026-09-26').date).toBe("Kelajakdagi sanaga yozib bo'lmaydi");
    expect(formErrors(tomorrow, true, '2026-09-26')).toEqual({});
  });
});

describe('yuboriladigan yozuv', () => {
  it("tegilmagan summa, tiyin va soat o'z holicha qaytadi", () => {
    expect(buildPayload({ ...formOf(saved), comment: 'Yangi izoh' }, true, 1, saved)).toEqual({ type: 'INCOME', amount: 1250000.5, currency: 'UZS', paymentMethod: 'CASH', comment: 'Yangi izoh', date: '2026-12-20T09:30:00.000Z', clientId: 5 });
    expect(buildPayload({ ...formOf(saved), date: '2026-12-21' }, true, 1, saved).date).toBe('2026-12-21');
  });
  it("faqat shu turga tegishli maydonlar ketadi", () => {
    expect(buildPayload(form({ virtualCardId: '2' }), true, 1)).toEqual({ type: 'INCOME', amount: 1250000, currency: 'UZS', paymentMethod: 'CARD', comment: "2-to'lov", date: '2026-09-26', clientId: 3 });
    expect(buildPayload(form({ type: 'EXPENSE', expenseCategory: ' Ofis ', virtualCardId: '3', paymentMethod: '' }), true, 1)).toEqual({ type: 'EXPENSE', amount: 1250000, currency: 'UZS', comment: "2-to'lov", date: '2026-09-26', expenseCategory: 'Ofis', virtualCardId: 3 });
    expect(buildPayload(form({ type: 'SALARY', workerId: '8', salarySource: 'MEDAL_BONUS' }), true, 1)).toMatchObject({ workerId: 8, salarySource: 'MEDAL_BONUS' });
  });
  it("xodim har doim o'z ish haqini yozadi", () => {
    expect(buildPayload(form({ type: 'INCOME', virtualCardId: '2' }), false, 7)).toEqual({ type: 'SALARY', amount: 1250000, currency: 'UZS', paymentMethod: 'CARD', comment: "2-to'lov", date: '2026-09-26', workerId: 7 });
  });
});
