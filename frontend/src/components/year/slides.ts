import { formatCount } from '../../lib/formatCount';
import { MEDAL_DETAILS, type MedalType } from '../../types/medals';

/** GET /year-review/:id; ko'rsatishga arzimaydigan raqam serverdan null bo'lib keladi */
export interface YearReview {
  year: number;
  name: string;
  /** FURA: xodim bosqich yopgan vazifa. CALL: sotuvchining qo'ng'irog'i */
  unit: 'FURA' | 'CALL';
  thanks: string | null;
  since: string | null;
  total: number | null;
  details: number | null;
  months: number[] | null;
  bestMonth: { month: number; count: number } | null;
  bestDay: { date: string; count: number } | null;
  flawlessDays: number | null;
  foundErrors: number | null;
  wonClients: number | null;
  medals: { type: MedalType; count: number; period: string }[];
  team: number;
  goal: number | null;
  suggestedGoal: number | null;
  monthlyAverage: number | null;
}

export type Slide = 'intro' | 'thanks' | 'total' | 'bestMonth' | 'bestDay' | 'flawless' | 'found' | 'won' | 'medals' | 'team' | 'goal';

/** Shu xodimga chiqadigan istoriyalar: ko'rsatkichi yo'g'i umuman bo'lmaydi */
export function slidesOf(review: YearReview): Slide[] {
  const shown: [Slide, unknown][] = [
    ['intro', true],
    ['thanks', review.thanks],
    ['total', review.total],
    ['bestMonth', review.bestMonth && review.months],
    ['bestDay', review.bestDay],
    ['flawless', review.flawlessDays],
    ['found', review.foundErrors],
    ['won', review.wonClients],
    ['medals', review.medals.length],
    ['team', review.team],
    ['goal', true],
  ];
  return shown.filter(([, value]) => Boolean(value)).map(([slide]) => slide);
}

/** Rasmda va yozuvda bir xil: "sentabr", "oktabr" */
const MONTHS = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];
export const monthName = (month: number): string => MONTHS[month][0].toUpperCase() + MONTHS[month].slice(1);
/** "2026-11-14" → "14-noyabr" */
export const dayName = (key: string): string => `${Number(key.slice(8, 10))}-${MONTHS[Number(key.slice(5, 7)) - 1]}`;

const TASHKENT_MS = 5 * 3_600_000;
/** Hisob yanvardan keyin boshlangan bo'lsa qaysi kundan ekani; aks holda null */
export function countedSince(since: string | null): string | null {
  if (!since) return null;
  const key = new Date(Date.parse(since) + TASHKENT_MS).toISOString().slice(0, 10);
  return Number(key.slice(5, 7)) > 1 ? dayName(key) : null;
}

/** "2026-W41" → "41-hafta", "2026-10" → "Oktabr", "2026-Q4" → "4-chorak" */
export function medalPeriod(period: string): string {
  const [year, rest] = period.split('-');
  if (!rest) return `${year}-yil`;
  if (rest.startsWith('W')) return `${rest.slice(1)}-hafta`;
  if (rest.startsWith('Q')) return `${rest.slice(1)}-chorak`;
  return monthName(Number(rest) - 1);
}

export const medalCount = (review: YearReview): number => review.medals.reduce((sum, { count }) => sum + count, 0);

/** Direktorga rahmat yozishda eslatma: xodimning eng yaxshi natijalari */
export function highlights(review: YearReview): string[] {
  const { unit, bestMonth, bestDay, flawlessDays, foundErrors, wonClients } = review;
  const what = unit === 'CALL' ? "ta qo'ng'iroq" : 'ta fura';
  return [
    bestMonth && `${monthName(bestMonth.month)}da ${formatCount(bestMonth.count)} ${what}`,
    bestDay && `${dayName(bestDay.date)} kuni ${formatCount(bestDay.count)} ${what}`,
    flawlessDays && `${flawlessDays} kun ketma-ket xatosiz`,
    foundErrors && `Hamkasblarining ${foundErrors} ta xatosini topgan`,
    wonClients && `${wonClients} ta yangi mijoz`,
    review.medals.length > 0 && `${medalCount(review)} ta medal: ${review.medals.map(({ type }) => MEDAL_DETAILS[type].name).join(', ')}`,
  ].filter((text): text is string => Boolean(text));
}

/** Istoriya qancha turadi, ms: uzun rahmatni o'qib ulgurish kerak */
export const slideMs = (slide: Slide, review: YearReview): number =>
  slide === 'thanks' ? Math.max(8000, (review.thanks?.length ?? 0) * 65) : 6000;

/** Yil yakuni mavsumi (Toshkent vaqti): dekabr va yanvar. Qaysi yil haqida ekani; boshqa oylarda null */
export function reviewSeason(now: Date): number | null {
  const local = new Date(now.getTime() + TASHKENT_MS);
  const [year, month] = [local.getUTCFullYear(), local.getUTCMonth()];
  if (month === 11) return year;
  return month === 0 ? year - 1 : null;
}

/** "31-dekabr, 17:04" (Toshkent vaqti) */
export function openedText(iso: string): string {
  const local = new Date(Date.parse(iso) + TASHKENT_MS).toISOString();
  return `${dayName(local.slice(0, 10))}, ${local.slice(11, 16)}`;
}

const [NAVY, BLUE, AMBER, SKY, WHITE] = ['#062B52', '#004E98', '#FFCB57', '#D9E8F7', '#FFFFFF'];

/** Istoriya foni va undagi yozuv rangi (chiziqchalar ham shu rangda) */
export const SLIDE_COLORS: Record<Slide, { background: string; ink: string }> = {
  intro: { background: NAVY, ink: WHITE },
  thanks: { background: AMBER, ink: NAVY },
  total: { background: BLUE, ink: WHITE },
  bestMonth: { background: SKY, ink: NAVY },
  bestDay: { background: NAVY, ink: WHITE },
  flawless: { background: WHITE, ink: NAVY },
  found: { background: BLUE, ink: WHITE },
  won: { background: WHITE, ink: NAVY },
  medals: { background: SKY, ink: NAVY },
  team: { background: NAVY, ink: WHITE },
  goal: { background: AMBER, ink: NAVY },
};

/** Yuqoridagi doiracha ko'rilgan-ko'rilmaganini shu qurilmada eslab qoladi */
const seenKey = (year: number): string => `yearStorySeen:${year}`;
export const markStorySeen = (year: number): void => localStorage.setItem(seenKey(year), '1');
export const isStorySeen = (year: number): boolean => localStorage.getItem(seenKey(year)) !== null;
