import type { Currency } from '@prisma/client';
import type { Decimal } from '@prisma/client/runtime/library';
import { prisma } from '../prisma';
import { addDays, tashkentDate, tashkentDateKey, tashkentParts } from '../utils/tashkent-time';
import { getExchangeRate } from './exchange-rate';
import { normalizeKpiStageName } from './kpi';
import { getPaidAmountIn, getWorkerPaymentReport, kpiLogIn, noteEarningsWhere, SEASON_SPLIT_DATE, stageEarningsWhere, sumEarned, sumErrors, sumPaid, taskErrorIn } from './worker-payment';

export const WORKER_PERIODS = ['day', 'week', 'month', 'year', 'season'] as const;
export type WorkerPeriod = (typeof WORKER_PERIODS)[number];

/** Davr boshi, Toshkent kuni bilan (bugun ham kiradi). Mavsumdan oldinga o'tmaydi: aks holda "Yil" "Mavsum"dan ko'p chiqardi */
export function periodStart(period: WorkerPeriod, now: Date = new Date()): Date {
  const { year, month, day } = tashkentParts(now);
  const start = {
    day: tashkentDate(year, month, day),
    week: tashkentDate(year, month, day - 6),
    month: tashkentDate(year, month - 1, day + 1),
    year: tashkentDate(year - 1, month, day + 1),
    season: SEASON_SPLIT_DATE,
  }[period];
  return start > SEASON_SPLIT_DATE ? start : SEASON_SPLIT_DATE;
}

const taskTitle = { select: { title: true } } as const;

/** Bosqich nomi bitta ko'rinishda: "Xujjat_tekshirish" ham "Tekshirish" qatoriga tushadi */
const stageLabel = (name: string): string => {
  const known = normalizeKpiStageName(name);
  return known === 'Xujjat_tekshirish' || known === 'Xujjat tekshirish' ? 'Tekshirish' : known;
};

/** Mavsum boshidan qolgan haq: tanlangan davrga bog'liq emas. Summalar xodimning ish haqi valyutasida */
export async function getWorkerBalance(workerId: number) {
  const { current, salaryCurrency: currency } = await getWorkerPaymentReport(workerId);
  const payments = await prisma.workerPayment.findMany({
    where: { workerId, isLegacyPayment: false, paymentDate: { gte: SEASON_SPLIT_DATE } },
    orderBy: { paymentDate: 'desc' },
  });
  return {
    since: SEASON_SPLIT_DATE,
    currency,
    earned: current.totalEarned,
    paid: current.totalPaid,
    fines: current.totalErrors,
    left: current.difference,
    payments: payments.map((p) => ({
      id: p.id,
      date: p.paymentDate,
      comment: p.comment,
      amount: Number(getPaidAmountIn(p, currency)),
      // Boshqa valyutada berilgan bo'lsa: aslida qancha va qaysi kursda
      ...(p.paidCurrency === currency ? {} : {
        given: { amount: Number(p.paidCurrency === 'USD' ? p.paidAmountUsd : p.paidAmountUzs), currency: p.paidCurrency, rate: p.exchangeRate && Number(p.exchangeRate) },
      }),
    })),
  };
}

const groupBy = <T>(items: T[], idOf: (item: T) => number | null): Map<number, T[]> => {
  const groups = new Map<number, T[]>();
  for (const item of items) {
    const id = idOf(item);
    if (id === null) continue;
    const group = groups.get(id);
    if (group) group.push(item); else groups.set(id, [item]);
  }
  return groups;
};

/**
 * Hamma xodimning qolgan haqi, har biri o'z valyutasida: `getWorkerBalance` dagi `left` bilan bir xil hisob,
 * lekin xodim soni qancha bo'lsa ham bazaga 4 ta so'rov ketadi. Hisoblab bo'lmagan xodim natijada bo'lmaydi.
 */
export async function getWorkersLeft(workers: { id: number; salaryCurrency: Currency }[]): Promise<Map<number, number>> {
  const ids = { in: workers.map(({ id }) => id) };
  const season = { startDate: SEASON_SPLIT_DATE };
  const [logs, notes, payments, errors] = await Promise.all([
    prisma.kpiLog.findMany({ where: stageEarningsWhere(ids, season), select: { userId: true, amount: true, amount_original: true, amount_uzs: true, convertedUzsAmount: true } }),
    prisma.dashboardNote.findMany({ where: noteEarningsWhere(ids, season), select: { completedById: true, bountyReward: true, completedAt: true } }),
    prisma.workerPayment.findMany({ where: { workerId: ids, isLegacyPayment: false, paymentDate: { gte: SEASON_SPLIT_DATE } }, select: { workerId: true, paidAmountUsd: true, paidAmountUzs: true, exchangeRate: true } }),
    prisma.taskError.findMany({ where: { workerId: ids, date: { gte: SEASON_SPLIT_DATE } }, select: { workerId: true, amount: true, currency: true, exchangeRate: true, date: true } }),
  ]);
  const logsOf = groupBy(logs, ({ userId }) => userId);
  const notesOf = groupBy(notes, ({ completedById }) => completedById);
  const paymentsOf = groupBy(payments, ({ workerId }) => workerId);
  const errorsOf = groupBy(errors, ({ workerId }) => workerId);

  const left = new Map<number, number>();
  for (const { id, salaryCurrency } of workers) {
    try {
      const earned = await sumEarned(logsOf.get(id) ?? [], notesOf.get(id) ?? [], salaryCurrency);
      const fines = await sumErrors(errorsOf.get(id) ?? [], salaryCurrency);
      left.set(id, Number(earned.minus(sumPaid(paymentsOf.get(id) ?? [], salaryCurrency)).minus(fines).toDecimalPlaces(2)));
    } catch (error) {
      console.error(`Xodim ${id}: qolgan haq hisoblanmadi`, error);
    }
  }
  return left;
}

/** Davrda ishlangan pul, har bir yozuvi bilan. Jami `calculateTotalEarned` bilan bir xil shartdan olinadi */
export async function getWorkerEarnings(workerId: number, startDate: Date) {
  const [logs, notes] = await Promise.all([
    prisma.kpiLog.findMany({ where: stageEarningsWhere(workerId, { startDate }), include: { task: taskTitle }, orderBy: { createdAt: 'desc' } }),
    prisma.dashboardNote.findMany({ where: noteEarningsWhere(workerId, { startDate }), orderBy: { completedAt: 'desc' } }),
  ]);
  return [
    ...logs.map((log) => ({ key: `s${log.id}`, title: log.task.title, stage: stageLabel(log.stageName), date: log.createdAt, amountUzs: kpiLogIn(log, 'UZS') })),
    ...notes.map((note) => ({ key: `n${note.id}`, title: note.content, stage: null, date: note.completedAt ?? note.updatedAt, amountUzs: Number(note.bountyReward) })),
  ].sort((a, b) => b.date.getTime() - a.date.getTime());
}

export async function getWorkerStages(workerId: number, startDate: Date) {
  const stages = await prisma.taskStage.findMany({
    where: { assignedToId: workerId, status: 'TAYYOR', completedAt: { gte: startDate } },
    select: { id: true, name: true, taskId: true, completedAt: true, task: taskTitle },
    orderBy: { completedAt: 'desc' },
  });
  return stages.map((s) => ({ id: s.id, taskId: s.taskId, title: s.task.title, stage: stageLabel(s.name), date: s.completedAt }));
}

/** Bosqichlarning hozirgi narxi so'mda. Sozlamalardagi 1000 dan kichik narx dollarda; kurs bo'lmasa narx ko'rsatilmaydi */
async function currentPrices(): Promise<Map<string, number>> {
  const configs = await prisma.kpiConfig.findMany({
    where: { effectiveFrom: { lte: new Date() } },
    orderBy: [{ stageName: 'asc' }, { effectiveFrom: 'desc' }, { id: 'desc' }],
    distinct: ['stageName'],
  });
  const rate: Decimal | null = configs.some(({ price }) => Number(price) < 1000) ? await getExchangeRate(new Date(), 'USD', 'UZS').catch(() => null) : null;
  return new Map(configs.flatMap(({ stageName, price }): [string, number][] => {
    const value = Number(price);
    if (value >= 1000) return [[stageName, value]];
    return rate && value > 0 ? [[stageName, Math.round(value * Number(rate))]] : [];
  }));
}

/** Davrdagi ish: vazifa va bosqichlar soni, ishlangan pul, xatolar va bosqichlar jadvali */
export async function getWorkerWork(workerId: number, period: WorkerPeriod) {
  const since = periodStart(period);
  const [stages, earnings, errors, prices] = await Promise.all([
    getWorkerStages(workerId, since),
    getWorkerEarnings(workerId, since),
    prisma.taskError.findMany({ where: { workerId, date: { gte: since } }, include: { task: taskTitle }, orderBy: { date: 'desc' } }),
    currentPrices(),
  ]);

  const rows = new Map<string, { stage: string | null; count: number; earnedUzs: number; priceUzs: number | null }>();
  const row = (stage: string | null) => {
    const key = stage ?? '';
    if (!rows.has(key)) rows.set(key, { stage, count: 0, earnedUzs: 0, priceUzs: (stage && prices.get(stage)) || null });
    return rows.get(key)!;
  };
  for (const { stage } of stages) row(stage).count += 1;
  for (const { stage, amountUzs } of earnings) {
    row(stage).earnedUzs += amountUzs;
    if (stage === null) row(stage).count += 1; // topshiriq mukofoti bosqich emas, o'zi sanaladi
  }

  const errorItems = await Promise.all(errors.map(async (e) => ({
    id: e.id,
    title: e.task.title,
    stage: stageLabel(e.stageName),
    comment: e.comment,
    date: e.date,
    amountUzs: Number(await taskErrorIn(e, 'UZS')),
  })));

  const days = new Map<string, number>();
  for (const { date, amountUzs } of earnings) {
    const day = tashkentDateKey(date);
    days.set(day, (days.get(day) ?? 0) + amountUzs);
  }

  return {
    since,
    tasks: new Set(stages.map(({ taskId }) => taskId)).size,
    stages: stages.length,
    earnedUzs: earnings.reduce((sum, { amountUzs }) => sum + amountUzs, 0),
    /** Pul ishlangan kunlar (Toshkent kuni), eskisidan yangisiga */
    days: [...days].map(([date, amountUzs]) => ({ date, amountUzs })).sort((a, b) => a.date.localeCompare(b.date)),
    rows: [...rows.values()].sort((a, b) => Number(a.stage === null) - Number(b.stage === null) || b.count - a.count),
    errors: errorItems,
  };
}

/** So'nggi 6 oyda har kuni nechta bosqich tugatilgan (Toshkent kuni) */
export async function getWorkerActivity(workerId: number) {
  const stages = await prisma.taskStage.findMany({
    where: { assignedToId: workerId, status: 'TAYYOR', completedAt: { gte: addDays(new Date(), -190) } },
    select: { completedAt: true },
  });
  const days = new Map<string, number>();
  for (const { completedAt } of stages) {
    if (!completedAt) continue;
    const day = tashkentDateKey(completedAt);
    days.set(day, (days.get(day) ?? 0) + 1);
  }
  return [...days].map(([date, count]) => ({ date, count }));
}
