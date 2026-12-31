import { describe, expect, it } from 'vitest';
import { lastFinishedPeriod, MEDAL_ROUNDS, medalEarnedAt, medalPeriodAt } from '../utils/medal-period';

/** Toshkent vaqti bilan yozilgan lahza */
const uzt = (iso: string) => new Date(`${iso}+05:00`);

describe('medalPeriodAt', () => {
  it('hafta dushanbadan yakshanbagacha, Toshkent vaqti bilan', () => {
    expect(medalPeriodAt('WEEKLY', uzt('2026-12-23T12:00:00'))).toEqual({
      key: '2026-W52', start: uzt('2026-12-21T00:00:00'), end: uzt('2026-12-27T23:59:59.999'),
    });
  });

  it("yil chegarasidagi hafta payshanbasi turgan yilga yoziladi", () => {
    expect(medalPeriodAt('WEEKLY', uzt('2027-01-02T12:00:00')).key).toBe('2026-W53');
    // Dushanba 2029-yilda, lekin bu 2030-yilning 1-haftasi (oldin "2029-W1" chiqardi)
    expect(medalPeriodAt('WEEKLY', uzt('2029-12-31T12:00:00')).key).toBe('2030-W1');
  });

  it("yil bazadagi mavsum kabi 1-maydan 31-dekabrgacha", () => {
    expect(medalPeriodAt('YEARLY', uzt('2026-12-29T12:00:00'))).toEqual({
      key: '2026', start: uzt('2026-05-01T00:00:00'), end: uzt('2026-12-31T23:59:59.999'),
    });
  });
});

describe('lastFinishedPeriod', () => {
  it('cron ishga tushgan paytda tugagan davrni beradi', () => {
    expect(lastFinishedPeriod('WEEKLY', uzt('2026-12-28T00:05:00')).key).toBe('2026-W52');
    expect(lastFinishedPeriod('MONTHLY', uzt('2027-01-01T00:10:00'))).toEqual({
      key: '2026-12', start: uzt('2026-12-01T00:00:00'), end: uzt('2026-12-31T23:59:59.999'),
    });
    expect(lastFinishedPeriod('YEARLY', uzt('2027-01-01T00:20:00')).key).toBe('2026');
  });

  it('davr hali tugamagan bo\'lsa oldingisini beradi', () => {
    expect(lastFinishedPeriod('WEEKLY', uzt('2026-12-30T12:00:00')).key).toBe('2026-W52');
    expect(lastFinishedPeriod('YEARLY', uzt('2026-12-31T23:00:00')).key).toBe('2025');
  });
});

describe('medalEarnedAt', () => {
  it("medal tunda berilsa ham davri tugagan lahzaga tegishli", () => {
    const awardedAt = uzt('2027-01-01T00:20:00');
    for (const period of ['2026', '2026-Q4', '2026-12']) {
      expect(medalEarnedAt({ period, awardedAt })).toEqual(uzt('2026-12-31T23:59:59.999'));
    }
    expect(medalEarnedAt({ period: '2026-W52', awardedAt: uzt('2026-12-28T00:05:00') })).toEqual(uzt('2026-12-27T23:59:59.999'));
    expect(medalEarnedAt({ period: '2030-W1', awardedAt: uzt('2030-01-07T00:05:00') })).toEqual(uzt('2030-01-06T23:59:59.999'));
  });

  it("choraklik medal endi berilmaydi, lekin eskisining davri o'qiladi", () => {
    expect(MEDAL_ROUNDS).toEqual(['WEEKLY', 'MONTHLY', 'YEARLY']);
    expect(medalEarnedAt({ period: '2026-Q3', awardedAt: uzt('2026-10-01T00:15:00') })).toEqual(uzt('2026-09-30T23:59:59.999'));
  });

  it("davr tugamay berilgan yoki davri noma'lum medal berilgan vaqtida qoladi", () => {
    const awardedAt = uzt('2026-12-10T12:00:00');
    expect(medalEarnedAt({ period: '2026-12', awardedAt })).toEqual(awardedAt);
    expect(medalEarnedAt({ period: 'bahor', awardedAt })).toEqual(awardedAt);
  });
});
