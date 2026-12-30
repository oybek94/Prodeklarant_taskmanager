import { tashkentDate, tashkentParts } from './tashkent-time';

/** Yil yakuni qaysi yil haqida: dekabrda shu yil (direktor rahmat yozib turadi), qolgan oylarda tugagan yil */
export function reviewYear(now: Date): number {
  const { year, month } = tashkentParts(now);
  return month === 11 ? year : year - 1;
}

/** Direktor yil yakunini shu kundan boshlay oladi: ertaroq bosilsa dekabr medallari yarim oylik ish bo'yicha ketardi */
export const reviewStartsAt = (year: number): Date => tashkentDate(year, 11, 25);

export function yearRange(year: number): { gte: Date; lte: Date } {
  return { gte: tashkentDate(year, 0, 1), lte: new Date(tashkentDate(year + 1, 0, 1).getTime() - 1) };
}
