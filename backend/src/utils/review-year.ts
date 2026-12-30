import { tashkentDate, tashkentParts } from './tashkent-time';

/** Yil yakuni qaysi yil haqida: dekabrda shu yil (direktor rahmat yozib turadi), qolgan oylarda tugagan yil */
export function reviewYear(now: Date): number {
  const { year, month } = tashkentParts(now);
  return month === 11 ? year : year - 1;
}

/** Xodimga ochiladigan payt: 1-yanvar 08:00. Yillik medallar shu kecha 00:20 da beriladi (cron.ts) */
export const reviewOpensAt = (year: number): Date => tashkentDate(year + 1, 0, 1, 8);
export const isReviewOpen = (year: number, now: Date): boolean => now >= reviewOpensAt(year);

export function yearRange(year: number): { gte: Date; lte: Date } {
  return { gte: tashkentDate(year, 0, 1), lte: new Date(tashkentDate(year + 1, 0, 1).getTime() - 1) };
}
