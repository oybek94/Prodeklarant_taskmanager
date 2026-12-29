import { Prisma, PrismaClient, Currency, ExchangeSource } from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';
import { prisma } from '../prisma';
import { getExchangeRate } from './exchange-rate';
import { calculateAmountUzs } from './monetary-validation';

// Stage narxlari (USD)
const STAGE_PRICES: Record<string, number> = {
  'Invoys': 3.0,
  'Zayavka': 3.0,
  'TIR-SMR': 1.5,
  'Sertifikat olib chiqish': 1.25,
  'ST': 1.25, // Backward compatibility
  'Fito': 1.25, // Backward compatibility
  'FITO': 1.25, // Backward compatibility
  'Deklaratsiya': 2.0,
  'Tekshirish': 2.0,
  'Topshirish': 1.25,
  'Xujjat_topshirish': 1.25, // Backward compatibility
  'Xujjat topshirish': 1.25, // Backward compatibility
  'Pochta': 1.0,
};

/** KpiLog/KpiConfig'dagi bosqich nomi (eski nomlar: ST/Fito → Sertifikat olib chiqish, Xujjat topshirish → Topshirish) */
export function normalizeKpiStageName(stageName: string): string {
  if (stageName === 'ST' || stageName === 'Fito' || stageName === 'FITO') {
    return 'Sertifikat olib chiqish';
  }
  if (stageName === 'Xujjat_topshirish' || stageName === 'Xujjat topshirish') {
    return 'Topshirish';
  }
  return stageName;
}

export async function logKpiForStage(
  tx: PrismaClient | Prisma.TransactionClient,
  taskId: number,
  stageName: string,
  userId?: number | null,
  completedAt?: Date
) {
  if (!userId) return;

  // Admin — korxona direktori: bajargan ishi uchun ish haqi (KpiLog) yozilmaydi,
  // uning ishi korxona hisobiga qo'shiladi.
  const performer = await (tx as any).user.findUnique({ where: { id: userId }, select: { role: true } });
  if (performer?.role === 'ADMIN') return;

  // Mijozga biriktirilgan xodim o'sha mijozning ishini bajarsa, unga xizmat
  // haqi (KpiLog) yozilmaydi — buning o'rniga profit-share bonus sxemasi ishlaydi.
  const taskForClient = await (tx as any).task.findUnique({
    where: { id: taskId },
    select: { client: { select: { assignedUserId: true } } },
  });
  if (taskForClient?.client?.assignedUserId === userId) return;

  const normalizedStageName = normalizeKpiStageName(stageName);

  // Narxni aniqlash - effectiveFrom <= completedAt bo'lgan eng so'nggi yozuvdan
  const completionDate = completedAt || new Date();

  const existingConfig = await (tx as any).kpiConfig.findFirst({
    where: {
      stageName: normalizedStageName,
      effectiveFrom: { lte: completionDate },
    },
    orderBy: [{ effectiveFrom: 'desc' }, { id: 'desc' }],
  });

  // Agar topilmasa, hardcoded default'dan foydalanish va config yaratish
  let amount: number;
  if (!existingConfig) {
    const defaultPrice = STAGE_PRICES[normalizedStageName] ?? STAGE_PRICES[stageName] ?? 0;
    await (tx as any).kpiConfig.create({
      data: {
        stageName: normalizedStageName,
        price: defaultPrice,
        effectiveFrom: new Date('2020-01-01'),
        note: 'Avtomatik yaratilgan default narx',
      },
    });
    amount = defaultPrice;
  } else {
    amount = Number(existingConfig.price);
  }

  // Check user's preferred currency
  const user = await (tx as any).user.findUnique({ where: { id: userId } });
  const salaryCurrency: Currency = user?.salaryCurrency || 'UZS';

  // KPI amounts from config: assume config is in USD if amount < 1000, otherwise UZS
  const configCurrency: Currency = amount >= 1000 ? 'UZS' : 'USD';
  
  let amountUsdDecimal = new Decimal(0);
  let amountUzsDecimal = new Decimal(0);
  let exchangeRate: Decimal;
  const exchangeSource: ExchangeSource = 'CBU';

  try {
    exchangeRate = await getExchangeRate(completionDate, 'USD', 'UZS', tx, exchangeSource);
  } catch (error) {
    console.error(`Failed to get exchange rate for KPI log at ${completionDate.toISOString()}:`, error);
    try {
      exchangeRate = await getExchangeRate(new Date(), 'USD', 'UZS', tx, exchangeSource);
    } catch (fallbackError) {
      exchangeRate = new Decimal(1);
    }
  }

  if (configCurrency === 'USD') {
    amountUsdDecimal = new Decimal(amount);
    amountUzsDecimal = calculateAmountUzs(amountUsdDecimal, 'USD', exchangeRate);
  } else {
    amountUzsDecimal = new Decimal(amount);
    amountUsdDecimal = amountUzsDecimal.div(exchangeRate);
  }

  // Universal monetary fields will be based on user's salaryCurrency
  const finalAmount = salaryCurrency === 'UZS' ? amountUzsDecimal : amountUsdDecimal;

  // KpiLog yaratish
  await (tx as any).kpiLog.create({
    data: {
      userId,
      taskId,
      stageName: normalizedStageName,
      amount: finalAmount, // Store the amount in user's currency
      currency: salaryCurrency,
      exchangeRate,
      convertedUzsAmount: amountUzsDecimal,
      amount_original: finalAmount,
      currency_universal: salaryCurrency,
      exchange_rate: exchangeRate,
      amount_uzs: amountUzsDecimal,
      exchange_source: exchangeSource,
    },
  });
}

/**
 * Get KPI statistics for a specific worker within a date range
 */
export async function getWorkerKpiStats(workerId: number, startDate?: Date, endDate?: Date) {
  const where: Prisma.KpiLogWhereInput = { userId: workerId };

  if (startDate || endDate) {
    where.createdAt = {};
    if (startDate) {
      where.createdAt.gte = startDate;
    }
    if (endDate) {
      const end = new Date(endDate);
      end.setHours(23, 59, 59, 999);
      where.createdAt.lte = end;
    }
  }

  const logs = await prisma.kpiLog.findMany({
    where,
    include: {
      task: {
        select: {
          client: { select: { name: true } },
          status: true,
          title: true
        }
      }
    },
    orderBy: { createdAt: 'desc' }
  });

  let totalUzs = 0;

  const stageStats: Record<string, { count: number, totalUzs: number }> = {};
  const dailyStats: Record<string, { count: number, totalUzs: number }> = {};

  const formattedLogs = logs.map(log => {
    const uzs = Number(log.amount_uzs || log.convertedUzsAmount || 0);
    const usd = log.currency_universal === 'USD' ? Number(log.amount_original || log.amount || 0) : 0;

    totalUzs += uzs;

    const stage = log.stageName;
    if (!stageStats[stage]) {
      stageStats[stage] = { count: 0, totalUzs: 0 };
    }
    stageStats[stage].count += 1;
    stageStats[stage].totalUzs += uzs;

    const dateStr = log.createdAt.toISOString().split('T')[0];
    if (!dailyStats[dateStr]) {
      dailyStats[dateStr] = { count: 0, totalUzs: 0 };
    }
    dailyStats[dateStr].count += 1;
    dailyStats[dateStr].totalUzs += uzs;

    return {
      id: log.id,
      stageName: stage,
      amountUzs: uzs,
      amountUsd: usd,
      createdAt: log.createdAt,
      taskTitle: (log as any).task?.title,
      clientName: (log as any).task?.client?.name,
      taskStatus: (log as any).task?.status
    };
  });

  return {
    summary: {
      totalTasks: logs.length,
      totalUzs
    },
    stageStats: Object.entries(stageStats)
      .map(([name, data]) => ({ name, ...data }))
      .sort((a, b) => b.totalUzs - a.totalUzs),
    dailyStats: Object.entries(dailyStats)
      .map(([date, data]) => ({ date, ...data }))
      .sort((a, b) => a.date.localeCompare(b.date)),
    logs: formattedLogs
  };
}

