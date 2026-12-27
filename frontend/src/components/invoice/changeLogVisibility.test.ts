import { describe, it, expect } from 'vitest';
import { changesAfterError } from './changeLogVisibility';

const entry = (changedAt?: string, at?: string) => ({ fieldLabel: 'Poddon', oldValue: '—', newValue: '300', changedAt, at });
// 27.12.2026 13:00:30 Toshkent
const ERRORS = [{ id: 2, createdAt: '2026-12-27T10:00:00.000Z' }, { id: 1, createdAt: '2026-12-27T08:00:30.000Z' }];

describe('changesAfterError', () => {
  it("xato qo'shilmagan invoysda (jumladan nusxa) hech narsa ko'rinmaydi", () => {
    const log = [entry('27.12.2026 13:30', '2026-12-27T08:30:00.000Z')];
    expect(changesAfterError(log, [])).toEqual([]);
    expect(changesAfterError(log, undefined)).toEqual([]);
    expect(changesAfterError(undefined, ERRORS)).toEqual([]);
  });

  it("faqat birinchi xatodan keyingi o'zgarishlar ko'rinadi", () => {
    const before = entry('27.12.2026 12:37', '2026-12-27T07:37:00.000Z');
    const after = entry('27.12.2026 13:30', '2026-12-27T08:30:00.000Z');
    expect(changesAfterError([before, after], ERRORS)).toEqual([after]);
  });

  it("xatodan oldin boshlanib keyin davom etgan (birlashtirilgan) yozuv ko'rinadi", () => {
    const merged = entry('27.12.2026 13:04', '2026-12-27T07:58:00.000Z');
    expect(changesAfterError([merged], ERRORS)).toEqual([merged]);
  });

  it("`at` siz eski yozuvlar faqat xatodan keyin yozilgan — ko'rinadi", () => {
    const old = entry('01.12.2026 10:00');
    expect(changesAfterError([old], ERRORS)).toEqual([old]);
  });
});
