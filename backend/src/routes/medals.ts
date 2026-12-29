import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../prisma';
import { requireAuth, requireSelfOrAdmin, AuthRequest } from '../middleware/auth';
import { MedalService } from '../services/medalService';
import { getMedalBonusBalance } from '../services/medal-bonus';
import { MEDAL_ROUNDS, medalPeriodAt } from '../utils/medal-period';

const router = Router();

/** Boshqa xodimning medali: turi va davri ko'rinadi, pul mukofoti — faqat admin va egasiga */
const hideOthersCashBonus = <T extends { userId: number; cashBonus: unknown }>(
  medals: T[],
  viewer: AuthRequest['user'],
): Array<T | Omit<T, 'cashBonus'>> =>
  medals.map((medal) => {
    if (viewer?.role === 'ADMIN' || viewer?.id === medal.userId) return medal;
    const { cashBonus: _cashBonus, ...visible } = medal;
    return visible;
  });

const nominationsSchema = z.object({
  type: z.enum(MEDAL_ROUNDS),
  date: z.string().optional(), // YYYY-MM-DD
});

router.get('/nominations', requireAuth('ADMIN'), async (req, res) => {
  try {
    const parsed = nominationsSchema.safeParse(req.query);
    if (!parsed.success) return res.status(400).json({ error: parsed.error });

    const { type, date } = parsed.data;
    const period = medalPeriodAt(type, date ? new Date(date) : new Date());
    res.json({ nominations: await MedalService.nominate(type, period), periodStr: period.key, type });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

const awardSchema = z.object({
  userId: z.number(),
  medalType: z.enum(['FAST_WORKER', 'SHIELD', 'EAGLE_EYE', 'GOLDEN_KD', 'NIGHT_OWL', 'COMPANY_PILLAR', 'PROBLEM_SOLVER', 'YEAR_STAR']),
  period: z.string(),
  cashBonus: z.number(),
  xpBonus: z.number(),
});

router.post('/award', requireAuth('ADMIN'), async (req, res) => {
  try {
    const parsed = awardSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error });

    const { userId, medalType, period, cashBonus, xpBonus } = parsed.data;

    // Bir davrga bitta g'olib: boshqa xodimga berilgan bo'lsa ham
    const existing = await prisma.userMedal.findFirst({ where: { medalType, period } });
    if (existing) {
      return res.status(400).json({ error: 'Ushbu medal bu davr uchun allaqachon berilgan.' });
    }

    const awarded = await MedalService.awardMedals([{
      userId, medalType, period, cashBonus, xpBonus, reason: ''
    }]);

    if (awarded.length > 0) {
      res.json(awarded[0]);
    } else {
      res.status(400).json({ error: 'Medal berilmadi.' });
    }
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

const roundSchema = z.object({ type: z.enum(MEDAL_ROUNDS) });

// Cron o'tkazib yuborgan davrni qo'lda yurgizish: joriy emas, oxirgi tugagan davr uchun beriladi
router.post('/force-cron', requireAuth('ADMIN'), async (req, res) => {
  const parsed = roundSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Noto'g'ri davr turi" });
  try {
    res.json({ success: true, awarded: await MedalService.runRound(parsed.data.type) });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/my-medals', requireAuth(), async (req, res) => {
  try {
    const medals = await prisma.userMedal.findMany({
      where: { userId: (req as any).user?.id },
      orderBy: { awardedAt: 'desc' }
    });
    res.json(medals);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Foydalanuvchining medal bonusi: jami berilgan, to'langan va qoldiq (so'm).
// `totalBonus` — profilda ko'rsatiladigan "Jami bonus summasi" (= qoldiq).
router.get('/my-bonus', requireAuth(), async (req, res) => {
  try {
    const userId = (req as any).user?.id as number;
    const bonus = await getMedalBonusBalance(prisma, userId);
    res.json({
      totalBonus: bonus.balanceUzs.toNumber(),
      earnedUzs: bonus.totalUzs.toNumber(),
      paidUzs: bonus.paidUzs.toNumber(),
      balanceUzs: bonus.balanceUzs.toNumber(),
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/user/:userId/medals', requireAuth(), async (req: AuthRequest, res) => {
  try {
    const userId = parseInt(req.params.userId);
    if (!Number.isInteger(userId)) return res.status(400).json({ error: 'Noto\'g\'ri foydalanuvchi ID' });
    const medals = await prisma.userMedal.findMany({
      where: { userId },
      orderBy: { awardedAt: 'desc' }
    });
    res.json(hideOthersCashBonus(medals, req.user));
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Bonus summasi — faqat admin va egasiga
router.get('/user/:userId/bonus', requireAuth(), requireSelfOrAdmin('userId'), async (req, res) => {
  try {
    const userId = parseInt(req.params.userId);
    const bonus = await getMedalBonusBalance(prisma, userId);
    res.json({
      totalBonus: bonus.balanceUzs.toNumber(),
      earnedUzs: bonus.totalUzs.toNumber(),
      paidUzs: bonus.paidUzs.toNumber(),
      balanceUzs: bonus.balanceUzs.toNumber(),
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Fetch all medals for leaderboard integration
router.get('/all', requireAuth(), async (req: AuthRequest, res) => {
  try {
    const medals = await prisma.userMedal.findMany({
      orderBy: { awardedAt: 'desc' }
    });
    res.json(hideOthersCashBonus(medals, req.user));
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
