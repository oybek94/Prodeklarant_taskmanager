import { Router, type Response } from 'express';
import { z } from 'zod';
import { prisma } from '../prisma';
import { requireAuth, requireSelfOrAdmin, type AuthRequest } from '../middleware/auth';
import { getGoalProgress, getReviewList, getYearReview } from '../services/year-review';
import { isReviewOpen, reviewOpensAt, reviewYear } from '../utils/review-year';

const router = Router();

const thanksSchema = z.object({ thanks: z.string({ message: 'Rahmat matnini yozing' }).trim().max(500, "Matn 500 belgidan oshmasin") });
const goalSchema = z.object({ goal: z.number({ message: 'Maqsadni son bilan yozing' }).int("Maqsad butun son bo'lsin").min(1, 'Maqsadni yozing').max(9999, 'Maqsad 9 999 dan oshmasin') });

const ownPage = [requireAuth(), requireSelfOrAdmin('id')];

/** Xodim topilmasa javobni o'zi yozadi */
async function findStaff(req: AuthRequest, res: Response) {
  const user = await prisma.user.findUnique({ where: { id: parseInt(req.params.id, 10) }, select: { id: true, name: true, role: true } });
  if (!user) res.status(404).json({ error: 'Xodim topilmadi' });
  return user;
}

const save = (userId: number, year: number, data: { thanks?: string | null; goal?: number }) =>
  prisma.yearReview.upsert({ where: { userId_year: { userId, year } }, create: { userId, year, ...data }, update: data, select: { thanks: true, goal: true } });

// Direktor: hamma xodim, rahmati va maqsadi bilan
router.get('/', requireAuth('ADMIN'), async (_req: AuthRequest, res) => {
  const now = new Date();
  const year = reviewYear(now);
  res.json({ year, open: isReviewOpen(year, now), opensAt: reviewOpensAt(year), workers: await getReviewList(year) });
});

// Istoriya. Ochilmaguncha faqat direktor oldindan ko'radi
router.get('/:id', ownPage, async (req: AuthRequest, res: Response) => {
  const now = new Date();
  const year = reviewYear(now);
  if (req.user?.role !== 'ADMIN' && !isReviewOpen(year, now)) return res.status(403).json({ error: `${year}-yil yakuni 1-yanvar soat 08:00 da ochiladi` });
  const user = await findStaff(req, res);
  if (user) res.json(await getYearReview(user, year, now));
});

router.get('/:id/goal', ownPage, async (req: AuthRequest, res: Response) => {
  const user = await findStaff(req, res);
  if (user) res.json(await getGoalProgress(user));
});

router.put('/:id/thanks', requireAuth('ADMIN'), requireSelfOrAdmin('id'), async (req: AuthRequest, res: Response) => {
  const parsed = thanksSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });
  const user = await findStaff(req, res);
  if (user) res.json(await save(user.id, reviewYear(new Date()), { thanks: parsed.data.thanks || null }));
});

// Maqsadni faqat xodimning o'zi qo'yadi, direktor ham uning o'rniga qo'ymaydi
router.put('/:id/goal', ownPage, async (req: AuthRequest, res: Response) => {
  const now = new Date();
  const year = reviewYear(now);
  const id = parseInt(req.params.id, 10);
  if (req.user?.id !== id) return res.status(403).json({ error: "Maqsadni xodimning o'zi tanlaydi" });
  if (!isReviewOpen(year, now)) return res.status(403).json({ error: `${year}-yil yakuni hali ochilmagan` });
  const parsed = goalSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });
  res.json(await save(id, year, { goal: parsed.data.goal }));
});

export default router;
