/** Ism harflari shu soniyadan birma-bir chiqadi */
export const LETTER_FROM = 4.55;
export const LETTER_STEP = 0.075;

/** 10000000 → "10 000 000", qatorda bo'linmaydi */
export const spaced = (amount: number): string => String(Math.round(amount)).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0');

/** Medal davri "2026" bo'lsa yil, boshqa ko'rinishda (yoki eski bildirishnomada) null */
export const starYear = (period: string | undefined): string | null => (period && /^\d{4}$/.test(period) ? period : null);

/** Uzun ism ham bitta ekranga sig'sin: eng uzun so'zga qarab kichrayadi */
export function nameSize(name: string): string {
  const words = name.trim().split(/\s+/);
  const longest = Math.max(4, ...words.map((word) => word.length));
  const high = words.length > 1 && name.length > 16 ? 8 : 12.5;
  return `min(${high}cqh, ${Math.min(21, 132 / longest).toFixed(1)}cqw)`;
}
