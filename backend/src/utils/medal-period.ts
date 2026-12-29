import { addDays, startOfTashkentMonth, startOfTashkentWeek, tashkentDate, tashkentParts } from './tashkent-time';

export const MEDAL_ROUNDS = ['WEEKLY', 'MONTHLY', 'QUARTERLY', 'YEARLY'] as const;
export type MedalRound = (typeof MEDAL_ROUNDS)[number];

export interface MedalPeriod {
  /** UserMedal.period: "2026-W52", "2026-12", "2026-Q4", "2026" */
  key: string;
  start: Date;
  end: Date;
}

const lastMomentBefore = (date: Date) => new Date(date.getTime() - 1);

/** Hafta payshanbasi qaysi yilda bo'lsa, o'sha yilga tegishli (ISO) */
function isoWeekKey(monday: Date): string {
  const thursday = addDays(monday, 3);
  const { year } = tashkentParts(thursday);
  const week = Math.floor((thursday.getTime() - tashkentDate(year, 0, 1).getTime()) / (7 * 24 * 60 * 60 * 1000)) + 1;
  return `${year}-W${week}`;
}

/** Berilgan lahza tushgan davr, Toshkent vaqti bilan */
export function medalPeriodAt(round: MedalRound, at: Date): MedalPeriod {
  const { year, month } = tashkentParts(at);
  if (round === 'WEEKLY') {
    const start = startOfTashkentWeek(at);
    return { key: isoWeekKey(start), start, end: lastMomentBefore(addDays(start, 7)) };
  }
  if (round === 'MONTHLY') {
    return {
      key: `${year}-${String(month + 1).padStart(2, '0')}`,
      start: startOfTashkentMonth(at),
      end: lastMomentBefore(tashkentDate(year, month + 1)),
    };
  }
  if (round === 'QUARTERLY') {
    const quarter = Math.floor(month / 3);
    return {
      key: `${year}-Q${quarter + 1}`,
      start: tashkentDate(year, quarter * 3),
      end: lastMomentBefore(tashkentDate(year, quarter * 3 + 3)),
    };
  }
  // Yil: Dashboard'dagi mavsum kabi 1-maydan boshlanadi, 31-dekabrda tugaydi
  return { key: `${year}`, start: tashkentDate(year, 4, 1), end: lastMomentBefore(tashkentDate(year + 1, 0)) };
}

/** Oxirgi to'liq tugagan davr: medal faqat shunga beriladi */
export function lastFinishedPeriod(round: MedalRound, now: Date): MedalPeriod {
  // Yilda davr boshi 1-may, shuning uchun oldingisi kalendar yil boshidan qidiriladi
  const start = round === 'YEARLY' ? tashkentDate(tashkentParts(now).year, 0) : medalPeriodAt(round, now).start;
  return medalPeriodAt(round, lastMomentBefore(start));
}

function periodEnd(key: string): Date | null {
  const [, year, week, quarter, month] = /^(\d{4})(?:-W(\d{1,2})|-Q([1-4])|-(\d{2}))?$/.exec(key) ?? [];
  if (!year) return null;
  const y = Number(year);
  // 4-yanvar doim 1-haftada bo'ladi
  if (week) return medalPeriodAt('WEEKLY', addDays(tashkentDate(y, 0, 4), (Number(week) - 1) * 7)).end;
  if (quarter) return medalPeriodAt('QUARTERLY', tashkentDate(y, Number(quarter) * 3 - 1)).end;
  if (month) return medalPeriodAt('MONTHLY', tashkentDate(y, Number(month) - 1)).end;
  return medalPeriodAt('YEARLY', tashkentDate(y, 11)).end;
}

/**
 * Medal qachon ishlab topilgan. Medallar davr tugagach, tunda beriladi: `awardedAt` bo'yicha sanalsa,
 * yil yulduzining XP si keyingi yilga yozilardi.
 */
export function medalEarnedAt({ period, awardedAt }: { period: string; awardedAt: Date }): Date {
  const end = periodEnd(period);
  return end && end < awardedAt ? end : awardedAt;
}
