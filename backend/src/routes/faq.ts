import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../prisma';
import { setAuditDetail } from '../middleware/audit';
import { requireAuth, type AuthRequest } from '../middleware/auth';
import { notify } from '../services/notificationService';

const router = Router();

const optionalText = (max: number, message: string) =>
  z.string().trim().max(max, message).nullish().transform((value) => value || null);

const faqSchema = z.object({
  question: z.string({ message: 'Savolni yozing' }).trim().min(1, 'Savolni yozing').max(500, "Savol 500 belgidan oshmasin"),
  answer: z.string({ message: 'Javobni yozing' }).trim().min(1, 'Javobni yozing').max(20000, "Javob 20 000 belgidan oshmasin"),
  topic: optionalText(60, 'Mavzu 60 belgidan oshmasin'),
  imageUrl: optionalText(2000, 'Fayl manzili juda uzun').refine((url) => !url || /^(\/uploads\/|https?:\/\/)/i.test(url), "Fayl manzili noto'g'ri"),
  imageDescription: optionalText(300, 'Izoh 300 belgidan oshmasin'),
});

const orderSchema = z.object({
  ids: z.array(z.number().int().positive()).min(1).max(2000).refine((ids) => new Set(ids).size === ids.length),
});

const askSchema = z.object({
  question: z.string({ message: 'Savolingizni yozing' }).trim().min(5, "Savolni to'liqroq yozing").max(500, 'Savol 500 belgidan oshmasin'),
});

// Tartib raqami teng bo'lsa ham ro'yxat har safar bir xil chiqsin
const IN_ORDER = [{ orderIndex: 'asc' as const }, { id: 'asc' as const }];

const findFaq = (rawId: string) => {
  const id = Number(rawId);
  return Number.isInteger(id) ? prisma.faq.findUnique({ where: { id } }) : null;
};

router.get('/', requireAuth(), async (_req, res) => {
  res.json(await prisma.faq.findMany({ orderBy: IN_ORDER }));
});

/** Javob topilmadi: savol hamma adminga sayt bildirishnomasi bo'lib boradi, bosilsa tayyor to'ldirilgan forma ochiladi */
router.post('/questions', requireAuth(), async (req: AuthRequest, res) => {
  const parsed = askSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });
  const { question } = parsed.data;
  const admins = await prisma.user.findMany({ where: { role: 'ADMIN', active: true }, select: { id: true } });
  const sent = await notify({
    userIds: admins.map(({ id }) => id),
    type: 'SYSTEM',
    title: 'Yordam: yangi savol',
    message: `${req.user?.name ?? 'Xodim'}: ${question}`,
    actionUrl: `/faq?yangi=${encodeURIComponent(question)}`,
    evenIfInvoice: true,
  });
  // Yetib bormagan savolni "yuborildi" deb aytmaslik uchun
  if (!sent) return res.status(500).json({ error: "Savol yuborilmadi. Qayta urinib ko'ring." });
  res.status(201).json({ sent: true });
});

router.post('/', requireAuth('ADMIN'), async (req, res) => {
  const parsed = faqSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });
  const last = await prisma.faq.aggregate({ _max: { orderIndex: true } });
  res.status(201).json(await prisma.faq.create({ data: { ...parsed.data, orderIndex: (last._max.orderIndex ?? -1) + 1 } }));
});

// Butun ro'yxat yangi tartibda keladi. '/:id' dan OLDIN turishi shart
router.put('/order', requireAuth('ADMIN'), async (req, res) => {
  const parsed = orderSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Tartib noto'g'ri yuborildi" });
  await prisma.$transaction(parsed.data.ids.map((id, orderIndex) =>
    prisma.faq.updateMany({ where: { id, orderIndex: { not: orderIndex } }, data: { orderIndex } })));
  res.json({ success: true });
});

router.put('/:id', requireAuth('ADMIN'), async (req, res) => {
  const parsed = faqSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });
  const existing = await findFaq(req.params.id);
  if (!existing) return res.status(404).json({ error: "Savol topilmadi. U o'chirilgan bo'lishi mumkin." });
  res.json(await prisma.faq.update({ where: { id: existing.id }, data: parsed.data }));
});

router.delete('/:id', requireAuth('ADMIN'), async (req, res) => {
  const existing = await findFaq(req.params.id);
  if (!existing) return res.status(404).json({ error: "Savol topilmadi. U o'chirilgan bo'lishi mumkin." });
  await prisma.faq.delete({ where: { id: existing.id } });
  setAuditDetail(res, { name: existing.question });
  res.status(204).send();
});

export default router;
