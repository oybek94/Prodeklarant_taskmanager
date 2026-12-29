import { Router, type Request, type Response } from 'express';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../prisma';
import { requireAuth, requireSelfOrAdmin, AuthRequest } from '../middleware/auth';
import { getWorkerPaymentReport } from '../services/worker-payment';
import { computeClientAssignmentBonusBreakdown, getClientBonusBalance } from '../services/client-assignment-bonus';
import { getWorkerActivity, getWorkerBalance, getWorkerEarnings, getWorkerStages, getWorkerWork, periodStart, WORKER_PERIODS, type WorkerPeriod } from '../services/worker-profile';

const router = Router();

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
        // Sertifikat xodimi faqat admin ro'yxatida: ochiladigan ro'yxatlar avvalgidek
        role: {
          in: isDropdown ? ['DEKLARANT', 'ADMIN', 'SELLER', 'MANAGER'] : ['DEKLARANT', 'ADMIN', 'SELLER', 'MANAGER', 'CERTIFICATE_WORKER'],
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


const ownPage = [requireAuth(), requireSelfOrAdmin('id')];
const workerIdOf = (req: Request): number => parseInt(req.params.id, 10);

const periodSchema = z.object({ period: z.enum(WORKER_PERIODS, { message: "Davr noto'g'ri" }).default('season') });
/** Davr noto'g'ri bo'lsa javobni o'zi yozadi */
const periodOf = (req: Request, res: Response): WorkerPeriod | null => {
  const parsed = periodSchema.safeParse(req.query);
  if (parsed.success) return parsed.data.period;
  res.status(400).json({ error: parsed.error.issues[0].message });
  return null;
};

// Mavsum boshidan: ishlangan, to'langan, jarima va qolgan haq, to'lovlar ro'yxati bilan
router.get('/:id/balance', ownPage, async (req: Request, res: Response) => {
  const workerId = workerIdOf(req);
  if (!(await prisma.user.findUnique({ where: { id: workerId }, select: { id: true } }))) return res.status(404).json({ error: 'Xodim topilmadi' });
  res.json(await getWorkerBalance(workerId));
});

// Tanlangan davrdagi ish: sonlar, bosqichlar jadvali, xatolar
router.get('/:id/work', ownPage, async (req: Request, res: Response) => {
  const period = periodOf(req, res);
  if (period) res.json(await getWorkerWork(workerIdOf(req), period));
});

router.get('/:id/earnings', ownPage, async (req: Request, res: Response) => {
  const period = periodOf(req, res);
  if (period) res.json(await getWorkerEarnings(workerIdOf(req), periodStart(period)));
});

router.get('/:id/stages', ownPage, async (req: Request, res: Response) => {
  const period = periodOf(req, res);
  if (period) res.json(await getWorkerStages(workerIdOf(req), periodStart(period)));
});

router.get('/:id/activity', ownPage, async (req: Request, res: Response) => {
  res.json(await getWorkerActivity(workerIdOf(req)));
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

export default router;
