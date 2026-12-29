import { beforeEach, describe, expect, it, vi } from 'vitest';

const findMany = vi.hoisted(() => vi.fn());
vi.mock('../prisma', () => ({ prisma: { userMedal: { findMany } } }));

import { medalXpByUser } from '../services/medal-xp';

const uzt = (iso: string) => new Date(`${iso}+05:00`);

beforeEach(() => {
  findMany.mockReset().mockResolvedValue([
    { userId: 2, period: '2026', xpBonus: 1000, awardedAt: uzt('2027-01-01T00:20:00') },
    { userId: 2, period: '2026-Q4', xpBonus: 300, awardedAt: uzt('2027-01-01T00:15:00') },
    { userId: 2, period: '2027-01', xpBonus: 100, awardedAt: uzt('2027-02-01T00:10:00') },
    { userId: 3, period: '2027-W1', xpBonus: 20, awardedAt: uzt('2027-01-11T00:05:00') },
  ]);
});

describe('medalXpByUser', () => {
  it("o'tgan yil medallarining XP si yangi yilga o'tmaydi", async () => {
    const xp = await medalXpByUser(uzt('2027-01-01T00:00:00'), uzt('2027-03-01T00:00:00'));
    expect(Object.fromEntries(xp)).toEqual({ 2: 100, 3: 20 });
  });

  it("1-maydan boshlangan mavsumda o'sha medallar sanaladi", async () => {
    const xp = await medalXpByUser(uzt('2026-05-01T00:00:00'), uzt('2027-01-01T23:59:59.999'));
    expect(xp.get(2)).toBe(1300);
  });

  it('bitta xodim so\'ralsa faqat uning medallari yuklanadi', async () => {
    await medalXpByUser(uzt('2027-01-01T00:00:00'), uzt('2027-03-01T00:00:00'), 2);
    expect(findMany.mock.lastCall?.[0].where).toMatchObject({ userId: 2 });
  });
});
