import { Router, Response } from 'express';
import { prisma } from '../prisma';
import { z } from 'zod';
import { AuthRequest, requireAuth } from '../middleware/auth';
import { Prisma, Currency, ExchangeSource } from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';
import { getLatestExchangeRate, getExchangeRate } from '../services/exchange-rate';
import { validateMonetaryFields, calculateAmountUzs } from '../services/monetary-validation';
import { applySelfSalaryRestrictions, canViewTransaction, canWorkerDeleteTransaction, uzsOnlyError } from './transactions.guards';
import { buildTransactionListArgs } from './transactions.query';
import { getClientBonusBalance } from '../services/client-assignment-bonus';
import { getMedalBonusBalance } from '../services/medal-bonus';
import { amountInUzs, toMoneyNumber, warnSkippedUzs, ZERO } from '../utils/money';

const router = Router();

/**
 * SALARY transaksiyaga mos keladigan WorkerPayment yozuvini topib o'chiradi.
 * Ikkalasini bog'lovchi ustun yo'q, shuning uchun ishchi, valyuta va summa bo'yicha qidiramiz.
 */
async function deleteMatchingWorkerPayment(
  client: Prisma.TransactionClient,
  transaction: {
    workerId: number;
    amount: Prisma.Decimal;
    originalAmount: Prisma.Decimal | null;
    currency: Currency;
    originalCurrency: Currency | null;
  }
) {
  const amount = new Prisma.Decimal(transaction.originalAmount ?? transaction.amount);
  const currency = transaction.originalCurrency ?? transaction.currency;

  const where: Prisma.WorkerPaymentWhereInput = {
    workerId: transaction.workerId,
    paidCurrency: currency,
  };
  if (currency === 'USD') {
    where.paidAmountUsd = { equals: amount };
  } else {
    where.paidAmountUzs = { equals: amount };
  }

  // Vaqti bo'yicha mos kelishi shart emas, oxirgi yaratilgan mos summani topamiz
  const matching = await client.workerPayment.findFirst({
    where,
    orderBy: { createdAt: 'desc' },
  });

  if (matching) {
    await client.workerPayment.delete({ where: { id: matching.id } });
  }
  return matching;
}

class BonusBalanceError extends Error {}

/** Ish haqidan alohida hisoblanadigan bonus manbalari (oylik/WorkerPayment'ga ta'sir qilmaydi) */
const isBonusSource = (source?: string | null): boolean =>
  source === 'CLIENT_BONUS' || source === 'MEDAL_BONUS';

/** CLIENT_BONUS / MEDAL_BONUS to'lovi bonus qoldig'idan oshmasligini tranzaksiya ichida tekshiradi */
async function assertBonusBalance(
  tx: Prisma.TransactionClient,
  data: { type: string; salarySource?: string; workerId?: number },
  amountUzs: Decimal,
  excludeTransactionId?: number
) {
  if (data.type !== 'SALARY') return;
  if (data.salarySource === 'CLIENT_BONUS') {
    const bonus = await getClientBonusBalance(tx, data.workerId!, excludeTransactionId);
    if (amountUzs.greaterThan(bonus.balanceUzs)) {
      throw new BonusBalanceError(`Biriktirilgan mijozdan bonus qoldig'i yetarli emas (qoldiq: ${bonus.balanceUzs.toFixed(2)} so'm)`);
    }
  } else if (data.salarySource === 'MEDAL_BONUS') {
    const bonus = await getMedalBonusBalance(tx, data.workerId!, excludeTransactionId);
    if (amountUzs.greaterThan(bonus.balanceUzs)) {
      throw new BonusBalanceError(`Medal bonusi qoldig'i yetarli emas (qoldiq: ${bonus.balanceUzs.toFixed(2)} so'm)`);
    }
  }
}

/** Bonus tekshiruvi xatolarini HTTP javobiga o'giradi; boshqa xatolar qayta tashlanadi */
function bonusErrorResponse(err: unknown, res: Response): boolean {
  if (err instanceof BonusBalanceError) {
    res.status(400).json({ error: err.message });
    return true;
  }
  if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2034') {
    res.status(409).json({ error: "Bir vaqtda boshqa to'lov kiritildi, qayta urinib ko'ring" });
    return true;
  }
  return false;
}

const bonusTxOptions = (data: { salarySource?: string }) =>
  isBonusSource(data.salarySource) ? { isolationLevel: Prisma.TransactionIsolationLevel.Serializable } : undefined;

const baseSchema = z.object({
  type: z.enum(['INCOME', 'EXPENSE', 'SALARY']),
  amount: z.number().positive(),
  currency: z.enum(['USD', 'UZS']), // Original currency
  exchangeRate: z.number().positive().optional(), // Optional - will auto-fetch if not provided
  exchangeSource: z.enum(['CBU', 'MANUAL']).optional(), // Optional - defaults to CBU
  paymentMethod: z.enum(['CASH', 'CARD']).optional(),
  comment: z.string().optional(),
  date: z.coerce.date(),
  clientId: z.number().optional(),
  workerId: z.number().optional(),
  salarySource: z.enum(['SALARY', 'CLIENT_BONUS', 'MEDAL_BONUS']).optional(),
  expenseCategory: z.string().optional(),
  taskId: z.number().optional(),
  branchId: z.number().optional(),
  virtualCardId: z.number().optional().nullable(),
});

router.get('/', requireAuth(), async (req: AuthRequest, res) => {
  if (!req.user) return res.status(401).json({ error: 'Unauthorized' });
  const args = buildTransactionListArgs(req.query, req.user);
  if (!args.ok) return res.status(400).json({ error: args.error });

  const [items, total] = await Promise.all([
    prisma.transaction.findMany({
      where: args.where,
      include: {
        client: { select: { id: true, name: true } },
        worker: { select: { id: true, name: true } },
      },
      orderBy: { date: 'desc' },
      skip: args.skip,
      take: args.take,
    }),
    prisma.transaction.count({ where: args.where }),
  ]);

  res.json({ data: items, total, page: args.page, totalPages: Math.max(1, Math.ceil(total / args.take)) });
});

// Kompaniyaning oylik kirimi, xarajati va foydasi — faqat admin
router.get('/stats/monthly', requireAuth('ADMIN'), async (req: AuthRequest, res) => {
  try {
    const { view, currency } = req.query; // 'accounting' or 'operational' (default: accounting)
    const useAccountingView = view !== 'operational';

  const now = new Date();
  // Current month: from first day of current month to end of current month
  const currentMonthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  currentMonthStart.setHours(0, 0, 0, 0);
  const currentMonthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0);
  currentMonthEnd.setHours(23, 59, 59, 999);

  // Last month: from first day of last month to end of last month
  const lastMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  lastMonthStart.setHours(0, 0, 0, 0);
  const lastMonthEnd = new Date(now.getFullYear(), now.getMonth(), 0);
  lastMonthEnd.setHours(23, 59, 59, 999);

  // Build where clause with currency filter
  const currentMonthWhere: any = {
    date: { gte: currentMonthStart, lte: currentMonthEnd },
  };
  const lastMonthWhere: any = {
    date: { gte: lastMonthStart, lte: lastMonthEnd },
  };

  if (currency) {
    currentMonthWhere.currency_universal = currency;
    lastMonthWhere.currency_universal = currency;
  }

  // Get transactions for current month
  const currentMonthTransactions = await prisma.transaction.findMany({
    where: currentMonthWhere,
    select: {
      id: true,
      type: true,
      amount_original: true,
      currency_universal: true,
      exchange_rate: true,
      exchange_source: true,
      amount_uzs: true,
      convertedUzsAmount: true,
      amount: true,
      currency: true,
      exchangeRate: true,
      date: true,
    },
  });

  // Get transactions for last month
  const lastMonthTransactions = await prisma.transaction.findMany({
    where: lastMonthWhere,
    select: {
      id: true,
      type: true,
      amount_original: true,
      currency_universal: true,
      exchange_rate: true,
      exchange_source: true,
      amount_uzs: true,
      convertedUzsAmount: true,
      amount: true,
      currency: true,
      exchangeRate: true,
      date: true,
    },
  });

  // Calculate stats using amount_uzs (accounting base currency)
  // So'mdagi yig'indi Decimal'da; javob chegarasida number. So'mga o'girib bo'lmaydigan
  // qator (USD, kurs yo'q) so'm deb qo'shilmaydi.
  const calculateStats = (transactions: typeof currentMonthTransactions, label: string) => {
    let income = ZERO;
    let expense = ZERO;
    let salary = ZERO;
    let skipped = 0;
    const exchangeRates = new Set<string>();

    for (const tx of transactions) {
      const amount = amountInUzs(tx);

      // Track exchange rates used
      if (tx.exchange_rate) {
        exchangeRates.add(`${tx.exchange_rate}-${tx.exchange_source || 'CBU'}`);
      }

      if (!amount) {
        skipped++;
        continue;
      }
      if (tx.type === 'INCOME') {
        income = income.plus(amount);
      } else if (tx.type === 'EXPENSE') {
        expense = expense.plus(amount);
      } else if (tx.type === 'SALARY') {
        salary = salary.plus(amount);
      }
    }
    warnSkippedUzs(`transactions stats (${label})`, skipped);

    return {
      income: toMoneyNumber(income),
      expense: toMoneyNumber(expense),
      salary: toMoneyNumber(salary),
      exchangeRates: Array.from(exchangeRates),
    };
  };

  const current = calculateStats(currentMonthTransactions, 'current month');
  const last = calculateStats(lastMonthTransactions, 'last month');

  const totalExpense = current.expense + current.salary;
  const net = current.income - totalExpense;

  const lastTotalExpense = last.expense + last.salary;
  const lastNet = last.income - lastTotalExpense;

  // Calculate percentage changes
  const incomeChange = last.income > 0 ? ((current.income - last.income) / last.income) * 100 : (current.income > 0 ? 100 : 0);
  const expenseChange = lastTotalExpense > 0 ? ((totalExpense - lastTotalExpense) / lastTotalExpense) * 100 : (totalExpense > 0 ? 100 : 0);
  const netChange = lastNet !== 0 ? ((net - lastNet) / Math.abs(lastNet)) * 100 : (net !== 0 ? (net > 0 ? 100 : -100) : 0);

  // Calculate operational view (USD) if requested
  let operational: any = null;
  if (!useAccountingView) {
    // For operational view, convert UZS amounts to USD using current rate
    try {
      const currentUsdToUzsRate = await getLatestExchangeRate('USD', 'UZS');
      const usdRate = Number(currentUsdToUzsRate);
      
      operational = {
        income: {
          current: current.income / usdRate,
          change: incomeChange, // Percentage change is same
        },
        expense: {
          current: totalExpense / usdRate,
          change: expenseChange,
        },
        net: {
          current: net / usdRate,
          change: netChange,
        },
        currency: 'USD',
      };
    } catch (error) {
      console.error('Error calculating operational view:', error);
    }
  }

  res.json({
    view: useAccountingView ? 'accounting' : 'operational',
    accounting: {
      currency: 'UZS',
      income: {
        current: current.income,
        change: incomeChange,
      },
      expense: {
        current: totalExpense,
        change: expenseChange,
      },
      net: {
        current: net,
        change: netChange,
      },
    },
    ...(operational && { operational }),
    metadata: {
      exchangeRatesUsed: current.exchangeRates.map(rate => {
        const [value, source] = rate.split('-');
        return { rate: parseFloat(value), source };
      }),
      transactionCount: {
        current: currentMonthTransactions.length,
        last: lastMonthTransactions.length,
      },
      filters: {
        currency: currency || null,
      },
    },
  });
  } catch (error: any) {
    console.error('Error fetching monthly stats:', error);
    res.status(500).json({ 
      error: 'Oylik statistikani yuklashda xatolik yuz berdi',
      details: error.message 
    });
  }
});

// Get worker salary statistics (for ADMIN only)
router.get('/worker-stats', requireAuth('ADMIN'), async (req: AuthRequest, res) => {
  try {
    // KPI jami ishlab topilgan summa — aggregate bilan (findMany o'rniga)
    const kpiAgg = await prisma.kpiLog.aggregate({
      _sum: {
        amount_uzs: true,
      },
    });
    // Fallback: agar amount_uzs bo'sh bo'lsa, convertedUzsAmount yoki amount dan olamiz
    let totalEarned = Number(kpiAgg._sum.amount_uzs || 0);
    if (totalEarned === 0) {
      // Fallback — faqat agar amount_uzs hech qachon to'ldirilmagan bo'lsa
      const kpiFallback = await prisma.kpiLog.aggregate({
        _sum: {
          convertedUzsAmount: true,
          amount: true,
        },
      });
      totalEarned = Number(kpiFallback._sum.convertedUzsAmount || kpiFallback._sum.amount || 0);
    }

    // SALARY transaksiyalari jami to'langan summa — aggregate bilan (findMany o'rniga)
    const salaryAgg = await prisma.transaction.aggregate({
      where: {
        type: 'SALARY',
        // Biriktirilgan mijozdan bonus to'lovlari ish haqi hisobiga kirmaydi
        OR: [{ salarySource: null }, { salarySource: 'SALARY' }],
      },
      _sum: {
        amount_uzs: true,
      },
    });
    let totalPaid = Number(salaryAgg._sum.amount_uzs || 0);
    if (totalPaid === 0) {
      const salaryFallback = await prisma.transaction.aggregate({
        where: { type: 'SALARY', OR: [{ salarySource: null }, { salarySource: 'SALARY' }] },
        _sum: {
          convertedUzsAmount: true,
          amount: true,
        },
      });
      totalPaid = Number(salaryFallback._sum.convertedUzsAmount || salaryFallback._sum.amount || 0);
    }

    // Calculate total pending
    const totalPending = totalEarned - totalPaid;

    res.json({
      totalEarned,
      totalPaid,
      totalPending,
    });
  } catch (error: any) {
    console.error('Error fetching worker stats:', error);
    res.status(500).json({ 
      error: 'Ish xaqi statistikasini yuklashda xatolik yuz berdi',
      details: error.message 
    });
  }
});

router.post('/', requireAuth(), async (req: AuthRequest, res) => {
  const parsed = baseSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const currencyError = uzsOnlyError(parsed.data.currency);
  if (currencyError) return res.status(400).json({ error: currencyError });

  const data = parsed.data;

  // Admin bo'lmagan xodim faqat o'ziga tegishli ish haqi yozuvini qo'sha oladi
  if (req.user?.role !== 'ADMIN') {
    if (!req.user) return res.status(401).json({ error: 'Unauthorized' });
    const restrictionError = applySelfSalaryRestrictions(data, req.user.id);
    if (restrictionError) return res.status(403).json({ error: restrictionError });
  }

  // Validation by type
  // INCOME uchun clientId majburiy, lekin konvertatsiya uchun istisno (comment'da "Konvertatsiya" bo'lsa)
  if (data.type === 'INCOME' && !data.clientId && !data.comment?.includes('Konvertatsiya')) {
    return res.status(400).json({ error: 'clientId required for INCOME' });
  }
  if (data.type === 'EXPENSE' && !data.expenseCategory) {
    return res.status(400).json({ error: 'expenseCategory required for EXPENSE' });
  }
  if (data.type === 'SALARY' && !data.workerId) {
    return res.status(400).json({ error: 'workerId required for SALARY' });
  }

  const originalCurrency: Currency = (data.currency as Currency) || 'UZS';

  const originalAmount = new Decimal(data.amount);
  const exchangeSource: ExchangeSource = (data.exchangeSource as ExchangeSource) || 'CBU';

  let exchangeRate: Decimal;
  if (originalCurrency === 'USD') {
    if (data.exchangeRate) {
      exchangeRate = new Decimal(data.exchangeRate);
    } else {
      try {
        const fetchedRate = await getExchangeRate(data.date, 'USD', 'UZS');
        exchangeRate = new Decimal(fetchedRate);
      } catch (err) {
        exchangeRate = new Decimal(12800);
      }
    }
  } else {
    exchangeRate = new Decimal(1);
  }

  // Calculate converted UZS amount
  const amountUzs = calculateAmountUzs(originalAmount, originalCurrency, exchangeRate);

  // Validate universal monetary fields
  const validation = validateMonetaryFields({
    amount_original: originalAmount,
    currency: originalCurrency,
    exchange_rate: exchangeRate,
    amount_uzs: amountUzs,
  });

  if (!validation.isValid) {
    return res.status(400).json({
      error: 'Monetary validation failed',
      details: validation.errors,
    });
  }

  // Transaction yaratish va balansni yangilash
  let result;
  try {
  result = await prisma.$transaction(async (tx) => {
    await assertBonusBalance(tx, data, amountUzs);
    // Transaction yaratish
    const created = await tx.transaction.create({
      data: {
        type: data.type,
        // Keep old fields for backward compatibility
        amount: originalAmount,
        currency: originalCurrency,
        originalAmount,
        originalCurrency,
        exchangeRate,
        convertedUzsAmount: amountUzs,
        // Universal monetary fields
        amount_original: originalAmount,
        currency_universal: originalCurrency,
        exchange_rate: exchangeRate,
        amount_uzs: amountUzs,
        exchange_source: exchangeSource,
        paymentMethod: data.paymentMethod ?? null,
        comment: data.comment,
        date: data.date,
        clientId: data.clientId ?? null,
        workerId: data.workerId ?? null,
        expenseCategory: data.expenseCategory ?? null,
        taskId: data.taskId ?? null,
        branchId: data.branchId ?? null,
        virtualCardId: data.virtualCardId ?? null,
        salarySource: data.type === 'SALARY' ? data.salarySource ?? 'SALARY' : null,
      },
    });

    // Balansni yangilash (faqat paymentMethod bo'lsa)
    // Physical balances should always be tracked in their original currency
    if (data.paymentMethod) {
      const amount = originalAmount; // Use original amount for balance updates
      const balanceChange = data.type === 'INCOME' ? amount : amount.negated();

      // Balansni topish yoki yaratish
      const existingBalance = await tx.accountBalance.findUnique({
          where: {
            type_currency: {
              type: data.paymentMethod,
              currency: originalCurrency,
            },
          },
      });

      if (existingBalance) {
        // Mavjud balansni yangilash
        const newBalance = new Prisma.Decimal(existingBalance.balance).plus(balanceChange);
        await tx.accountBalance.update({
          where: { id: existingBalance.id },
          data: { balance: newBalance },
        });
      } else {
        // Yangi balans yaratish
        await tx.accountBalance.create({
          data: {
            type: data.paymentMethod,
            currency: originalCurrency, // Always use original currency for tracking physical balances
            balance: balanceChange,
          },
        });
      }
    }

    return created;
  }, bonusTxOptions(data));
  } catch (err) {
    if (bonusErrorResponse(err, res)) return;
    throw err;
  }

  // If this is a SALARY transaction, also create a WorkerPayment record
  let workerPaymentWarning: string | undefined;
  if (data.type === 'SALARY' && data.workerId && !isBonusSource(data.salarySource)) {
    try {
      const { createWorkerPayment } = await import('../services/worker-payment');
      await createWorkerPayment(
        data.workerId,
        originalCurrency,
        originalAmount,
        {
          exchangeRate: originalCurrency === 'UZS' ? undefined : exchangeRate,
          paymentDate: data.date,
          comment: data.comment || undefined,
        }
      );
    } catch (error) {
      console.error('Failed to create WorkerPayment record for SALARY transaction:', error);
      // Transaksiya saqlanib bo'lgan, shuning uchun uni bekor qilmaymiz —
      // ammo qarz kamaymaganini foydalanuvchi bilishi kerak
      workerPaymentWarning =
        'Transaksiya saqlandi, lekin ishchining oylik yozuvi yaratilmadi — qarz kamaymadi.';
    }
  }

  res.status(201).json(workerPaymentWarning ? { ...result, workerPaymentWarning } : result);
});

router.get('/:id', requireAuth(), async (req: AuthRequest, res) => {
  if (!req.user) return res.status(401).json({ error: 'Unauthorized' });
  const id = Number(req.params.id);
  const item = await prisma.transaction.findUnique({
    where: { id },
    // To'liq mijoz/xodim qatori (oylik, qarz, kredit limiti) emas — faqat ko'rsatish uchun kerakli maydonlar
    include: {
      client: { select: { id: true, name: true } },
      worker: { select: { id: true, name: true } },
    },
  });
  if (!item) return res.status(404).json({ error: 'Not found' });
  // Ro'yxatdagi qoida bilan bir xil: xodim faqat o'ziga tegishli yozuvni ko'radi
  if (!canViewTransaction(item, req.user)) return res.status(403).json({ error: 'Ruxsat yo\'q' });
  res.json(item);
});

router.put('/:id', requireAuth('ADMIN'), async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  
  // Eski transaction'ni olish
  const oldTransaction = await prisma.transaction.findUnique({
    where: { id },
  });
  
  if (!oldTransaction) {
    return res.status(404).json({ error: 'Transaction topilmadi' });
  }

  // Prevent exchange_rate updates on existing transactions (immutability)
  if (req.body.exchangeRate !== undefined) {
    return res.status(400).json({ 
      error: 'Cannot update exchange_rate on existing transaction. Exchange rates are immutable after save.' 
    });
  }

  const parsed = baseSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const currencyError = uzsOnlyError(parsed.data.currency);
  if (currencyError) return res.status(400).json({ error: currencyError });

  const data = parsed.data;
  if (data.type === 'INCOME' && !data.clientId) {
    return res.status(400).json({ error: 'clientId required for INCOME' });
  }
  if (data.type === 'EXPENSE' && !data.expenseCategory) {
    return res.status(400).json({ error: 'expenseCategory required for EXPENSE' });
  }
  if (data.type === 'SALARY' && !data.workerId) {
    return res.status(400).json({ error: 'workerId required for SALARY' });
  }

  const originalCurrency: Currency = (data.currency as Currency) || 'UZS';

  const originalAmount = new Decimal(data.amount);
  const exchangeSource: ExchangeSource = (data.exchangeSource as ExchangeSource) || 'CBU';

  let exchangeRate: Decimal;
  if (originalCurrency === 'USD') {
    if (oldTransaction.exchangeRate) {
      exchangeRate = new Decimal(oldTransaction.exchangeRate);
    } else {
      try {
        const fetchedRate = await getExchangeRate(data.date, 'USD', 'UZS');
        exchangeRate = new Decimal(fetchedRate);
      } catch (err) {
        exchangeRate = new Decimal(12800);
      }
    }
  } else {
    exchangeRate = new Decimal(1);
  }

  const amountUzs = calculateAmountUzs(originalAmount, originalCurrency, exchangeRate);

  const validation = validateMonetaryFields({
    amount_original: originalAmount,
    currency: originalCurrency,
    exchange_rate: exchangeRate,
    amount_uzs: amountUzs,
  });

  if (!validation.isValid) {
    return res.status(400).json({
      error: 'Monetary validation failed',
      details: validation.errors,
    });
  }

  // Transaction yangilash va balansni to'g'rilash
  let result;
  try {
  result = await prisma.$transaction(async (tx) => {
    await assertBonusBalance(tx, data, amountUzs, id);
    // Eski balansni qaytarish (agar paymentMethod bo'lsa)
    if (oldTransaction.paymentMethod) {
      const oldAmount = new Prisma.Decimal(oldTransaction.originalAmount || oldTransaction.amount);
      const oldCurrency = oldTransaction.originalCurrency || oldTransaction.currency;
      const oldBalanceChange = oldTransaction.type === 'INCOME' 
        ? oldAmount.negated() 
        : oldAmount;

      const oldBalance = await tx.accountBalance.findUnique({
        where: {
          type_currency: {
            type: oldTransaction.paymentMethod,
            currency: oldCurrency,
          },
        },
      });

      if (oldBalance) {
        const newBalance = new Prisma.Decimal(oldBalance.balance).plus(oldBalanceChange);
        await tx.accountBalance.update({
          where: { id: oldBalance.id },
          data: { balance: newBalance },
        });
      }
    }

    // Transaction yangilash
    const updated = await tx.transaction.update({
      where: { id },
      data: {
        type: data.type,
        // Keep old fields for backward compatibility
        amount: originalAmount,
        currency: originalCurrency,
        originalAmount,
        originalCurrency,
        exchangeRate,
        convertedUzsAmount: amountUzs,
        // Universal monetary fields
        amount_original: originalAmount,
        currency_universal: originalCurrency,
        exchange_rate: exchangeRate,
        amount_uzs: amountUzs,
        exchange_source: exchangeSource,
        paymentMethod: data.paymentMethod ?? null,
        comment: data.comment,
        date: data.date,
        clientId: data.clientId ?? null,
        workerId: data.workerId ?? null,
        expenseCategory: data.expenseCategory ?? null,
        // Forma ish va filialni yubormaydi: yuborilmagani o'z holicha qoladi, bog'lanish uzilmaydi
        taskId: data.taskId,
        branchId: data.branchId,
        virtualCardId: data.virtualCardId ?? null,
        salarySource: data.type === 'SALARY' ? data.salarySource ?? 'SALARY' : null,
      },
    });

    // Yangi balansni yangilash (agar paymentMethod bo'lsa)
    if (data.paymentMethod) {
      const newAmount = originalAmount;
      const newBalanceChange = data.type === 'INCOME' ? newAmount : newAmount.negated();

      const existingBalance = await tx.accountBalance.findUnique({
          where: {
            type_currency: {
              type: data.paymentMethod,
              currency: originalCurrency,
            },
          },
      });

      if (existingBalance) {
        const newBalance = new Prisma.Decimal(existingBalance.balance).plus(newBalanceChange);
        await tx.accountBalance.update({
          where: { id: existingBalance.id },
          data: { balance: newBalance },
        });
      } else {
        await tx.accountBalance.create({
          data: {
            type: data.paymentMethod,
            currency: originalCurrency,
            balance: newBalanceChange,
          },
        });
      }
    }

    return updated;
  }, bonusTxOptions(data));
  } catch (err) {
    if (bonusErrorResponse(err, res)) return;
    throw err;
  }

  // SALARY to'lovi tahrirlansa, unga mos WorkerPayment ham qayta yaratilishi kerak —
  // aks holda ishchining "Joriy qarz"i eski summa bo'yicha qolib ketadi
  let workerPaymentWarning: string | undefined;
  // Mijoz/medal bonusi to'lovi ishchining oylik qarziga (WorkerPayment) ta'sir qilmaydi
  const wasSalary = oldTransaction.type === 'SALARY' && oldTransaction.workerId !== null
    && !isBonusSource(oldTransaction.salarySource);
  const isSalary = data.type === 'SALARY' && data.workerId !== undefined && !isBonusSource(data.salarySource);

  if (wasSalary || isSalary) {
    try {
      let replacedLegacy = false;
      if (wasSalary) {
        const removed = await deleteMatchingWorkerPayment(prisma, {
          workerId: oldTransaction.workerId!,
          amount: oldTransaction.amount,
          originalAmount: oldTransaction.originalAmount,
          currency: oldTransaction.currency,
          originalCurrency: oldTransaction.originalCurrency,
        });
        // Eski mavsum to'lovi tahrirlansa, joriy mavsum qarziga o'tib ketmasin
        replacedLegacy = removed?.isLegacyPayment === true && data.workerId === oldTransaction.workerId;
      }

      if (isSalary) {
        const { createWorkerPayment } = await import('../services/worker-payment');
        await createWorkerPayment(data.workerId!, originalCurrency, originalAmount, {
          exchangeRate: originalCurrency === 'UZS' ? undefined : exchangeRate,
          paymentDate: data.date,
          comment: data.comment || undefined,
          preserveLegacyFlag: replacedLegacy,
        });
      }
    } catch (error) {
      console.error('Failed to sync WorkerPayment record for SALARY transaction:', error);
      workerPaymentWarning =
        'Transaksiya yangilandi, lekin ishchining oylik yozuvi moslashtirilmadi — qarzni tekshiring.';
    }
  }

  res.json(workerPaymentWarning ? { ...result, workerPaymentWarning } : result);
});

router.delete('/:id', requireAuth(), async (req: AuthRequest, res) => {
  const id = Number(req.params.id);

  // Eski transaction'ni olish
  const transaction = await prisma.transaction.findUnique({
    where: { id },
  });

  if (!transaction) {
    return res.status(404).json({ error: 'Transaction topilmadi' });
  }

  // Admin bo'lmagan xodim faqat o'zi bugun qo'shgan yozuvini o'chira oladi
  if (req.user?.role !== 'ADMIN') {
    if (!req.user) return res.status(401).json({ error: 'Unauthorized' });
    if (!canWorkerDeleteTransaction(transaction, req.user.id)) {
      return res.status(403).json({
        error: 'Faqat bugun o\'zingiz qo\'shgan yozuvni o\'chira olasiz',
      });
    }
  }

  // Transaction o'chirish va balansni qaytarish
  await prisma.$transaction(async (tx) => {
    // Balansni qaytarish (agar paymentMethod bo'lsa)
    if (transaction.paymentMethod) {
      const amount = new Prisma.Decimal(transaction.originalAmount || transaction.amount);
      const currency = transaction.originalCurrency || transaction.currency;
      const balanceChange = transaction.type === 'INCOME' 
        ? amount.negated() 
        : amount;

      const balance = await tx.accountBalance.findUnique({
        where: {
          type_currency: {
            type: transaction.paymentMethod,
            currency: currency,
          },
        },
      });

      if (balance) {
        const newBalance = new Prisma.Decimal(balance.balance).plus(balanceChange);
        await tx.accountBalance.update({
          where: { id: balance.id },
          data: { balance: newBalance },
        });
      }
    }

    // Agar bu ish haqi (SALARY) to'lovi bo'lsa, unga mos WorkerPayment'ni ham o'chiramiz
    if (transaction.type === 'SALARY' && transaction.workerId && !isBonusSource(transaction.salarySource)) {
      await deleteMatchingWorkerPayment(tx, {
        workerId: transaction.workerId,
        amount: transaction.amount,
        originalAmount: transaction.originalAmount,
        currency: transaction.currency,
        originalCurrency: transaction.originalCurrency,
      });
    }

    // Transaction o'chirish
    await tx.transaction.delete({ where: { id } });
  });

  res.status(204).send();
});

export default router;

