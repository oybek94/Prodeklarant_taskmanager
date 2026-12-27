import { describe, expect, it } from 'vitest';
import { getCsgoRank, isRankPromotion } from './csgoRanks';

describe('isRankPromotion', () => {
  it("faqat unvon ko'tarilganda tabriklanadi", () => {
    expect(isRankPromotion('Silver I', 'Silver II')).toBe(true);
    expect(isRankPromotion('Silver Elite Master', 'Gold Nova I')).toBe(true);
  });
  it("mavsum yangilanib unvon tushsa, o'zgarmasa yoki eski nom noma'lum bo'lsa — yo'q", () => {
    expect(isRankPromotion('The Global Elite', 'Silver I')).toBe(false);
    expect(isRankPromotion('Silver I', 'Silver I')).toBe(false);
    expect(isRankPromotion('Eski unvon', 'Silver II')).toBe(false);
  });
  it('XP bo‘yicha har bir unvon tartib ro‘yxatida bor', () => {
    const titles = [0, 50, 100, 150, 250, 400, 600, 800, 1100, 1500, 2000, 2600, 3300, 4200, 5200, 6500, 8000, 10000].map((xp) => getCsgoRank(xp).title);
    for (let i = 1; i < titles.length; i++) expect(isRankPromotion(titles[i - 1], titles[i]), titles[i]).toBe(true);
  });
});
