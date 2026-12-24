import { describe, expect, it } from 'vitest';
import { formatDay, formatMoment, formatMoney, isZeroMoney } from './tgDebitorFormat';

describe('tgDebitorFormat', () => {
  it('summa guruhlanadi va aniqligi saqlanadi', () => {
    expect(formatMoney('192854.37')).toBe('192\u00a0854.37');
    expect(formatMoney('12345678901234567.89')).toBe('12\u00a0345\u00a0678\u00a0901\u00a0234\u00a0567.89');
    expect(formatMoney('-1000.00')).toBe('-1\u00a0000.00');
    expect(formatMoney('0.00')).toBe('0.00');
  });
  it('nol va sanalar', () => {
    expect([isZeroMoney('0.00'), isZeroMoney('0.01')]).toEqual([true, false]);
    expect([formatDay('2026-07-08'), formatDay(null)]).toEqual(['08.07.2026', '']);
    expect(formatMoment('2026-12-24T20:41:00.000Z')).toBe('25.12.2026 01:41');
  });
});
