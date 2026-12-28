import { describe, expect, it } from 'vitest';
import { amountText, counterpartyOf, dayKey, dayTitle, formatSom, paymentText, recordName, signedAmount, timeOf, typeLabel } from './format';
import type { Transaction } from './types';

const record = (over: Partial<Transaction> = {}): Transaction => ({ id: 1, type: 'INCOME', amount: '1250000', currency: 'UZS', date: '2026-12-28T00:00:00.000Z', client: { id: 5, name: 'Alfa' }, ...over });

it("formatSom: bo'shliq bilan, kasrsiz", () => {
  expect([1250000, '1250000.00', 999.6, 0, 'abc'].map(formatSom)).toEqual(['1 250 000', '1 250 000', '1 000', '0', '0']);
});

it("yozuv summasida tiyin yo'qolmaydi, dollar so'm bo'lib ko'rinmaydi", () => {
  expect(amountText(record({ amount: '1250000.50' }))).toBe('1 250 000,50');
  expect(amountText(record({ amount: 0.99 }))).toBe('0,99');
  expect(signedAmount(record({ amount: '500', currency: 'USD' }))).toBe('+500 USD');
  expect(signedAmount(record({ type: 'EXPENSE' }))).toBe('−1 250 000');
});

it("tur, kim yoki nima, to'lov", () => {
  expect(typeLabel(record({ type: 'SALARY', salarySource: 'MEDAL_BONUS' }))).toBe('Medal bonusi');
  expect(typeLabel(record({ type: 'SALARY', salarySource: null }))).toBe('Ish haqi');
  expect(counterpartyOf(record({ type: 'SALARY', worker: { id: 2, name: 'Ali' } }))).toBe('Ali');
  expect(counterpartyOf(record({ type: 'EXPENSE', expenseCategory: ' Transport ' }))).toBe('Transport');
  expect(counterpartyOf(record({ client: null }))).toBe('—');
  expect(paymentText(record({ paymentMethod: 'CARD', virtualCardId: 4 }))).toBe('Karta, Maosh kartam');
  expect(paymentText(record())).toBe('');
  expect(recordName(record())).toBe("Alfa, +1 250 000 so'm, 28.12.2026");
});

describe('kun', () => {
  const now = new Date('2026-12-28T06:00:00Z');
  it('Toshkent kuni: kechasi 01:00 dagi yozuv shu kunniki', () => {
    expect(dayKey('2026-12-27T20:00:00.000Z')).toBe('2026-12-28');
    expect(dayKey('2026-12-28T00:00:00.000Z')).toBe('2026-12-28');
  });
  it("forma saqlagan sananing soati yo'q, eski yozuvning haqiqiy soati chiqadi", () => {
    expect(timeOf('2026-12-28T00:00:00.000Z')).toBeNull();
    expect(timeOf('2026-12-27T19:00:00.000Z')).toBeNull();
    expect(timeOf('2026-12-28T09:30:00.000Z')).toBe('14:30');
  });
  it('sarlavha', () => {
    expect(['2026-12-28', '2026-12-27', '2026-12-26', '2025-08-02'].map((day) => dayTitle(day, now))).toEqual(['Bugun, 28-dekabr', 'Kecha, 27-dekabr', '26-dekabr, shanba', '2-avgust 2025, shanba']);
  });
});
