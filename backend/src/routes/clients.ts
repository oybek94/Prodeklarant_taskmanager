import { Router } from 'express';
import { prisma } from '../prisma';
import { Prisma, Currency, ExchangeSource, ContractPaymentType } from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';
import { z } from 'zod';
import { AuthRequest, requireAuth } from '../middleware/auth';
import { listPagination } from '../utils/list-pagination';
import { setAuditDetail } from '../middleware/audit';
import { deepNormalizeStrings } from '../utils/text-normalize';
import { getLatestExchangeRate } from '../services/exchange-rate';
import { validateMonetaryFields, calculateAmountUzs, validateDealAmountPlausibility } from '../services/monetary-validation';
import { getPortalAccess, resetPortalPassword, revokePortalAccess } from '../services/portal.service';
import { getBotLinkStatus, createBotLinkCode, disconnectBotGroup } from '../services/client-cargo-bot-link.service';
import { getClientGroupChatId, syncClientMenu, syncGroupMenu } from '../services/client-cargo-bot-commands';
import { accountInputSchema, deleteAccount, getEcontractClientIp, listAccounts, saveAccount } from '../services/econtract.service';
import { watchSavedAddresses } from '../services/email-guard';
import { ClientService } from '../services/client.service';
import { ClientRepository } from '../repositories/client.repository';

const clientRepo = new ClientRepository();
const clientService = new ClientService(clientRepo);

const router = Router();

const clientSchema = z.object({
  name: z.string().min(1),
  assignedUserId: z.union([z.number().int().positive(), z.null()]).optional(),
  dealAmount: z.number().optional(),
  dealAmountCurrency: z.enum(['USD', 'UZS']).optional(),
  dealAmountExchangeRate: z.number().positive().optional(), // Optional - will auto-fetch if not provided
  dealAmountExchangeSource: z.enum(['CBU', 'MANUAL']).optional(), // Optional - defaults to CBU
  contractPaymentType: z.enum(['CASH_ALL_INCLUSIVE', 'TRANSFER_ONLY', 'CASH_ONLY', 'MIXED']).optional(),
  serviceFeeTransferUzs: z.number().min(0).optional().nullable(),
  phone: z.string().optional(),
  creditType: z.enum(['TASK_COUNT', 'AMOUNT']).optional().nullable(),
  creditLimit: z.union([z.number(), z.string()]).optional().nullable().transform((val) => {
    if (val === null || val === undefined || val === '') return null;
    return typeof val === 'string' ? parseFloat(val) : val;
  }),
  creditStartDate: z.union([z.string(), z.date()]).optional().nullable(), // ISO date string or Date
  // Shartnoma maydonlari
  contractNumber: z.string().optional(),
  address: z.string().optional(),
  inn: z.string().optional(),
  email: z.string().email().optional().or(z.literal('')),
  bankName: z.string().optional(),
  bankAddress: z.string().optional(),
  bankAccount: z.string().optional(),
  transitAccount: z.string().optional(),
  bankSwift: z.string().optional(),
  correspondentBank: z.string().optional(),
  correspondentBankAccount: z.string().optional(),
  correspondentBankSwift: z.string().optional(),
  initialDebt: z.number().optional().nullable(),
  initialDebtCurrency: z.enum(['USD', 'UZS']).optional().nullable(),
})
  // Matn maydonlari bazaga yozilishdan oldin normallashtiriladi — nusxa
  // ko'chirilgan nomlardagi ko'rinish-egizak Unicode belgilar PDF hujjatdan
  // jimgina tushib qolmasligi uchun (qarang: `utils/text-normalize.ts`).
  .transform(deepNormalizeStrings);

router.get('/', requireAuth(), async (req: AuthRequest, res) => {
  try {
    // If just for dropdowns, return lightweight list
    if (req.query.selectList === 'true') {
      const list = await prisma.client.findMany({
        select: { id: true, name: true, inn: true, _count: { select: { contracts: true } } },
        orderBy: { name: 'asc' },
      });
      return res.json(list);
    }

    const { search, dateFrom, dateTo, hasDebt, assignedUserId } = req.query;
    const { page: pageNum, limit: take, skip } = listPagination(req.query, 15);

    const filters = {
      search: search ? String(search) : undefined,
      dateFrom: dateFrom ? String(dateFrom) : undefined,
      dateTo: dateTo ? String(dateTo) : undefined,
      assignedUserId: assignedUserId ? String(assignedUserId) : undefined,
    };

    const isAdmin = req.user?.role === 'ADMIN';

    const result = await clientService.getClientsWithBalances(
      filters,
      { skip, take },
      hasDebt as 'yes' | 'no' | undefined,
      isAdmin
    );

    res.json({
      data: result.data,
      total: result.total,
      page: pageNum,
      totalPages: Math.ceil(result.total / take)
    });
  } catch (error: any) {
    console.error('Error fetching clients:', error);
    res.status(500).json({
      error: 'Mijozlarni yuklashda xatolik yuz berdi',
      details: error instanceof Error ? error.message : String(error)
    });
  }
});

router.get('/stats', requireAuth(), async (req: AuthRequest, res) => {
  const now = new Date();
  const lastMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const lastMonthEnd = new Date(now.getFullYear(), now.getMonth(), 0);
  lastMonthEnd.setHours(23, 59, 59, 999);

  const totalClients = await prisma.client.count();
  const lastMonthTotal = await prisma.client.count({
    where: {
      createdAt: { lte: lastMonthEnd },
    },
  });

  // For now, we'll consider all clients as active (since we don't have status field)
  const activeClients = totalClients;
  const lastMonthActive = lastMonthTotal;

  const inactiveClients = 0;
  const archivedClients = 0;

  const totalChange = lastMonthTotal > 0 ? ((totalClients - lastMonthTotal) / lastMonthTotal) * 100 : (totalClients > 0 ? 100 : 0);
  const activeChange = lastMonthActive > 0 ? ((activeClients - lastMonthActive) / lastMonthActive) * 100 : (activeClients > 0 ? 100 : 0);

  res.json({
    total: {
      current: totalClients,
      change: totalChange,
    },
    active: {
      current: activeClients,
      change: activeChange,
    },
    inactive: {
      current: inactiveClients,
      change: 0,
    },
    archived: {
      current: archivedClients,
      change: 0,
    },
  });
});

router.get('/summary', requireAuth('ADMIN'), async (_req: AuthRequest, res) => {
  try {
    res.json(await clientService.getSummary());
  } catch (error) {
    console.error('Error fetching clients summary:', error);
    res.status(500).json({ error: 'Ko\'rsatkichlarni yuklashda xatolik yuz berdi' });
  }
});

router.post('/', requireAuth('ADMIN'), async (req: AuthRequest, res) => {
  try {
    const parsed = clientSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });

    const dealAmountCurrency: Currency | null = parsed.data.dealAmountCurrency ? (parsed.data.dealAmountCurrency as Currency) : null;
    const dealAmount = parsed.data.dealAmount ? new Decimal(parsed.data.dealAmount) : null;
    const exchangeSource: ExchangeSource = (parsed.data.dealAmountExchangeSource as ExchangeSource) || 'CBU';

    // Handle exchange rate for deal amount if provided
    let dealAmountExchangeRate: Decimal | null = null;
    let dealAmountInUzs: Decimal | null = null;

    if (dealAmount && dealAmountCurrency) {
      // Guardrail: USD summa mantiqan juda katta bo'lsa (valyuta xato tanlangani), rad etamiz
      const plausibility = validateDealAmountPlausibility(dealAmountCurrency, dealAmount);
      if (!plausibility.isValid) {
        return res.status(400).json({ error: plausibility.errors[0], details: plausibility.errors });
      }

      // Get or calculate exchange rate
      if (parsed.data.dealAmountExchangeRate) {
        dealAmountExchangeRate = new Decimal(parsed.data.dealAmountExchangeRate);
      } else if (dealAmountCurrency !== 'UZS') {
        // Auto-fetch latest exchange rate if not provided and currency is not UZS
        try {
          dealAmountExchangeRate = await getLatestExchangeRate(dealAmountCurrency, 'UZS', undefined, exchangeSource);
        } catch (error) {
          return res.status(400).json({
            error: `Exchange rate is required for currency ${dealAmountCurrency}. Failed to fetch latest rate: ${error instanceof Error ? error.message : 'Unknown error'}`,
          });
        }
      } else {
        // UZS currency - rate is always 1
        dealAmountExchangeRate = new Decimal(1);
      }

      // Calculate converted UZS amount
      dealAmountInUzs = calculateAmountUzs(dealAmount, dealAmountCurrency, dealAmountExchangeRate);

      // Validate universal monetary fields
      const validation = validateMonetaryFields({
        amount_original: dealAmount,
        currency: dealAmountCurrency,
        exchange_rate: dealAmountExchangeRate,
        amount_uzs: dealAmountInUzs,
      });

      if (!validation.isValid) {
        return res.status(400).json({
          error: 'Monetary validation failed',
          details: validation.errors,
        });
      }
    }

    if (parsed.data.assignedUserId != null) {
      const assignedUser = await prisma.user.findUnique({ where: { id: parsed.data.assignedUserId } });
      if (!assignedUser) {
        return res.status(400).json({ error: "Mas'ul xodim topilmadi" });
      }
    }

    const createData: any = {
      name: parsed.data.name,
      assignedUserId: parsed.data.assignedUserId ?? null,
      // Keep old fields for backward compatibility
      dealAmount: dealAmount,
      dealAmountCurrency: dealAmountCurrency,
      dealAmountExchangeRate,
      dealAmountInUzs,
      // Universal monetary fields
      dealAmount_amount_original: dealAmount,
      dealAmount_currency: dealAmountCurrency,
      dealAmount_exchange_rate: dealAmountExchangeRate,
      dealAmount_amount_uzs: dealAmountInUzs,
      dealAmount_exchange_source: dealAmount ? exchangeSource : null,
      contractPaymentType: (parsed.data.contractPaymentType as ContractPaymentType) ?? undefined,
      serviceFeeTransferUzs: parsed.data.serviceFeeTransferUzs != null ? new Decimal(parsed.data.serviceFeeTransferUzs) : undefined,
      phone: parsed.data.phone ?? null,
      // Shartnoma maydonlari
      contractNumber: parsed.data.contractNumber || undefined,
      address: parsed.data.address || undefined,
      inn: parsed.data.inn || undefined,
      email: parsed.data.email || undefined,
      bankName: parsed.data.bankName || undefined,
      bankAddress: parsed.data.bankAddress || undefined,
      bankAccount: parsed.data.bankAccount || undefined,
      transitAccount: parsed.data.transitAccount || undefined,
      bankSwift: parsed.data.bankSwift || undefined,
      correspondentBank: parsed.data.correspondentBank || undefined,
      correspondentBankAccount: parsed.data.correspondentBankAccount || undefined,
      correspondentBankSwift: parsed.data.correspondentBankSwift || undefined,
    };

    // Calculate initial debt info if provided
    if (parsed.data.initialDebt !== undefined && parsed.data.initialDebt !== null) {
      const initialDebtAmount = new Decimal(parsed.data.initialDebt);
      const initialDebtCurrency = (parsed.data.initialDebtCurrency as Currency) || 'USD';

      createData.initialDebt = initialDebtAmount;
      createData.initialDebtCurrency = initialDebtCurrency;

      // if currency is usd, but we also save uzs amount, we need exchange rate or fallback to 1 -> then get latest
      if (initialDebtCurrency !== 'UZS') {
        try {
          const rate = await getLatestExchangeRate(initialDebtCurrency, 'UZS', undefined, 'CBU');
          createData.initialDebtExchangeRate = rate;
          createData.initialDebtInUzs = calculateAmountUzs(initialDebtAmount, initialDebtCurrency, rate);
        } catch (e) { 
          console.error('Failed to fetch exchange rate for initial debt:', e);
          return res.status(400).json({ error: 'Valyuta kursini olishda xatolik yuz berdi. Iltimos, keyinroq urinib koring.' });
        }
      } else {
        createData.initialDebtExchangeRate = new Decimal(1);
        createData.initialDebtInUzs = initialDebtAmount;
      }
    }

    // Handle credit fields explicitly
    if (parsed.data.creditType !== undefined) {
      createData.creditType = parsed.data.creditType ?? null;
    }
    if (parsed.data.creditLimit !== undefined) {
      createData.creditLimit = parsed.data.creditLimit ?? null;
    }
    if (parsed.data.creditStartDate !== undefined) {
      createData.creditStartDate = parsed.data.creditStartDate ? new Date(parsed.data.creditStartDate) : null;
    }

    const announceAddresses = await watchSavedAddresses(req, { newClientName: parsed.data.name }, parsed.data.email);
    const client = await prisma.client.create({
      data: createData,
    });
    announceAddresses();

    res.status(201).json(client);
  } catch (error: any) {
    console.error('Error creating client:', error);
    res.status(500).json({
      error: 'Xatolik yuz berdi',
      details: error instanceof Error ? error.message : String(error)
    });
  }
});

router.get('/:id', requireAuth(), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const isAdmin = req.user?.role === 'ADMIN';

    const client = await clientService.getClientById(id, isAdmin);
    if (!client) return res.status(404).json({ error: 'Not found' });

    res.json(client);
  } catch (error: any) {
    console.error('Error fetching client:', error);
    res.status(500).json({
      error: 'Xatolik yuz berdi',
      details: error instanceof Error ? error.message : String(error)
    });
  }
});

/** Shartnoma muharriri uchun faqat rekvizitlar — to'liq kartochka (ishlar, qarz hisobi) kerak emas */
// Mijoz portali (my.prodeklarant.uz) kirishi — faqat ADMIN. Parol faqat yaratilgan javobda ko'rinadi.
router.get('/:id/portal-access', requireAuth('ADMIN'), async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(404).json({ error: 'Not found' });
  const access = await getPortalAccess(id);
  if (!access) return res.status(404).json({ error: 'Not found' });
  res.json(access);
});

router.post('/:id/portal-access', requireAuth('ADMIN'), async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(404).json({ error: 'Not found' });
  const result = await resetPortalPassword(id);
  if ('error' in result) {
    return result.error === 'NOT_FOUND'
      ? res.status(404).json({ error: 'Not found' })
      : res.status(400).json({ error: 'Avval mijozning telefon raqamini kiriting (login shu raqam bo‘ladi)' });
  }
  res.set('Cache-Control', 'no-store');
  res.json(result);
});

router.delete('/:id/portal-access', requireAuth('ADMIN'), async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(404).json({ error: 'Not found' });
  if (!(await revokePortalAccess(id))) return res.status(404).json({ error: 'Not found' });
  res.json({ ok: true });
});

// Yuk ma'lumotlari boti: mijoz guruhini bir martalik kod bilan ulash — faqat ADMIN.
router.get('/:id/bot-link', requireAuth('ADMIN'), async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(404).json({ error: 'Not found' });
  const status = await getBotLinkStatus(id);
  if (!status) return res.status(404).json({ error: 'Not found' });
  res.set('Cache-Control', 'no-store');
  res.json(status);
});

router.post('/:id/bot-link', requireAuth('ADMIN'), async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(404).json({ error: 'Not found' });
  const result = await createBotLinkCode(id);
  if (!result) return res.status(404).json({ error: 'Not found' });
  res.set('Cache-Control', 'no-store');
  res.json({ code: result.code, expiresAt: result.expiresAt });
});

router.delete('/:id/bot-link', requireAuth('ADMIN'), async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(404).json({ error: 'Not found' });
  const chatId = await getClientGroupChatId(id);
  if (!(await disconnectBotGroup(id))) return res.status(404).json({ error: 'Not found' });
  if (chatId) void syncGroupMenu(chatId);
  res.json({ ok: true });
});

// E-Contract API kirishlari (botdagi /debitor uchun) — faqat ADMIN. Parol hech qachon qaytarilmaydi.
const idParam = z.coerce.number().int().positive();

router.get('/:id/econtract', requireAuth('ADMIN'), async (req: AuthRequest, res) => {
  const id = idParam.safeParse(req.params.id);
  if (!id.success) return res.status(404).json({ error: 'Not found' });
  res.set('Cache-Control', 'no-store');
  res.json({ clientIp: getEcontractClientIp(), accounts: await listAccounts(id.data) });
});

router.post('/:id/econtract', requireAuth('ADMIN'), async (req: AuthRequest, res) => {
  const id = idParam.safeParse(req.params.id);
  if (!id.success) return res.status(404).json({ error: 'Not found' });
  const body = accountInputSchema.safeParse(req.body);
  if (!body.success) return res.status(400).json({ error: "Login va parolni to'g'ri kiriting" });
  const result = await saveAccount(id.data, null, body.data);
  if (!result.ok) return res.status(result.status).json({ error: result.error });
  void syncClientMenu(id.data).catch(() => undefined);
  res.status(201).json(result.account);
});

router.put('/:id/econtract/:accountId', requireAuth('ADMIN'), async (req: AuthRequest, res) => {
  const id = idParam.safeParse(req.params.id);
  const accountId = idParam.safeParse(req.params.accountId);
  if (!id.success || !accountId.success) return res.status(404).json({ error: 'Not found' });
  const body = accountInputSchema.safeParse(req.body);
  if (!body.success) return res.status(400).json({ error: "Login va parolni to'g'ri kiriting" });
  const result = await saveAccount(id.data, accountId.data, body.data);
  if (!result.ok) return res.status(result.status).json({ error: result.error });
  res.json(result.account);
});

router.delete('/:id/econtract/:accountId', requireAuth('ADMIN'), async (req: AuthRequest, res) => {
  const id = idParam.safeParse(req.params.id);
  const accountId = idParam.safeParse(req.params.accountId);
  if (!id.success || !accountId.success) return res.status(404).json({ error: 'Not found' });
  if (!(await deleteAccount(id.data, accountId.data))) return res.status(404).json({ error: 'Not found' });
  void syncClientMenu(id.data).catch(() => undefined);
  res.json({ ok: true });
});

router.get('/:id/requisites', requireAuth(), async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: 'Invalid id' });
  const client = await prisma.client.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      inn: true,
      address: true,
      bankName: true,
      bankAccount: true,
      email: true,
      phone: true,
      director: true,
      mfo: true,
      oked: true,
    },
  });
  if (!client) return res.status(404).json({ error: 'Not found' });
  res.json(client);
});

router.get('/:id/monthly-tasks', requireAuth(), async (req: AuthRequest, res) => {
  const id = Number(req.params.id);

  const client = await prisma.client.findUnique({ where: { id } });
  if (!client) return res.status(404).json({ error: 'Not found' });

  // Get tasks for the last 12 months — bitta SQL so'rov bilan 12 ta COUNT o'rniga
  const now = new Date();
  const twelveMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 11, 1);

  const monthlyData = await prisma.$queryRaw<
    { month_start: Date; count: bigint }[]
  >`
    SELECT
      date_trunc('month', "createdAt") AS month_start,
      COUNT(*)::bigint AS count
    FROM "Task"
    WHERE "clientId" = ${id}
      AND "createdAt" >= ${twelveMonthsAgo}
    GROUP BY date_trunc('month', "createdAt")
    ORDER BY month_start ASC
  `;

  // So'rov natijasini map qilib, barcha 12 oyni to'ldirish
  const countMap = new Map<string, number>();
  for (const row of monthlyData) {
    const d = new Date(row.month_start);
    const key = `${d.getFullYear()}-${d.getMonth()}`;
    countMap.set(key, Number(row.count));
  }

  const months: { month: string; count: number; year: number; monthIndex: number }[] = [];
  for (let i = 11; i >= 0; i--) {
    const monthStart = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${monthStart.getFullYear()}-${monthStart.getMonth()}`;
    const monthName = monthStart.toLocaleDateString('uz-UZ', { month: 'short', year: 'numeric' });
    months.push({
      month: monthName,
      count: countMap.get(key) || 0,
      year: monthStart.getFullYear(),
      monthIndex: monthStart.getMonth(),
    });
  }

  res.json(months);
});

router.patch('/:id', requireAuth('ADMIN'), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);

    // Build update data - use Prisma's update with explicit field mapping
    const updateData: any = {};

    // Standard fields
    if (req.body.name !== undefined) {
      updateData.name = req.body.name;
    }

    if ('assignedUserId' in req.body) {
      const rawAssignedUserId = req.body.assignedUserId;
      if (rawAssignedUserId === null || rawAssignedUserId === '') {
        updateData.assignedUserId = null;
      } else {
        const assignedUserId = Number(rawAssignedUserId);
        if (!Number.isFinite(assignedUserId)) {
          return res.status(400).json({ error: "Mas'ul xodim ID noto'g'ri" });
        }
        const assignedUser = await prisma.user.findUnique({ where: { id: assignedUserId } });
        if (!assignedUser) {
          return res.status(400).json({ error: "Mas'ul xodim topilmadi" });
        }
        updateData.assignedUserId = assignedUserId;
      }
    }

    // Handle deal amount with exchange rate
    const dealAmountChanged = req.body.dealAmount !== undefined;
    const currencyChanged = req.body.dealAmountCurrency !== undefined;
    const exchangeRateChanged = req.body.dealAmountExchangeRate !== undefined;

    if (dealAmountChanged || currencyChanged || exchangeRateChanged) {
      // Get current client to check existing values
      const currentClient = await prisma.client.findUnique({
        where: { id },
        select: { dealAmount: true, dealAmountCurrency: true, dealAmountExchangeRate: true, dealAmount_exchange_source: true },
      });

      const newDealAmount = dealAmountChanged
        ? (req.body.dealAmount === null || req.body.dealAmount === '' ? null : new Decimal(req.body.dealAmount))
        : (currentClient?.dealAmount ? new Decimal(currentClient.dealAmount) : null);

      const newCurrency: Currency | null = currencyChanged
        ? (req.body.dealAmountCurrency || null)
        : (currentClient?.dealAmountCurrency as Currency | null);

      const exchangeSource: ExchangeSource = (req.body.dealAmountExchangeSource as ExchangeSource) || currentClient?.dealAmount_exchange_source || 'CBU';

      if (newDealAmount && newCurrency) {
        // Guardrail: USD summa mantiqan juda katta bo'lsa (valyuta xato tanlangani), rad etamiz
        const plausibility = validateDealAmountPlausibility(newCurrency, newDealAmount);
        if (!plausibility.isValid) {
          return res.status(400).json({ error: plausibility.errors[0], details: plausibility.errors });
        }

        // Get or calculate exchange rate
        let exchangeRate: Decimal;
        if (exchangeRateChanged && req.body.dealAmountExchangeRate) {
          exchangeRate = new Decimal(req.body.dealAmountExchangeRate);
        } else if (currentClient?.dealAmountExchangeRate && !currencyChanged) {
          // Keep existing exchange rate if currency hasn't changed
          exchangeRate = new Decimal(currentClient.dealAmountExchangeRate);
        } else if (newCurrency !== 'UZS') {
          // Auto-fetch latest exchange rate
          try {
            exchangeRate = await getLatestExchangeRate(newCurrency, 'UZS', undefined, exchangeSource);
          } catch (error) {
            return res.status(400).json({
              error: `Exchange rate is required for currency ${newCurrency}. Failed to fetch latest rate: ${error instanceof Error ? error.message : 'Unknown error'}`,
            });
          }
        } else {
          // UZS currency - rate is always 1
          exchangeRate = new Decimal(1);
        }

        const amountUzs = calculateAmountUzs(newDealAmount, newCurrency, exchangeRate);

        // Validate universal monetary fields
        const validation = validateMonetaryFields({
          amount_original: newDealAmount,
          currency: newCurrency,
          exchange_rate: exchangeRate,
          amount_uzs: amountUzs,
        });

        if (!validation.isValid) {
          return res.status(400).json({
            error: 'Monetary validation failed',
            details: validation.errors,
          });
        }

        // Keep old fields for backward compatibility
        updateData.dealAmount = newDealAmount;
        updateData.dealAmountCurrency = newCurrency;
        updateData.dealAmountExchangeRate = exchangeRate;
        updateData.dealAmountInUzs = amountUzs;
        // Universal monetary fields
        updateData.dealAmount_amount_original = newDealAmount;
        updateData.dealAmount_currency = newCurrency;
        updateData.dealAmount_exchange_rate = exchangeRate;
        updateData.dealAmount_amount_uzs = amountUzs;
        updateData.dealAmount_exchange_source = exchangeSource;
      } else {
        // Clearing deal amount
        updateData.dealAmount = null;
        updateData.dealAmountCurrency = null;
        updateData.dealAmountExchangeRate = null;
        updateData.dealAmountInUzs = null;
        updateData.dealAmount_amount_original = null;
        updateData.dealAmount_currency = null;
        updateData.dealAmount_exchange_rate = null;
        updateData.dealAmount_amount_uzs = null;
        updateData.dealAmount_exchange_source = null;
      }
    }
    if (req.body.phone !== undefined) {
      updateData.phone = req.body.phone === null || req.body.phone === '' ? null : req.body.phone;
    }
    if (req.body.contractPaymentType !== undefined) {
      const validTypes = ['CASH_ALL_INCLUSIVE', 'TRANSFER_ONLY', 'CASH_ONLY', 'MIXED'];
      if (!validTypes.includes(req.body.contractPaymentType)) {
        return res.status(400).json({ error: `Noto'g'ri shartnoma turi: ${req.body.contractPaymentType}` });
      }
      updateData.contractPaymentType = req.body.contractPaymentType as ContractPaymentType;
    }
    if (req.body.serviceFeeTransferUzs !== undefined) {
      const rawTransferUzs = req.body.serviceFeeTransferUzs;
      if (rawTransferUzs === null || rawTransferUzs === '') {
        updateData.serviceFeeTransferUzs = null;
      } else {
        const parsedTransferUzs = Number(rawTransferUzs);
        if (!Number.isFinite(parsedTransferUzs) || parsedTransferUzs < 0) {
          return res.status(400).json({ error: "Perechisleniya summasi manfiy bo'lmasligi kerak" });
        }
        updateData.serviceFeeTransferUzs = new Decimal(parsedTransferUzs);
      }
    }

    // Handle initial debt update
    const initialDebtChanged = req.body.initialDebt !== undefined;
    const initialDebtCurrencyChanged = req.body.initialDebtCurrency !== undefined;

    if (initialDebtChanged || initialDebtCurrencyChanged) {
      const currentClient = await prisma.client.findUnique({
        where: { id },
        select: { initialDebt: true, initialDebtCurrency: true, initialDebtExchangeRate: true },
      });

      const newInitialDebt = initialDebtChanged
        ? (req.body.initialDebt === null || req.body.initialDebt === '' ? null : new Decimal(req.body.initialDebt))
        : (currentClient?.initialDebt ? new Decimal(currentClient.initialDebt) : null);

      const newInitialCurrency: Currency | null = initialDebtCurrencyChanged
        ? (req.body.initialDebtCurrency || null)
        : (currentClient?.initialDebtCurrency as Currency | null);

      if (newInitialDebt && newInitialCurrency) {
        updateData.initialDebt = newInitialDebt;
        updateData.initialDebtCurrency = newInitialCurrency;

        if (newInitialCurrency !== 'UZS') {
          try {
            // For initial debt, we just fetch the latest CBU rate to have a record of its worth in UZS today
            const rate = await getLatestExchangeRate(newInitialCurrency, 'UZS', undefined, 'CBU');
            updateData.initialDebtExchangeRate = rate;
            updateData.initialDebtInUzs = calculateAmountUzs(newInitialDebt, newInitialCurrency, rate);
          } catch (error) {
            console.error('Failed to fetch exchange rate for updated initial debt:', error);
            return res.status(400).json({ error: 'Valyuta kursini olishda xatolik yuz berdi. Iltimos, keyinroq urinib koring.' });
          }
        } else {
          updateData.initialDebtExchangeRate = new Decimal(1);
          updateData.initialDebtInUzs = newInitialDebt;
        }
      } else if (newInitialDebt === null) {
        // Clearing initial debt
        updateData.initialDebt = null;
        updateData.initialDebtCurrency = null;
        updateData.initialDebtExchangeRate = null;
        updateData.initialDebtInUzs = null;
      }
    }

    // Shartnoma maydonlari
    if (req.body.contractNumber !== undefined) {
      updateData.contractNumber = req.body.contractNumber === null || req.body.contractNumber === '' ? undefined : req.body.contractNumber;
    }
    if (req.body.address !== undefined) {
      updateData.address = req.body.address === null || req.body.address === '' ? undefined : req.body.address;
    }
    if (req.body.inn !== undefined) {
      updateData.inn = req.body.inn === null || req.body.inn === '' ? undefined : req.body.inn;
    }
    if (req.body.email !== undefined) {
      updateData.email = req.body.email === null || req.body.email === '' ? undefined : req.body.email;
    }
    // Xizmat shartnomasi rekvizitlari (ServiceAgreement muharriridan sinxronlanadi)
    if (req.body.director !== undefined) {
      updateData.director = req.body.director === null || req.body.director === '' ? undefined : req.body.director;
    }
    if (req.body.mfo !== undefined) {
      updateData.mfo = req.body.mfo === null || req.body.mfo === '' ? undefined : req.body.mfo;
    }
    if (req.body.oked !== undefined) {
      updateData.oked = req.body.oked === null || req.body.oked === '' ? undefined : req.body.oked;
    }
    if (req.body.bankName !== undefined) {
      updateData.bankName = req.body.bankName === null || req.body.bankName === '' ? undefined : req.body.bankName;
    }
    if (req.body.bankAddress !== undefined) {
      updateData.bankAddress = req.body.bankAddress === null || req.body.bankAddress === '' ? undefined : req.body.bankAddress;
    }
    if (req.body.bankAccount !== undefined) {
      updateData.bankAccount = req.body.bankAccount === null || req.body.bankAccount === '' ? undefined : req.body.bankAccount;
    }
    if (req.body.transitAccount !== undefined) {
      updateData.transitAccount = req.body.transitAccount === null || req.body.transitAccount === '' ? undefined : req.body.transitAccount;
    }
    if (req.body.bankSwift !== undefined) {
      updateData.bankSwift = req.body.bankSwift === null || req.body.bankSwift === '' ? undefined : req.body.bankSwift;
    }
    if (req.body.correspondentBank !== undefined) {
      updateData.correspondentBank = req.body.correspondentBank === null || req.body.correspondentBank === '' ? undefined : req.body.correspondentBank;
    }
    if (req.body.correspondentBankAccount !== undefined) {
      updateData.correspondentBankAccount = req.body.correspondentBankAccount === null || req.body.correspondentBankAccount === '' ? undefined : req.body.correspondentBankAccount;
    }
    if (req.body.correspondentBankSwift !== undefined) {
      updateData.correspondentBankSwift = req.body.correspondentBankSwift === null || req.body.correspondentBankSwift === '' ? undefined : req.body.correspondentBankSwift;
    }

    // Credit fields - ALWAYS include if present in request
    if ('creditType' in req.body) {
      updateData.creditType = (req.body.creditType === '' || req.body.creditType === null || req.body.creditType === undefined)
        ? null
        : String(req.body.creditType);
    }

    if ('creditLimit' in req.body) {
      if (req.body.creditLimit === '' || req.body.creditLimit === null || req.body.creditLimit === undefined) {
        updateData.creditLimit = null;
      } else {
        const limitValue = typeof req.body.creditLimit === 'string'
          ? parseFloat(req.body.creditLimit)
          : Number(req.body.creditLimit);
        // Use Prisma.Decimal for proper type handling
        updateData.creditLimit = isNaN(limitValue) ? null : new Prisma.Decimal(limitValue);
      }
    }

    if ('creditStartDate' in req.body) {
      updateData.creditStartDate = (req.body.creditStartDate === '' || req.body.creditStartDate === null || req.body.creditStartDate === undefined)
        ? null
        : new Date(req.body.creditStartDate);
    }

    if (req.body.defaultAfterHoursPayer !== undefined) {
      updateData.defaultAfterHoursPayer = (req.body.defaultAfterHoursPayer === 'CLIENT' || req.body.defaultAfterHoursPayer === 'COMPANY')
        ? req.body.defaultAfterHoursPayer
        : 'CLIENT';
    }

    if (req.body.emailSubjectInvoiceOnly !== undefined) {
      updateData.emailSubjectInvoiceOnly = req.body.emailSubjectInvoiceOnly === true;
    }

    // Update using Prisma with explicit data object
    const announceAddresses = await watchSavedAddresses(req, id, typeof updateData.email === 'string' ? updateData.email : null);
    const updatedClient = await prisma.client.update({
      where: { id },
      data: updateData,
    });
    announceAddresses();

    // Return all fields explicitly
    res.json({
      id: updatedClient.id,
      name: updatedClient.name,
      assignedUserId: updatedClient.assignedUserId,
      dealAmount: updatedClient.dealAmount,
      contractPaymentType: updatedClient.contractPaymentType,
      serviceFeeTransferUzs: updatedClient.serviceFeeTransferUzs,
      phone: updatedClient.phone,
      creditType: updatedClient.creditType,
      creditLimit: updatedClient.creditLimit,
      creditStartDate: updatedClient.creditStartDate,
      initialDebt: updatedClient.initialDebt,
      initialDebtCurrency: updatedClient.initialDebtCurrency,
      defaultAfterHoursPayer: updatedClient.defaultAfterHoursPayer,
      emailSubjectInvoiceOnly: updatedClient.emailSubjectInvoiceOnly,
      createdAt: updatedClient.createdAt,
      updatedAt: updatedClient.updatedAt,
    });
  } catch (error: any) {
    console.error('Error updating client:', error);
    console.error('Error details:', {
      code: error.code,
      message: error.message,
      meta: error.meta,
    });
    res.status(500).json({
      error: 'Xatolik yuz berdi',
      details: error instanceof Error ? error.message : String(error)
    });
  }
});

router.delete('/:id', requireAuth('ADMIN'), async (req, res) => {
  try {
    const id = Number(req.params.id);

    const client = await prisma.client.findUnique({
      where: { id },
      include: {
        _count: {
          select: { tasks: true, transactions: true, invoices: true, contracts: true }
        }
      }
    });

    if (!client) {
      return res.status(404).json({ error: 'Mijoz topilmadi' });
    }

    const { tasks, transactions, invoices, contracts } = client._count;

    if (tasks > 0 || transactions > 0 || invoices > 0 || contracts > 0) {
      return res.status(400).json({
        error: `Mijozni o'chirish mumkin emas, unga bog'langan ma'lumotlar bor (${tasks} ish(lar), ${transactions} tranzaksiya(lar), ${invoices} invoys(lar), ${contracts} shartnoma(lar))`
      });
    }

    await prisma.client.delete({
      where: { id }
    });

    setAuditDetail(res, { name: client.name });
    res.json({ success: true, message: "Mijoz muvaffaqiyatli o'chirildi" });
  } catch (error: any) {
    console.error('Error deleting client:', error);
    res.status(500).json({ error: 'Xatolik yuz berdi', details: error.message });
  }
});

export default router;

