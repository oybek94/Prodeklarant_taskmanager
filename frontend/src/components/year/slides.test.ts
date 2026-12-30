import { describe, expect, it } from 'vitest';
import { buildWall, digitPair, gridCols } from './blocks';
import { countedSince, dayName, highlights, medalPeriod, reviewSeason, slideMs, slidesOf, type YearReview } from './slides';

const full: YearReview = {
  year: 2026, open: true, name: 'Ali', unit: 'FURA', thanks: 'Rahmat!', since: '2026-01-05T06:00:00.000Z', total: 412, details: 1280,
  months: [20, 25, 30, 35, 30, 28, 32, 36, 40, 61, 45, 30], bestMonth: { month: 9, count: 61 }, bestDay: { date: '2026-11-14', count: 9 },
  flawlessDays: 47, foundErrors: 12, wonClients: null, medals: [{ type: 'SHIELD', count: 2, period: '2026-W45' }], team: 3900, goal: null, suggestedGoal: 450, monthlyAverage: 34,
};
const fresh: YearReview = { ...full, thanks: null, since: null, total: null, details: null, months: null, bestMonth: null, bestDay: null, flawlessDays: null, foundErrors: null, medals: [], suggestedGoal: null, monthlyAverage: null };

describe('qaysi istoriyalar chiqadi', () => {
  it("hammasi bor xodimda tartib bilan", () => expect(slidesOf(full)).toEqual(['intro', 'thanks', 'total', 'bestMonth', 'bestDay', 'flawless', 'found', 'medals', 'team', 'goal']));
  it("raqami yo'q xodimda bo'sh istoriya chiqmaydi", () => expect(slidesOf(fresh)).toEqual(['intro', 'team', 'goal']));
  it('sotuvchida yangi mijozlar bor', () => expect(slidesOf({ ...full, unit: 'CALL', flawlessDays: null, wonClients: 10 })).toContain('won'));
  it("uzun rahmat o'qib ulguriladigan vaqt turadi", () => {
    expect(slideMs('total', full)).toBe(6000);
    expect(slideMs('thanks', full)).toBe(8000);
    expect(slideMs('thanks', { ...full, thanks: 'a'.repeat(500) })).toBe(32500);
  });
});

describe('yozuvlar', () => {
  it('kun, medal davri va hisob boshi', () => {
    expect(dayName('2026-11-14')).toBe('14-noyabr');
    expect(['2026-W41', '2026-10', '2026-Q4', '2026'].map(medalPeriod)).toEqual(['41-hafta', 'Oktabr', '4-chorak', '2026-yil']);
    expect(countedSince(full.since)).toBeNull();
    expect(countedSince('2026-08-31T20:00:00.000Z')).toBe('1-sentabr'); // Toshkentda ertasi kun
  });
  it('direktorga eslatmalar faqat bor natijalardan', () => {
    expect(highlights(full).slice(0, 3)).toEqual(['Oktabrda 61 ta fura', '14-noyabr kuni 9 ta fura', '47 kun ketma-ket xatosiz']);
    expect(highlights(fresh)).toEqual([]);
  });
});

it('mavsum: dekabrda tayyorlash, 1-yanvar 08:00 dan 31-yanvargacha ochiq', () => {
  const at = (iso: string) => reviewSeason(new Date(iso));
  expect(at('2026-11-30T18:59:00Z')).toBeNull();
  expect(at('2026-12-30T10:00:00Z')).toEqual({ year: 2026, open: false });
  expect(at('2027-01-01T02:59:00Z')).toEqual({ year: 2026, open: false });
  expect(at('2027-01-01T03:00:00Z')).toEqual({ year: 2026, open: true });
  expect(at('2027-01-31T19:00:00Z')).toBeNull();
});

describe('konteynerlar', () => {
  const blocks = (paths: string[]) => paths.join('').split('M').length - 1;
  it.each([10, 412, 3900])('%i ta blok chiziladi va joyiga sig‘adi', (count) => {
    const wall = buildWall(count, { width: 350, maxHeight: 420, aspect: 1.55, minCols: 8, tones: 5 });
    expect(blocks(wall.paths)).toBe(count);
    expect(wall.height).toBeLessThanOrEqual(420);
  });
  it("bo'sh oyda ham xato bermaydi", () => expect(buildWall(0, { width: 24, maxHeight: Infinity, aspect: 0.9, minCols: 2, tones: 3 }).height).toBe(0));
  it('ustunlar soni kam bo‘lganda pastki chegarada qoladi', () => expect([gridCols(3, 7, 0.85), gridCols(200, 7, 0.85)]).toEqual([7, 14]));
  it('ikki raqam 9 ustun × 7 qator', () => expect(digitPair('26')).toHaveLength(63));
});
