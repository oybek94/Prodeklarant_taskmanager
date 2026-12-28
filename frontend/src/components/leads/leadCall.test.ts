import { expect, it } from 'vitest';
import { callLabel } from './leadCall';

it("keyingi qo'ng'iroq yozuvi", () => {
  const now = new Date(2026, 11, 26, 12, 0);
  const label = (...d: [number, number, number, number, number]) => callLabel(new Date(...d).toISOString(), now);
  expect(label(2026, 11, 24, 23, 0)).toEqual({ text: '2 kun kechikdi', late: true });
  expect(label(2026, 11, 26, 9, 5)).toEqual({ text: "Bugun, 09:05, vaqti o'tdi", late: true });
  expect(label(2026, 11, 26, 15, 0)).toEqual({ text: 'Bugun, 15:00', late: false });
  expect(label(2026, 11, 27, 1, 0)).toEqual({ text: 'Ertaga, 01:00', late: false });
  expect(label(2026, 11, 31, 11, 0)).toEqual({ text: '31.12, 11:00', late: false });
  expect(label(2027, 0, 5, 11, 0)).toEqual({ text: '05.01.2027, 11:00', late: false });
});
