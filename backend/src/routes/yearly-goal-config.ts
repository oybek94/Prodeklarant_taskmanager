import { Router } from 'express';
import { prisma } from '../prisma';
import { requireAuth, AuthRequest } from '../middleware/auth';
import { z } from 'zod';
import { appCache } from '../services/cache';
import { DEFAULT_YEARLY_GOAL } from '../services/dashboard-stats.service';

const router = Router();

const yearlyGoalSchema = z.object({
  year: z.number().int().min(2000).max(2100),
  targetTasks: z.number({ message: 'Vazifalar sonini yozing' }).int("Vazifalar soni butun son bo'lishi kerak").min(1, 'Vazifalar sonini yozing').max(1_000_000, 'Vazifalar soni juda katta'),
});

// GET /yearly-goal-config - Joriy va keyingi yillar maqsadi. Joriy yil kiritilmagan bo'lsa dashboard ishlatadigan odatiy son
router.get('/', requireAuth('ADMIN'), async (_req: AuthRequest, res) => {
  try {
    const year = new Date().getFullYear();
    const goals = await prisma.yearlyGoalConfig.findMany({
      where: { year: { gte: year } },
      orderBy: { year: 'asc' },
      select: { year: true, targetTasks: true },
    });
    res.json(goals[0]?.year === year ? goals : [{ year, targetTasks: DEFAULT_YEARLY_GOAL }, ...goals]);
  } catch (error) {
    console.error('Error fetching yearly goal config:', error);
    res.status(500).json({ error: "Yillik maqsadni yuklab bo'lmadi" });
  }
});

// POST /yearly-goal-config - Yillik maqsadni yaratish/yangilash
router.post('/', requireAuth('ADMIN'), async (req: AuthRequest, res) => {
  const parsed = yearlyGoalSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0].message });
  }
  const { year, targetTasks } = parsed.data;
  try {
    const goal = await prisma.yearlyGoalConfig.upsert({
      where: { year },
      create: { year, targetTasks },
      update: { targetTasks },
    });

    // /dashboard/stats yillik maqsadni ham 5 daqiqa keshlaydi — yangi qiymat darhol ko'rinishi uchun
    appCache.invalidate('dashboard:');

    res.json(goal);
  } catch (error) {
    console.error('Error saving yearly goal config:', error);
    res.status(500).json({ error: 'Yillik maqsad saqlanmadi' });
  }
});

export default router;
