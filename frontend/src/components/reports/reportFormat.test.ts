import { expect, it } from 'vitest';
import { monthShort, monthTitle, shiftMonth, shortSom } from './reportFormat';

it('oylarni surish yil chegarasidan o\'tadi', () => {
  expect(shiftMonth('2026-12', 1)).toBe('2027-01');
  expect(shiftMonth('2026-01', -1)).toBe('2025-12');
  expect(monthTitle('2026-12')).toBe('Dekabr 2026');
  expect(['2026-06', '2026-07', '2026-12'].map(monthShort)).toEqual(['Iyun', 'Iyul', 'Dek']);
});

it('summa qisqa yoziladi', () => {
  expect([32_512_000, -7_340_000, 999_950_000, 1_254_000_000, 450_000, 999_999, 120, 0].map(shortSom))
    .toEqual(['32,5 mln', '−7,3 mln', '1,00 mlrd', '1,25 mlrd', '450 ming', '1,0 mln', '120', '0']);
});
