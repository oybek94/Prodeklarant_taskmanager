import type { MedalType, Prisma, Role } from '@prisma/client';
import { prisma } from '../prisma';
import { medalEarnedAt } from '../utils/medal-period';
import { isReviewOpen, yearRange } from '../utils/review-year';
import { tashkentDateKey, tashkentParts } from '../utils/tashkent-time';

/** Fura: xodim kamida bitta bosqichini yopgan vazifa (medallardagi ta'rif). Sotuvchining ishi esa qo'ng'iroq */
export type ReviewUnit = 'FURA' | 'CALL';
export const unitOf = (role: Role): ReviewUnit => (role === 'SELLER' ? 'CALL' : 'FURA');

/** Bundan kam natija ko'rsatilmaydi: istoriya xursand qilishi kerak */
const MIN_TOTAL = 10;
const MIN_BEST_DAY = 3;
const MIN_FLAWLESS_DAYS = 7;
const MIN_FOUND_ERRORS = 3;

const DAY_MS = 24 * 60 * 60 * 1000;
const GOAL_GROWTH = 1.1;
/** Yaqinda kelgan xodimning sur'ati butun yilga ko'paytirilganda shishib ketmasin */
const MIN_PACE_DAYS = 90;

export interface ReviewMedal { type: MedalType; count: number; period: string }
export interface YearReviewData {
  year: number;
  open: boolean;
  name: string;
  unit: ReviewUnit;
  thanks: string | null;
  /** Birinchi yozuv; natija kam bo'lsa quyidagilarning hammasi null */
  since: Date | null;
  total: number | null;
  /** Fura uchun yopilgan jarayonlar, qo'ng'iroq uchun gaplashilgan lidlar */
  details: number | null;
  months: number[] | null;
  bestMonth: { month: number; count: number } | null;
  bestDay: { date: string; count: number } | null;
  flawlessDays: number | null;
  foundErrors: number | null;
  wonClients: number | null;
  medals: ReviewMedal[];
  team: number;
  goal: number | null;
  suggestedGoal: number | null;
  monthlyAverage: number | null;
}

/** Bitta ish: bir fura ikki kunda yopilsa ham jamida bir marta sanaladi */
interface WorkEvent { key: number; at: Date }

const countDistinct = (events: WorkEvent[], groupOf: (at: Date) => string): Map<string, number> => {
  const groups = new Map<string, Set<number>>();
  for (const { key, at } of events) {
    const group = groupOf(at);
    if (!groups.has(group)) groups.set(group, new Set());
    groups.get(group)!.add(key);
  }
  return new Map([...groups].map(([group, keys]) => [group, keys.size]));
};

/** Eng kattasi; teng bo'lsa oxirgisi: yaqindagisi yaxshiroq esda qoladi */
const top = (counts: Map<string, number>): [string, number] | null =>
  [...counts].sort(([a, x], [b, y]) => y - x || b.localeCompare(a))[0] ?? null;

/** Toshkent kunining tartib raqami */
const dayNumber = (date: Date): number => Date.parse(tashkentDateKey(date)) / DAY_MS;

/** Birinchi ish kunidan oxirgi kungacha xatosiz o'tgan eng ko'p kun */
export function longestFlawless(first: Date, last: Date, errors: Date[]): number {
  const [from, to] = [dayNumber(first), dayNumber(last)];
  const marks = [...new Set(errors.map(dayNumber))].filter((day) => day >= from && day <= to).sort((a, b) => a - b);
  const edges = [from - 1, ...marks, to + 1];
  return Math.max(...edges.slice(1).map((day, i) => day - edges[i] - 1));
}

const paceDays = (first: Date, last: Date): number => Math.max(MIN_PACE_DAYS, dayNumber(last) - dayNumber(first) + 1);

/** Shu yilgi sur'at + 10%, to'liq yilga hisoblangan */
export function suggestGoal(done: number, first: Date, last: Date): number {
  const target = (done / paceDays(first, last)) * 365 * GOAL_GROWTH;
  return target >= 50 ? Math.round(target / 10) * 10 : Math.max(1, Math.ceil(target));
}

type DateRange = { gte: Date; lte: Date };
const doneStages = (range: DateRange): Prisma.TaskStageWhereInput => ({ status: 'TAYYOR', completedAt: range });

/** Shu davrda mijozga aylangan va shundayligicha qolgan lidlar: oxirgi bosqich o'zgarishi davr ichida */
const wonClientsWhere = (userId: number, range: DateRange): Prisma.LeadWhereInput => ({
  assignedToId: userId,
  stage: 'CLOSED_WON',
  activities: { some: { type: 'stage_change', createdAt: range }, none: { type: 'stage_change', createdAt: { gt: range.lte } } },
});

async function loadWork(userId: number, unit: ReviewUnit, range: DateRange): Promise<{ events: WorkEvent[]; details: number }> {
  if (unit === 'CALL') {
    const calls = await prisma.leadActivity.findMany({ where: { userId, type: 'call', createdAt: range }, select: { id: true, leadId: true, createdAt: true } });
    return { events: calls.map(({ id, createdAt }) => ({ key: id, at: createdAt })), details: new Set(calls.map(({ leadId }) => leadId)).size };
  }
  const stages = await prisma.taskStage.findMany({ where: { ...doneStages(range), assignedToId: userId }, select: { taskId: true, completedAt: true } });
  return { events: stages.flatMap(({ taskId, completedAt }) => (completedAt ? [{ key: taskId, at: completedAt }] : [])), details: stages.length };
}

async function loadMedals(userId: number, range: DateRange): Promise<ReviewMedal[]> {
  // Yuqori chegara yo'q: yil medallari 1-yanvar kechasi beriladi, lekin o'tgan yilniki
  const medals = await prisma.userMedal.findMany({ where: { userId, awardedAt: { gte: range.gte } }, orderBy: [{ xpBonus: 'desc' }, { awardedAt: 'desc' }] });
  const byType = new Map<MedalType, ReviewMedal>();
  for (const medal of medals) {
    const earned = medalEarnedAt(medal);
    if (earned < range.gte || earned > range.lte) continue;
    const seen = byType.get(medal.medalType);
    if (seen) seen.count += 1; else byType.set(medal.medalType, { type: medal.medalType, count: 1, period: medal.period });
  }
  return [...byType.values()];
}

export async function getYearReview(user: { id: number; name: string; role: Role }, year: number, now = new Date()): Promise<YearReviewData> {
  const range = yearRange(year);
  const unit = unitOf(user.role);
  const [saved, { events, details }, medals, team, errors, foundErrors, wonClients] = await Promise.all([
    prisma.yearReview.findUnique({ where: { userId_year: { userId: user.id, year } } }),
    loadWork(user.id, unit, range),
    loadMedals(user.id, range),
    prisma.task.count({ where: { stages: { some: doneStages(range) } } }),
    // Medallardagi qoida: admin 0 ball qo'ygani xato emas, hali baholanmagani sanaladi
    prisma.taskError.findMany({ where: { workerId: user.id, date: range, OR: [{ adminRating: null }, { adminRating: { gt: 0 } }] }, select: { date: true } }),
    prisma.taskError.count({ where: { createdById: user.id, workerId: { not: user.id }, adminRating: { gt: 0 }, date: range } }),
    unit === 'CALL' ? prisma.lead.count({ where: wonClientsWhere(user.id, range) }) : null,
  ]);

  const base = { year, open: isReviewOpen(year, now), name: user.name, unit, thanks: saved?.thanks ?? null, medals, team, goal: saved?.goal ?? null };
  const total = new Set(events.map(({ key }) => key)).size;
  if (total < MIN_TOTAL) {
    return { ...base, since: null, total: null, details: null, months: null, bestMonth: null, bestDay: null, flawlessDays: null, foundErrors: null, wonClients: wonClients || null, suggestedGoal: null, monthlyAverage: null };
  }

  const first = events.reduce((min, { at }) => (at < min ? at : min), events[0].at);
  const last = now < range.lte ? now : range.lte;
  const byMonth = countDistinct(events, (at) => String(tashkentParts(at).month).padStart(2, '0'));
  const bestMonth = byMonth.size > 1 ? top(byMonth) : null;
  const bestDay = top(countDistinct(events, tashkentDateKey));
  const flawless = unit === 'FURA' ? longestFlawless(first, last, errors.map(({ date }) => date)) : 0;
  const goalBase = unit === 'CALL' ? wonClients ?? 0 : total;

  return {
    ...base,
    since: first,
    total,
    details,
    months: Array.from({ length: 12 }, (_, month) => byMonth.get(String(month).padStart(2, '0')) ?? 0),
    bestMonth: bestMonth && { month: Number(bestMonth[0]), count: bestMonth[1] },
    bestDay: bestDay && bestDay[1] >= MIN_BEST_DAY ? { date: bestDay[0], count: bestDay[1] } : null,
    flawlessDays: flawless >= MIN_FLAWLESS_DAYS ? flawless : null,
    foundErrors: foundErrors >= MIN_FOUND_ERRORS ? foundErrors : null,
    wonClients: wonClients || null,
    suggestedGoal: goalBase > 0 ? suggestGoal(goalBase, first, last) : null,
    monthlyAverage: goalBase > 0 ? Math.round((goalBase / paceDays(first, last)) * (365 / 12)) : null,
  };
}

/** Istoriya kimlarga chiqadi: faol xodimlar, direktorlardan tashqari */
export const reviewStaff = { active: true, role: { not: 'ADMIN' } } satisfies Prisma.UserWhereInput;

/** Direktor ro'yxati: kimga rahmat yozilgan, kim maqsad qo'ygan */
export async function getReviewList(year: number) {
  const range = yearRange(year);
  const [users, saved, pairs, calls] = await Promise.all([
    prisma.user.findMany({ where: reviewStaff, select: { id: true, name: true, role: true }, orderBy: { name: 'asc' } }),
    prisma.yearReview.findMany({ where: { year } }),
    prisma.taskStage.groupBy({ by: ['assignedToId', 'taskId'], where: { ...doneStages(range), assignedToId: { not: null } } }),
    prisma.leadActivity.groupBy({ by: ['userId'], where: { type: 'call', createdAt: range }, _count: { id: true } }),
  ]);
  const furas = new Map<number | null, number>();
  for (const { assignedToId } of pairs) furas.set(assignedToId, (furas.get(assignedToId) ?? 0) + 1);
  const callsOf = new Map(calls.map(({ userId, _count }) => [userId, _count.id]));
  const savedOf = new Map(saved.map((row) => [row.userId, row]));
  return users.map(({ id, name, role }) => {
    const unit = unitOf(role);
    return { id, name, role, unit, total: (unit === 'CALL' ? callsOf.get(id) : furas.get(id)) ?? 0, thanks: savedOf.get(id)?.thanks ?? null, goal: savedOf.get(id)?.goal ?? null };
  });
}

/** Profil uchun: shu yilga qo'yilgan maqsad va hozirgacha qilingani. Maqsad qo'yilmagan bo'lsa null */
export async function getGoalProgress(user: { id: number; role: Role }, now = new Date()) {
  const { year } = tashkentParts(now);
  const saved = await prisma.yearReview.findUnique({ where: { userId_year: { userId: user.id, year: year - 1 } } });
  if (!saved?.goal) return null;
  const range = yearRange(year);
  const unit = unitOf(user.role);
  const done = unit === 'CALL'
    ? await prisma.lead.count({ where: wonClientsWhere(user.id, range) })
    : await prisma.task.count({ where: { stages: { some: { ...doneStages(range), assignedToId: user.id } } } });
  return { year, unit, goal: saved.goal, done };
}
