import { Router, type Response } from 'express';
import { prisma } from '../prisma';
import { z } from 'zod';
import { AuthRequest, requireAuth } from '../middleware/auth';
import { listPagination } from '../utils/list-pagination';
import { setAuditDetail } from '../middleware/audit';
import { clientCreateSchema, clientUpdateSchema } from '../utils/client-input';
import { ClientInputError, clientMoneyColumns, clientMoneySelect, clientPlainColumns } from '../services/client-money.service';
import { getPortalAccess, resetPortalPassword, revokePortalAccess } from '../services/portal.service';
import { getBotLinkStatus, createBotLinkCode, disconnectBotGroup } from '../services/client-cargo-bot-link.service';
import { getClientGroupChatId, syncClientMenu, syncGroupMenu } from '../services/client-cargo-bot-commands';
import { accountInputSchema, deleteAccount, getEcontractClientIp, listAccounts, saveAccount } from '../services/econtract.service';
import { ClientService } from '../services/client.service';
import { ClientRepository } from '../repositories/client.repository';

const clientRepo = new ClientRepository();
const clientService = new ClientService(clientRepo);

const router = Router();
const idParam = z.coerce.number().int().positive();

const assertAssignee = async (userId: number | null | undefined) => {
  if (userId && !(await prisma.user.findUnique({ where: { id: userId }, select: { id: true } }))) {
    throw new ClientInputError("Mas'ul xodim topilmadi");
  }
};

const sendClientError = (res: Response, error: unknown) => {
  if (error instanceof ClientInputError) return res.status(400).json({ error: error.message });
  console.error('Mijoz saqlanmadi:', error);
  res.status(500).json({ error: "Mijoz ma'lumotlari saqlanmadi" });
};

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
  const input = clientCreateSchema.safeParse(req.body);
  if (!input.success) return res.status(400).json({ error: input.error.issues[0].message });
  try {
    await assertAssignee(input.data.assignedUserId);
    const client = await prisma.client.create({
      data: { ...clientPlainColumns(input.data), ...await clientMoneyColumns(input.data, null), name: input.data.name },
    });
    res.status(201).json(client);
  } catch (error) {
    sendClientError(res, error);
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
  const id = idParam.safeParse(req.params.id);
  if (!id.success) return res.status(404).json({ error: 'Mijoz topilmadi' });
  const input = clientUpdateSchema.safeParse(req.body);
  if (!input.success) return res.status(400).json({ error: input.error.issues[0].message });
  try {
    const current = await prisma.client.findUnique({ where: { id: id.data }, select: clientMoneySelect });
    if (!current) return res.status(404).json({ error: 'Mijoz topilmadi' });
    await assertAssignee(input.data.assignedUserId);
    const client = await prisma.client.update({
      where: { id: id.data },
      data: { ...clientPlainColumns(input.data), ...await clientMoneyColumns(input.data, current) },
    });
    res.json(client);
  } catch (error) {
    sendClientError(res, error);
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

