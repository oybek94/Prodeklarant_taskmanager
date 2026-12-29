import { Router } from 'express';
import { Prisma } from '@prisma/client';
import { prisma } from '../prisma';
import { requireAuth, requireSelfOrAdmin, AuthRequest } from '../middleware/auth';
import { getWorkerPaymentReport } from '../services/worker-payment';
import { computeClientAssignmentBonusBreakdown, getClientBonusBalance } from '../services/client-assignment-bonus';

const router = Router();

// Stage fixed prices mapping (USD)
const STAGE_FIXED_PRICES: Record<string, number> = {
  'Invoys': 3.0,
  'Zayavka': 3.0,
  'TIR-SMR': 1.5,
  'Sertifikat olib chiqish': 1.25,
  'Deklaratsiya': 2.0,
  'Tekshirish': 2.0,
  'Topshirish': 1.25,
  'Pochta': 1.0,
};

// GET /api/workers - Get all workers (users with DEKLARANT or ADMIN role)
router.get('/', requireAuth(), async (req: AuthRequest, res) => {
  try {
    const user = req.user;

    // If user is not ADMIN and it's not a dropdown request, show only their own data
    const isDropdown = req.query.forDropdown === 'true';
    const where: any = {};
    if (user && user.role !== 'ADMIN' && !isDropdown) {
      where.id = user.id;
    }

    const workers = await prisma.user.findMany({
      where: {
        ...where,
        role: {
          in: ['DEKLARANT', 'ADMIN', 'SELLER', 'MANAGER'],
        },
      },
      select: {
        id: true,
        name: true,
        email: !isDropdown,
        // Telefon — login; ochiladigan ro'yxat (dropdown) javobida qaytarilmaydi
        phone: !isDropdown,
        googleEmail: !isDropdown && req.user?.role === 'ADMIN',
        role: true,
        branchId: true,
        position: true,
        // Oylik ro'yxat (dropdown) javobida hech kimga qaytarilmaydi — u yerda faqat ism kerak
        salary: !isDropdown,
        active: true,
        branch: {
          select: {
            id: true,
            name: true,
          },
        },
      },
      orderBy: {
        name: 'asc',
      },
    });

    if (isDropdown) {
      return res.json(workers);
    }

    const workersWithBalance = await Promise.all(
      workers.map(async (worker) => {
        try {
          const paymentReport = await getWorkerPaymentReport(worker.id);
          return {
            ...worker,
            currentDebt: Number(paymentReport.current.difference),
            salaryCurrency: paymentReport.salaryCurrency,
          };
        } catch (e) {
          // Fallback in case of error for a specific worker
          return {
            ...worker,
            currentDebt: 0,
            salaryCurrency: 'UZS',
          };
        }
      })
    );

    res.json(workersWithBalance);
  } catch (error: any) {
    console.error('Error fetching workers:', error);
    res.status(500).json({ error: error.message || 'Xatolik yuz berdi' });
  }
});


router.get('/:id/stats', requireAuth(), requireSelfOrAdmin('id'), async (req, res) => {
  const workerId = parseInt(req.params.id);
  const { period = 'month', startDate, endDate } = req.query;

  let dateFilter: any = {};
  const now = new Date();

  if (period === 'day') {
    const today = new Date(now);
    today.setHours(0, 0, 0, 0);
    dateFilter = { gte: today };
  } else if (period === 'week') {
    const weekAgo = new Date(now);
    weekAgo.setDate(weekAgo.getDate() - 7);
    dateFilter = { gte: weekAgo };
  } else if (period === 'month') {
    const monthAgo = new Date(now);
    monthAgo.setMonth(monthAgo.getMonth() - 1);
    dateFilter = { gte: monthAgo };
  } else if (period === 'year') {
    const yearAgo = new Date(now);
    yearAgo.setFullYear(yearAgo.getFullYear() - 1);
    dateFilter = { gte: yearAgo };
  } else if (period === 'all') {
    dateFilter = {}; // No date filtering, include all history
  }

  if (startDate) dateFilter.gte = new Date(startDate as string);
  if (endDate) dateFilter.lte = new Date(endDate as string);

  const completedStagesData = await prisma.taskStage.findMany({
    where: {
      assignedToId: workerId,
      status: 'TAYYOR',
      completedAt: Object.keys(dateFilter).length > 0 ? dateFilter : undefined,
    },
    select: {
      name: true,
      completedAt: true,
    },
  });
  const completedStages = completedStagesData.length;

  // KPI summasini KpiLog'dan olamiz (o'sha paytdagi tarif); yangi tariflar eski ishtiroklarga ta'sir qilmasin
  const kpiLogs = await prisma.kpiLog.findMany({
    where: {
      userId: workerId,
      createdAt: Object.keys(dateFilter).length > 0 ? dateFilter : undefined,
      currency_universal: 'USD', // Only count USD earnings
    },
    select: {
      id: true,
      amount_original: true, // USD amount
      stageName: true,
      createdAt: true,
    },
  });
  const totalKPI = kpiLogs.reduce((sum, log) => {
    const amt = Number((log as any).amount_original ?? (log as any).amount ?? 0);
    // Maxsus himoya: Katta musbat "Xatolikni bekor qilish" summalari Jami ishlab topilganni buzip yubormasligi uchun
    return (amt > 0 && amt <= 1000) ? sum + amt : sum;
  }, 0);

  // Get worker payment report - dual balance values
  const paymentReport = await getWorkerPaymentReport(workerId, {
    startDate: Object.keys(dateFilter).length > 0 ? dateFilter.gte : undefined,
    endDate: Object.keys(dateFilter).length > 0 ? dateFilter.lte : undefined,
  });

  const totalSalary = Number(paymentReport.current.totalPaid); // Current paid (UZS/USD)

  // Tasks assigned
  const tasksAssigned = await prisma.taskStage.count({
    where: {
      assignedToId: workerId,
      status: 'TAYYOR',
      completedAt: Object.keys(dateFilter).length > 0 ? dateFilter : undefined,
    },
  });

  res.json({
    period,
    totalKPI, // USD (legacy stats if needed)
    completedStages,
    totalSalary,
    totalPaid: totalSalary, // alias for backward compatibility
    totalEarned: Number(paymentReport.current.totalEarned),
    totalErrors: Number(paymentReport.current.totalErrors),
    pending: Number(paymentReport.current.difference),
    salaryCurrency: paymentReport.salaryCurrency,
    tasksAssigned,
    kpiLogs: kpiLogs.map((log: any) => ({
      id: log.id,
      amount: Number(log.amount_original ?? log.amount ?? 0),
      stageName: log.stageName,
      createdAt: log.createdAt,
    })),
    payments: paymentReport.payments.map((p: any) => ({
      id: p.id,
      earnedAmountUsd: p.earnedAmountUsd,
      paidAmountUsd: p.paidAmountUsd,
      paidAmountUzs: p.paidAmountUzs || 0,
      paidCurrency: p.paidCurrency,
      paymentDate: p.paymentDate,
      comment: p.comment,
    })),
  });
});

router.get('/:id/stage-stats', requireAuth(), requireSelfOrAdmin('id'), async (req, res) => {
  const workerId = parseInt(req.params.id);
  const { period = 'month', startDate, endDate } = req.query;

  let dateFilter: any = {};
  const now = new Date();

  if (period === 'day') {
    const today = new Date(now);
    today.setHours(0, 0, 0, 0);
    dateFilter = { gte: today };
  } else if (period === 'week') {
    const weekAgo = new Date(now);
    weekAgo.setDate(weekAgo.getDate() - 7);
    dateFilter = { gte: weekAgo };
  } else if (period === 'month') {
    const monthAgo = new Date(now);
    monthAgo.setMonth(monthAgo.getMonth() - 1);
    dateFilter = { gte: monthAgo };
  } else if (period === 'year') {
    const yearAgo = new Date(now);
    yearAgo.setFullYear(yearAgo.getFullYear() - 1);
    dateFilter = { gte: yearAgo };
  } else if (period === 'all') {
    const SEASON_SPLIT_DATE = new Date('2026-02-14T19:00:00.000Z');
    dateFilter = { gte: SEASON_SPLIT_DATE }; // Joriy mavsum (15-fevraldan keyin)
  }

  if (startDate) dateFilter.gte = new Date(startDate as string);
  if (endDate) dateFilter.lte = new Date(endDate as string);

  // Load fixed stage prices from KPI configs (fallback when KpiLog is missing for old data)
  const kpiConfigs = await prisma.kpiConfig.findMany({
    where: { effectiveFrom: { lte: now } }, // rejalashtirilgan narx hali amalda emas
    orderBy: [{ stageName: 'asc' }, { effectiveFrom: 'desc' }, { id: 'desc' }]
  });
  const stagePriceMap = new Map<string, number>();
  kpiConfigs.forEach((config) => {
    if (!stagePriceMap.has(config.stageName)) {
      stagePriceMap.set(config.stageName, Number(config.price));
    }
  });

  // Get all completed stages for this worker
  const completedStages = await prisma.taskStage.findMany({
    where: {
      assignedToId: workerId,
      status: 'TAYYOR',
      completedAt: Object.keys(dateFilter).length > 0 ? dateFilter : undefined,
    },
    include: {
      task: {
        select: {
          id: true,
          branchId: true,
          snapshotWorkerPrice: true,
          createdAt: true,
        },
      },
    },
  });

  // Eski jarayonlar uchun summa KpiLog'dan (o'sha paytdagi tarif), yangi tariflar ta'sir qilmasin
  const kpiLogs = await prisma.kpiLog.findMany({
    where: {
      userId: workerId,
      ...(Object.keys(dateFilter).length > 0 ? { createdAt: dateFilter } : {}),
    },
    orderBy: { createdAt: 'asc' }, // Ensure we get the earliest (actual stage completion) log first
    select: { taskId: true, stageName: true, amount: true, amount_original: true, amount_uzs: true, convertedUzsAmount: true, currency: true, currency_universal: true },
  });
  const normalizeKpiStageName = (name: string): string => {
    if (name === 'Xujjat_tekshirish' || name === 'Xujjat tekshirish' || name === 'Tekshirish') return 'Tekshirish';
    if (name === 'Xujjat_topshirish' || name === 'Xujjat topshirish' || name === 'Topshirish') return 'Topshirish';
    if (name === 'ST' || name === 'Fito' || name === 'FITO' || name === 'Sertifikat olib chiqish') return 'Sertifikat olib chiqish';
    return name;
  };
  const kpiLogAmountByTaskAndStage = new Map<string, number>();
  kpiLogs.forEach((log) => {
    const key = `${log.taskId}-${normalizeKpiStageName(log.stageName)}`;
    
    // UZS miqdorini aniqlash
    let amt = Number((log as any).amount_uzs ?? (log as any).convertedUzsAmount ?? 0);
    
    // Agar UZS yo'q bo'lsa (eski ma'lumotlar), USD ni UZS ga o'giramiz
    if (amt === 0) {
      const fallbackAmt = Number((log as any).amount_original ?? log.amount ?? 0);
      if (fallbackAmt > 0 && fallbackAmt < 1000) {
        amt = fallbackAmt * 12000; // USD to UZS taxminiy kurs
      } else {
        amt = fallbackAmt; // Katta ehtimol bilan bu allaqachon UZS
      }
    }

    // Faqat eng birinchi musbat qiymatni olamiz. (bu asl bosqich yakunlangandagi summa)
    // Keyinchalik kelgan xato bekor qilishlari (musbat) uni ustini yopib qo'ymasligi kerak!
    if (amt > 0 && !kpiLogAmountByTaskAndStage.has(key)) {
      kpiLogAmountByTaskAndStage.set(key, amt);
    }
  });

  // Get all SALARY transactions for this worker (money received)
  const salaryTransactions = await prisma.transaction.findMany({
    where: {
      type: 'SALARY',
      workerId: workerId,
      date: Object.keys(dateFilter).length > 0 ? dateFilter : undefined,
    },
  });

  // Group by stage name
  const stageStats: Record<string, {
    stageName: string;
    participationCount: number;
    earnedAmount: number;
    receivedAmount: number;
    pendingAmount: number;
    percentage: number;
  }> = {};

  // Initialize all stages
  Object.keys(STAGE_FIXED_PRICES).forEach(stageName => {
    stageStats[stageName] = {
      stageName,
      participationCount: 0,
      earnedAmount: 0,
      receivedAmount: 0,
      pendingAmount: 0,
      percentage: 0,
    };
  });

  // Also initialize with alternative names
  stageStats['Xujjat_tekshirish'] = {
    stageName: 'Tekshirish',
    participationCount: 0,
    earnedAmount: 0,
    receivedAmount: 0,
    pendingAmount: 0,
    percentage: 0,
  };
  stageStats['Xujjat_topshirish'] = {
    stageName: 'Topshirish',
    participationCount: 0,
    earnedAmount: 0,
    receivedAmount: 0,
    pendingAmount: 0,
    percentage: 0,
  };

  // Cache for state payment lookup to avoid repetitive queries
  const statePaymentCache = new Map<string, number>();

  const getWorkerPrice = async (task: { branchId: number; createdAt: Date; snapshotWorkerPrice: any }) => {
    if (task.snapshotWorkerPrice !== null && task.snapshotWorkerPrice !== undefined) {
      return Number(task.snapshotWorkerPrice);
    }
    const cacheKey = `${task.branchId}-${task.createdAt.toISOString()}`;
    if (statePaymentCache.has(cacheKey)) {
      return statePaymentCache.get(cacheKey)!;
    }
    const statePayment = await prisma.statePayment.findFirst({
      where: {
        createdAt: { lte: task.createdAt },
      },
      orderBy: { createdAt: 'desc' },
    });
    const price = statePayment ? Number(statePayment.workerPrice) : 0;
    statePaymentCache.set(cacheKey, price);
    return price;
  };

  // Calculate participation count and earned amount from completed stages
  for (const stage of completedStages) {
    let stageName = stage.name;
    let normalizedStageName = stageName;

    // Handle different naming conventions
    if (stageName === 'Xujjat_tekshirish' || stageName === 'Xujjat tekshirish' || stageName === 'Tekshirish') {
      normalizedStageName = 'Tekshirish';
    } else if (stageName === 'Xujjat_topshirish' || stageName === 'Xujjat topshirish' || stageName === 'Topshirish') {
      normalizedStageName = 'Topshirish';
    } else if (stageName === 'ST' || stageName === 'Fito' || stageName === 'FITO' || stageName === 'Sertifikat olib chiqish') {
      normalizedStageName = 'Sertifikat olib chiqish';
    }

    // Use normalized name for stats
    const targetStageName = normalizedStageName;

    if (!stageStats[targetStageName]) {
      stageStats[targetStageName] = {
        stageName: targetStageName,
        participationCount: 0,
        earnedAmount: 0,
        receivedAmount: 0,
        pendingAmount: 0,
        percentage: 0,
      };
    }

    stageStats[targetStageName].participationCount += 1;

    // Bosqich tugaganda KpiLog'da saqlangan summa (o'sha paytdagi tarif); yangi tariflar eski ishtiroklarga ta'sir qilmasin
    const logKey = `${stage.task.id}-${targetStageName}`;
    let earnedForStage = kpiLogAmountByTaskAndStage.get(logKey) ?? 0;
    
    stageStats[targetStageName].earnedAmount += earnedForStage;
  }

  // Get worker payment report for paid amounts
  const paymentReport = await getWorkerPaymentReport(workerId, {
    startDate: Object.keys(dateFilter).length > 0 ? dateFilter.gte : undefined,
    endDate: Object.keys(dateFilter).length > 0 ? dateFilter.lte : undefined,
  });

  const totalReceivedFromSalary = Number(paymentReport.current.totalPaid);

  // Calculate pending amount and ensure percentage is correct
  Object.keys(stageStats).forEach(stageName => {
    const stats = stageStats[stageName];
    stats.pendingAmount = stats.earnedAmount - stats.receivedAmount;
    // Keep percentage at 0 since fixed pricing is used
  });

  // Convert to array and sort by participation count; har bir bosqich uchun joriy tarifni (Sozlamalar) qo'shamiz
  const stageStatsArray = Object.values(stageStats)
    .filter(stats => stats.participationCount > 0)
    .sort((a, b) => b.participationCount - a.participationCount)
    .map(stats => {
      let tariff = stagePriceMap.get(stats.stageName) ?? STAGE_FIXED_PRICES[stats.stageName] ?? 0;
      if (tariff > 0 && tariff < 1000) {
        tariff *= 12000;
      }
      return {
        ...stats,
        tariffUsd: tariff, // Bu endi aslida UZS
      };
    });

  // Calculate totals - jami tasklar soni (bir xil taskda bir necha bosqich bo‘lsa ham 1 task)
  const uniqueTaskIds = new Set(completedStages.map((s) => s.task.id));
  const totals = {
    totalParticipation: stageStatsArray.reduce((sum, s) => sum + s.participationCount, 0),
    totalTasks: uniqueTaskIds.size,
    totalEarned: Number(paymentReport.current.totalEarned),
    totalReceived: Number(paymentReport.current.totalPaid),
    totalPending: Number(paymentReport.current.difference),
    salaryCurrency: paymentReport.salaryCurrency,
  };

  res.json({
    period,
    stageStats: stageStatsArray,
    totals,
  });
});

// Get error statistics for a worker
router.get('/:id/error-stats', requireAuth(), requireSelfOrAdmin('id'), async (req, res) => {
  const workerId = parseInt(req.params.id);
  const { period = 'month', startDate, endDate } = req.query;

  let dateFilter: any = {};
  const now = new Date();

  if (period === 'day') {
    const today = new Date(now);
    today.setHours(0, 0, 0, 0);
    dateFilter = { gte: today };
  } else if (period === 'week') {
    const weekAgo = new Date(now);
    weekAgo.setDate(weekAgo.getDate() - 7);
    dateFilter = { gte: weekAgo };
  } else if (period === 'month') {
    const monthAgo = new Date(now);
    monthAgo.setMonth(monthAgo.getMonth() - 1);
    dateFilter = { gte: monthAgo };
  } else if (period === 'year') {
    const yearAgo = new Date(now);
    yearAgo.setFullYear(yearAgo.getFullYear() - 1);
    dateFilter = { gte: yearAgo };
  } else if (period === 'all') {
    const SEASON_SPLIT_DATE = new Date('2026-02-14T19:00:00.000Z');
    dateFilter = { gte: SEASON_SPLIT_DATE }; // Faqat Joriy mavsum (15-fevraldan keyin) xatoliklari
  }

  if (startDate) dateFilter.gte = new Date(startDate as string);
  if (endDate) dateFilter.lte = new Date(endDate as string);

  // Get all errors for this worker
  const errors = await prisma.taskError.findMany({
    where: {
      workerId: workerId,
      date: Object.keys(dateFilter).length > 0 ? dateFilter : undefined,
    },
    include: {
      task: {
        select: {
          id: true,
          title: true,
        },
      },
    },
    orderBy: {
      date: 'desc',
    },
  });

  const totalErrors = errors.length;
  const totalErrorAmount = errors.reduce((sum: number, error: any) => sum + Number(error.amount), 0);

  // Group by stage
  const errorsByStage: Record<string, { count: number; totalAmount: number }> = {};
  errors.forEach((error: any) => {
    if (!errorsByStage[error.stageName]) {
      errorsByStage[error.stageName] = { count: 0, totalAmount: 0 };
    }
    errorsByStage[error.stageName].count += 1;
    errorsByStage[error.stageName].totalAmount += Number(error.amount);
  });

  res.json({
    period,
    totalErrors,
    totalErrorAmount,
    errorsByStage: Object.entries(errorsByStage).map(([stageName, stats]) => ({
      stageName,
      count: stats.count,
      totalAmount: stats.totalAmount,
    })),
    errors: errors.map((error: any) => ({
      id: error.id,
      taskTitle: error.task.title,
      stageName: error.stageName,
      amount: Number(error.amount),
      comment: error.comment,
      date: error.date,
    })),
  });
});

// GET /api/workers/:id/client-bonuses - Mijozga biriktirilgan xodim uchun foyda-bonus yozuvlari
router.get('/:id/client-bonuses', requireAuth(), async (req: AuthRequest, res) => {
  try {
    const workerId = parseInt(req.params.id);
    if (req.user?.role !== 'ADMIN' && req.user?.id !== workerId) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    const bonuses = await (prisma as any).clientAssignmentBonus.findMany({
      where: { userId: workerId },
      include: {
        client: { select: { id: true, name: true } },
        task: { select: { id: true, title: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    const totalBonusUzs = bonuses.reduce((sum: number, b: any) => sum + Number(b.bonusUzs || 0), 0);
    const balance = await getClientBonusBalance(prisma, workerId);

    res.json({
      totalBonusUzs,
      paidBonusUzs: Number(balance.paidUzs),
      balanceBonusUzs: Number(balance.balanceUzs),
      bonuses: bonuses.map((b: any) => ({
        id: b.id,
        taskId: b.taskId,
        taskTitle: b.task?.title,
        clientId: b.clientId,
        clientName: b.client?.name,
        dealAmountUzs: Number(b.dealAmountUzs),
        taxUzs: Number(b.taxUzs),
        certifierFeeUzs: Number(b.certifierFeeUzs),
        otherWorkersFeeUzs: Number(b.otherWorkersFeeUzs),
        profitUzs: Number(b.profitUzs),
        bonusUzs: Number(b.bonusUzs),
        createdAt: b.createdAt,
      })),
    });
  } catch (error: any) {
    console.error('Error fetching client assignment bonuses:', error);
    res.status(500).json({ error: error.message || 'Xatolik yuz berdi' });
  }
});

// GET /api/workers/:id/client-bonuses/:bonusId - Bonus qanday hisoblanganini bosqichma-bosqich ko'rsatish
router.get('/:id/client-bonuses/:bonusId', requireAuth(), async (req: AuthRequest, res) => {
  try {
    const workerId = parseInt(req.params.id);
    const bonusId = parseInt(req.params.bonusId);
    if (!Number.isInteger(workerId) || !Number.isInteger(bonusId)) {
      return res.status(400).json({ error: 'Noto\'g\'ri ID' });
    }
    if (req.user?.role !== 'ADMIN' && req.user?.id !== workerId) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    const bonus = await prisma.clientAssignmentBonus.findFirst({
      where: { id: bonusId, userId: workerId },
      include: {
        client: { select: { id: true, name: true } },
        task: { select: { id: true, title: true } },
      },
    });
    if (!bonus) return res.status(404).json({ error: 'Bonus topilmadi' });

    // Qatorlar (stavkalar, ishchilar haqi) saqlanmagan — joriy ma'lumotdan qayta hisoblanadi.
    // Saqlangan jami summalar asosiy; farq bo'lsa frontend ogohlantiradi.
    const breakdown = await computeClientAssignmentBonusBreakdown(prisma, bonus.taskId);
    const num = (v: Prisma.Decimal | null | undefined) => (v == null ? null : Number(v));

    res.json({
      id: bonus.id,
      taskId: bonus.taskId,
      taskTitle: bonus.task?.title,
      clientId: bonus.clientId,
      clientName: bonus.client?.name,
      createdAt: bonus.createdAt,
      stored: {
        dealAmountUzs: Number(bonus.dealAmountUzs),
        taxUzs: Number(bonus.taxUzs),
        certifierFeeUzs: Number(bonus.certifierFeeUzs),
        otherWorkersFeeUzs: Number(bonus.otherWorkersFeeUzs),
        profitUzs: Number(bonus.profitUzs),
        bonusUzs: Number(bonus.bonusUzs),
      },
      breakdown: breakdown && {
        contractPaymentType: breakdown.contractPaymentType,
        deal: {
          amount: num(breakdown.deal.amount),
          currency: breakdown.deal.currency,
          exchangeRate: num(breakdown.deal.exchangeRate),
          amountUzs: Number(breakdown.deal.amountUzs),
        },
        tax: {
          ratePercent: Number(breakdown.tax.ratePercent),
          baseUzs: Number(breakdown.tax.baseUzs),
          amountUzs: Number(breakdown.tax.amountUzs),
        },
        certifier: {
          configCreatedAt: breakdown.certifier.configCreatedAt,
          st1Uzs: Number(breakdown.certifier.st1Uzs),
          fitoUzs: Number(breakdown.certifier.fitoUzs),
          aktUzs: Number(breakdown.certifier.aktUzs),
          fumigationUzs: Number(breakdown.certifier.fumigationUzs),
          amountUzs: Number(breakdown.certifier.amountUzs),
        },
        otherWorkers: {
          amountUzs: Number(breakdown.otherWorkers.amountUzs),
          lines: breakdown.otherWorkers.lines.map((l) => ({
            kpiLogId: l.kpiLogId,
            userId: l.userId,
            userName: l.userName,
            stageName: l.stageName,
            amount: Number(l.amount),
            currency: l.currency,
            amountUzs: num(l.amountUzs),
            excludedReason: l.excludedReason,
          })),
        },
        profitBeforeClampUzs: Number(breakdown.profitBeforeClampUzs),
        profitUzs: Number(breakdown.profitUzs),
        bonusSharePercent: Number(breakdown.bonusSharePercent),
        bonusUzs: Number(breakdown.bonusUzs),
      },
    });
  } catch (error: any) {
    console.error('Error fetching client assignment bonus detail:', error);
    res.status(500).json({ error: error.message || 'Xatolik yuz berdi' });
  }
});

// GET /api/workers/:id/current-earnings - Get detailed breakdown of current season earnings
router.get('/:id/current-earnings', requireAuth(), requireSelfOrAdmin('id'), async (req, res) => {
  try {
    const workerId = parseInt(req.params.id);
    const { period = 'month', startDate, endDate } = req.query;

    let dateFilter: any = {};
    const now = new Date();

    if (period === 'day') {
      const today = new Date(now);
      today.setHours(0, 0, 0, 0);
      dateFilter = { gte: today };
    } else if (period === 'week') {
      const weekAgo = new Date(now);
      weekAgo.setDate(weekAgo.getDate() - 7);
      dateFilter = { gte: weekAgo };
    } else if (period === 'month') {
      const monthAgo = new Date(now);
      monthAgo.setMonth(monthAgo.getMonth() - 1);
      dateFilter = { gte: monthAgo };
    } else if (period === 'year') {
      const yearAgo = new Date(now);
      yearAgo.setFullYear(yearAgo.getFullYear() - 1);
      dateFilter = { gte: yearAgo };
    }

    if (startDate) dateFilter.gte = new Date(startDate as string);
    if (endDate) dateFilter.lte = new Date(endDate as string);

    const SEASON_SPLIT_DATE = new Date('2026-02-14T19:00:00.000Z');
    let currentStartDate = SEASON_SPLIT_DATE;
    if (dateFilter.gte && dateFilter.gte > SEASON_SPLIT_DATE) {
       currentStartDate = dateFilter.gte;
    }

    const logs = await prisma.kpiLog.findMany({
      where: {
        userId: workerId,
        createdAt: {
          gte: currentStartDate,
          ...(dateFilter.lte ? { lte: dateFilter.lte } : {})
        }
      },
      include: {
        task: {
          select: {
            id: true,
            title: true,
          }
        }
      },
      orderBy: {
        createdAt: 'desc'
      }
    });

    res.json(logs.map(log => {
      const amountUzs = Number((log as any).amount_uzs || (log as any).convertedUzsAmount || 0);
      const amountUsd = Number((log as any).amount_original || (log as any).amount || 0);
      
      let finalAmount = amountUzs;
      if (!finalAmount && amountUsd) {
         finalAmount = amountUsd * 12000; // Fallback rate
      }

      return {
        id: log.id,
        taskId: log.taskId,
        taskTitle: log.task?.title || `Task #${log.taskId}`,
        stageName: log.stageName,
        amount: finalAmount,
        currency: 'UZS',
        createdAt: log.createdAt,
      };
    }));
  } catch (error: any) {
    console.error('Error fetching current earnings:', error);
    res.status(500).json({ error: error.message || 'Xatolik yuz berdi' });
  }
});

// GET /api/workers/:id/participations - Get all task participations
router.get('/:id/participations', requireAuth(), requireSelfOrAdmin('id'), async (req, res) => {
  try {
    const workerId = parseInt(req.params.id);
    const { period = 'month', startDate, endDate } = req.query;

    let dateFilter: any = {};
    const now = new Date();

    if (period === 'day') {
      const today = new Date(now);
      today.setHours(0, 0, 0, 0);
      dateFilter = { gte: today };
    } else if (period === 'week') {
      const weekAgo = new Date(now);
      weekAgo.setDate(weekAgo.getDate() - 7);
      dateFilter = { gte: weekAgo };
    } else if (period === 'month') {
      const monthAgo = new Date(now);
      monthAgo.setMonth(monthAgo.getMonth() - 1);
      dateFilter = { gte: monthAgo };
    } else if (period === 'year') {
      const yearAgo = new Date(now);
      yearAgo.setFullYear(yearAgo.getFullYear() - 1);
      dateFilter = { gte: yearAgo };
    }

    if (startDate) dateFilter.gte = new Date(startDate as string);
    if (endDate) dateFilter.lte = new Date(endDate as string);

    const completedStages = await prisma.taskStage.findMany({
      where: {
        assignedToId: workerId,
        status: 'TAYYOR',
        completedAt: Object.keys(dateFilter).length > 0 ? dateFilter : undefined,
      },
      include: {
        task: {
          select: {
            id: true,
            title: true
          }
        }
      },
      orderBy: {
        completedAt: 'desc'
      }
    });

    res.json(completedStages);
  } catch (error: any) {
    console.error('Error fetching participations:', error);
    res.status(500).json({ error: error.message || 'Xatolik yuz berdi' });
  }
});

// GET /api/workers/:id/contributions - Get worker contributions for the last year
router.get('/:id/contributions', requireAuth(), requireSelfOrAdmin('id'), async (req, res) => {
  try {
    const workerId = parseInt(req.params.id);

    const yearAgo = new Date();
    yearAgo.setFullYear(yearAgo.getFullYear() - 1);
    yearAgo.setHours(0, 0, 0, 0);

    const completedStages = await prisma.taskStage.findMany({
      where: {
        assignedToId: workerId,
        status: 'TAYYOR',
        completedAt: {
          gte: yearAgo,
        },
      },
      select: {
        completedAt: true,
      },
    });

    const contributionMap: Record<string, number> = {};

    completedStages.forEach((stage) => {
      if (stage.completedAt) {
        // format date to YYYY-MM-DD
        const dateStr = stage.completedAt.toISOString().split('T')[0];
        contributionMap[dateStr] = (contributionMap[dateStr] || 0) + 1;
      }
    });

    // First find max
    let maxCount = 1;
    for (const key in contributionMap) {
      if (contributionMap[key] > maxCount) maxCount = contributionMap[key];
    }

    const getLevel = (count: number) => {
      if (count === 0) return 0;
      // Using fixed thresholds is often better for predictability, but relative is okay too.
      // Let's use standard thresholds: 1-3 (1), 4-7 (2), 8-15 (3), 16+ (4)
      if (count <= 3) return 1;
      if (count <= 7) return 2;
      if (count <= 15) return 3;
      return 4;
    };

    // Generate all dates in the last year to ensure the calendar fills up properly
    const fullContributions: { date: string; count: number; level: number }[] = [];
    const currentDate = new Date(yearAgo);
    const today = new Date();
    
    while (currentDate <= today) {
      const dateStr = currentDate.toISOString().split('T')[0];
      const count = contributionMap[dateStr] || 0;
      fullContributions.push({
        date: dateStr,
        count,
        level: getLevel(count),
      });
      currentDate.setDate(currentDate.getDate() + 1);
    }

    res.json(fullContributions);
  } catch (error: any) {
    console.error('Error fetching contributions:', error);
    res.status(500).json({ error: error.message || 'Xatolik yuz berdi' });
  }
});

export default router;

