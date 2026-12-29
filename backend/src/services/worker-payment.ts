import { Prisma, PrismaClient, Currency } from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';
import { getExchangeRate } from './exchange-rate';

export const SEASON_SPLIT_DATE = new Date('2026-02-14T19:00:00.000Z'); // 15 February 2026 00:00 UZT

export interface DateRange { startDate?: Date; endDate?: Date }
type Client = PrismaClient | Prisma.TransactionClient;
/** Bitta xodim yoki butun ro'yxat: shartlar bir xil */
type WorkerIds = number | { in: number[] };

const within = (range?: DateRange): Prisma.DateTimeFilter | undefined =>
  range?.startDate || range?.endDate
    ? { ...(range.startDate ? { gte: range.startDate } : {}), ...(range.endDate ? { lte: range.endDate } : {}) }
    : undefined;

/**
 * "Ishlab topilgan" nimadan iborat: bosqich haqlari va bajarilgan topshiriq mukofotlari. Jami ham, uning
 * ro'yxati ham shu shartlardan olinadi, shuning uchun ular doim mos keladi. Musbat bo'lmagan yozuvlar kirmaydi:
 * xatolar alohida hisoblanadi, oylik sifat mukofoti (amount = 0) esa medal bonusi orqali beriladi.
 */
export const stageEarningsWhere = (workerId: WorkerIds, range?: DateRange): Prisma.KpiLogWhereInput =>
  ({ userId: workerId, amount: { gt: 0 }, createdAt: within(range) });
export const noteEarningsWhere = (workerId: WorkerIds, range?: DateRange): Prisma.DashboardNoteWhereInput =>
  ({ completedById: workerId, isCompleted: true, bountyReward: { not: null }, completedAt: within(range) });

type KpiAmounts = Partial<Record<'amount' | 'amount_original' | 'amount_uzs' | 'convertedUzsAmount', Decimal | null>>;

/** Bosqich haqi berilgan valyutada. So'm summasi saqlanmagan eski yozuvda 1000 dan kichik son dollar, kattasi so'm */
export function kpiLogIn(log: KpiAmounts, currency: Currency): number {
  const original = Number(log.amount_original || log.amount || 0);
  if (currency !== 'UZS') return original;
  return Number(log.amount_uzs || log.convertedUzsAmount || 0) || (original < 1000 ? original * 12000 : original);
}

/** Bosqich haqlari va topshiriq mukofotlari jami. Mukofot so'mda yoziladi: dollar kerak bo'lsa o'sha kunning kursi */
export async function sumEarned(
  logs: KpiAmounts[],
  notes: { bountyReward: Decimal | null; completedAt: Date | null }[],
  currency: Currency,
  client?: Client
): Promise<Decimal> {
  let total = new Decimal(0);
  for (const log of logs) total = total.plus(kpiLogIn(log, currency));
  for (const note of notes) {
    const amountUzs = new Decimal(note.bountyReward ?? 0);
    const rate = currency === 'UZS' ? 1 : await getExchangeRate(note.completedAt || new Date(), 'USD', 'UZS', client).catch(() => 12000);
    total = total.plus(amountUzs.div(rate));
  }
  return total;
}

/**
 * Calculate total earned in a specific currency for a worker
 */
export async function calculateTotalEarned(
  workerId: number,
  currency: Currency,
  dateRange?: DateRange,
  tx?: Client
): Promise<Decimal> {
  const client = tx || (await import('../prisma')).prisma;
  const [kpiLogs, notes] = await Promise.all([
    client.kpiLog.findMany({ where: stageEarningsWhere(workerId, dateRange) }),
    client.dashboardNote.findMany({ where: noteEarningsWhere(workerId, dateRange) }),
  ]);
  return sumEarned(kpiLogs, notes, currency, client);
}

/**
 * To'lovning berilgan valyutadagi summasi.
 * Eski yozuvlarda kerakli valyuta ustuni bo'sh bo'lishi mumkin (masalan USD'da
 * berilgan oylikda paidAmountUzs = null) — bunda yozuvda saqlangan kurs bo'yicha
 * konvertatsiya qilamiz. Kurs saqlanmagan bo'lsa 0 qaytaramiz: taxminiy kurs bilan
 * hisoblagandan ko'ra qarzni o'zgartirmaslik xavfsizroq.
 */
export function getPaidAmountIn(
  payment: {
    paidAmountUsd: Decimal | null;
    paidAmountUzs: Decimal | null;
    exchangeRate: Decimal | null;
  },
  currency: Currency
): Decimal {
  const usd = payment.paidAmountUsd != null ? new Decimal(payment.paidAmountUsd) : null;
  const uzs = payment.paidAmountUzs != null ? new Decimal(payment.paidAmountUzs) : null;

  const direct = currency === 'UZS' ? uzs : usd;
  if (direct && !direct.isZero()) return direct;

  const source = currency === 'UZS' ? usd : uzs;
  const rate = payment.exchangeRate != null ? new Decimal(payment.exchangeRate) : null;
  if (!source || source.isZero() || !rate || rate.isZero()) return new Decimal(0);

  return currency === 'UZS' ? source.times(rate) : source.div(rate);
}

export const sumPaid = (payments: Parameters<typeof getPaidAmountIn>[0][], currency: Currency): Decimal =>
  payments.reduce((total, payment) => total.plus(getPaidAmountIn(payment, currency)), new Decimal(0));

/**
 * Get total paid in a specific currency for a worker
 */
export async function calculateTotalPaid(
  workerId: number,
  currency: Currency,
  isLegacyPayment: boolean,
  dateRange?: DateRange,
  tx?: Client
): Promise<Decimal> {
  const client = tx || (await import('../prisma')).prisma;
  return sumPaid(await client.workerPayment.findMany({ where: { workerId, isLegacyPayment, paymentDate: within(dateRange) } }), currency);
}

interface ErrorAmount { amount: Decimal; currency: Currency | null; exchangeRate: Decimal | null; date: Date }

/** Jarima summasi berilgan valyutada: yozuvda saqlangan kurs, bo'lmasa o'sha kunning kursi */
export async function taskErrorIn(error: ErrorAmount, target: Currency, client?: Client): Promise<Decimal> {
  const amount = new Decimal(error.amount);
  if ((error.currency || 'USD') === target) return amount;
  let rate = error.exchangeRate ? new Decimal(error.exchangeRate) : null;
  if (!rate || rate.isZero()) {
    try {
      rate = await getExchangeRate(error.date, 'USD', 'UZS', client);
    } catch {
      return amount;
    }
  }
  return target === 'USD' ? amount.div(rate) : amount.times(rate);
}

export async function sumErrors(errors: ErrorAmount[], target: Currency, client?: Client): Promise<Decimal> {
  let total = new Decimal(0);
  for (const error of errors) total = total.plus(await taskErrorIn(error, target, client));
  return total;
}

/**
 * Calculate total errors in a specific currency for a worker
 */
export async function calculateTotalErrors(
  workerId: number,
  targetCurrency: Currency,
  isLegacy: boolean,
  dateRange?: DateRange,
  tx?: Client
): Promise<Decimal> {
  const client = tx || (await import('../prisma')).prisma;
  const dates: Prisma.DateTimeFilter[] = [isLegacy ? { lt: SEASON_SPLIT_DATE } : { gte: SEASON_SPLIT_DATE }];
  if (dateRange?.startDate) dates.push({ gte: dateRange.startDate });
  if (dateRange?.endDate) dates.push({ lte: dateRange.endDate });

  return sumErrors(await client.taskError.findMany({ where: { workerId, AND: dates.map((date) => ({ date })) } }), targetCurrency, client);
}

/**
 * Create a new worker payment
 */
export async function createWorkerPayment(
  workerId: number,
  paidCurrency: Currency,
  paidAmount: Decimal | number | string,
  options?: {
    exchangeRate?: Decimal | number | string;
    paymentDate?: Date;
    comment?: string;
    tx?: Client;
    /** Faqat tahrirda: o'rniga yaratilayotgan eski mavsum to'lovining belgisini saqlash */
    preserveLegacyFlag?: boolean;
  }
): Promise<any> {
  const client = options?.tx || (await import('../prisma')).prisma;
  const paidAmountDecimal = new Decimal(paidAmount);
  const paymentDate = options?.paymentDate || new Date();

  let paidAmountUsd: Decimal;
  let exchangeRate: Decimal | null = null;
  let paidAmountUzs: Decimal | null = null;

  if (paidCurrency === 'USD') {
    paidAmountUsd = paidAmountDecimal;
    // UZS ekvivalentini ham saqlaymiz: ishchining oyligi UZS'da hisoblansa,
    // to'lov qarzdan ayrilishi uchun paidAmountUzs bo'sh bo'lmasligi kerak
    if (options?.exchangeRate) {
      exchangeRate = new Decimal(options.exchangeRate);
    } else {
      try {
        exchangeRate = await getExchangeRate(paymentDate, 'USD', 'UZS', client);
      } catch {
        exchangeRate = null;
      }
    }
    paidAmountUzs = exchangeRate && !exchangeRate.isZero() ? paidAmountUsd.times(exchangeRate) : null;
  } else if (paidCurrency === 'UZS') {
    paidAmountUzs = paidAmountDecimal;

    if (options?.exchangeRate) {
      exchangeRate = new Decimal(options.exchangeRate);
    } else {
      try {
        exchangeRate = await getExchangeRate(paymentDate, 'USD', 'UZS', client);
      } catch (error) {
        throw new Error(`Failed to get exchange rate: ${error instanceof Error ? error.message : 'Unknown error'}`);
      }
    }
    paidAmountUsd = paidAmountUzs.div(exchangeRate);
  } else {
    throw new Error(`Unsupported payment currency: ${paidCurrency}`);
  }

  // Get user to check balances
  const user = await client.user.findUnique({ where: { id: workerId } });
  if (!user) throw new Error('Worker not found');

  const salaryCurrency = user.salaryCurrency || 'UZS';
  const paymentInTargetCurrency = salaryCurrency === 'UZS' ? paidAmountUzs! : paidAmountUsd;

  // Create payment record
  const payment = await (client as any).workerPayment.create({
    data: {
      workerId,
      earnedAmountUsd: paymentInTargetCurrency, // Snapshot value, use the target currency payment amount or calculate properly
      paidCurrency,
      exchangeRate,
      paidAmountUzs,
      paidAmountUsd,
      paymentDate,
      comment: options?.comment || null,
      isLegacyPayment: options?.preserveLegacyFlag === true,
    },
    include: {
      worker: {
        select: {
          id: true,
          name: true,
          email: true,
        },
      },
    },
  });

  return payment;
}

/**
 * Get worker payment report
 * Returns current-season balance (salaryCurrency)
 */
export async function getWorkerPaymentReport(
  workerId: number,
  dateRange?: { startDate?: Date; endDate?: Date },
  tx?: Client
) {
  const client = tx || (await import('../prisma')).prisma;

  const user = await client.user.findUnique({ where: { id: workerId } });
  if (!user) throw new Error('Worker not found');

  const salaryCurrency = user.salaryCurrency || 'UZS';

  // Current season dates
  const currentStartDate = dateRange?.startDate && dateRange.startDate > SEASON_SPLIT_DATE ? dateRange.startDate : SEASON_SPLIT_DATE;
  const currentDateRange = { ...dateRange, startDate: currentStartDate };

  const currentTotalEarned = await calculateTotalEarned(workerId, salaryCurrency, currentDateRange, client);
  const currentTotalPaid = await calculateTotalPaid(workerId, salaryCurrency, false, currentDateRange, client);
  const currentTotalErrors = await calculateTotalErrors(workerId, salaryCurrency, false, currentDateRange, client);
  const currentDifference = currentTotalEarned.minus(currentTotalPaid).minus(currentTotalErrors);

  const where: Prisma.WorkerPaymentWhereInput & { paymentDate?: Prisma.DateTimeFilter } = { workerId, isLegacyPayment: false };
  if (dateRange) {
    if (dateRange.startDate || dateRange.endDate) {
      where.paymentDate = {};
      if (dateRange.startDate) where.paymentDate.gte = dateRange.startDate;
      if (dateRange.endDate) where.paymentDate.lte = dateRange.endDate;
    }
  }

  const payments = await (client as any).workerPayment.findMany({
    where,
    orderBy: { paymentDate: 'desc' },
  });

  return {
    salaryCurrency,
    current: {
      totalEarned: Number(currentTotalEarned),
      totalPaid: Number(currentTotalPaid),
      totalErrors: Number(currentTotalErrors),
      difference: Number(currentDifference),
    },
    payments: payments.map((p: any) => ({
      id: p.id,
      earnedAmountUsd: Number(p.earnedAmountUsd),
      paidAmountUsd: Number(p.paidAmountUsd),
      paidAmountUzs: Number(p.paidAmountUzs || 0),
      paidCurrency: p.paidCurrency,
      paymentDate: p.paymentDate,
      comment: p.comment,
    })),
  };
}

