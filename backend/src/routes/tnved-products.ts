import { Router } from 'express';
import { prisma } from '../prisma';
import { setAuditDetail } from '../middleware/audit';
import { requireAuth, AuthRequest } from '../middleware/auth';
import { z } from 'zod';

const router = Router();

/** Barcha foydalanuvchilar o'qishi mumkin (invoyda mahsulot tanlash uchun) */
router.get('/', requireAuth(), async (_req, res) => {
  try {
    const list = await prisma.tnvedProduct.findMany({
      orderBy: [{ orderIndex: 'asc' }, { id: 'asc' }],
    });
    res.json(list.map(toDto));
  } catch (error) {
    console.error('[tnved-products] GET error:', error);
    res.status(500).json({ error: "Mahsulotlar ro'yxatini yuklab bo'lmadi" });
  }
});

const productSchema = z.object({
  name: z.string({ message: 'Mahsulot nomini yozing' }).trim().min(1, 'Mahsulot nomini yozing'),
  code: z.string().trim().default(''),
  botanicalName: z.string().trim().nullish().transform((value) => value || null),
});

const toDto = (p: { id: number; name: string; code: string; botanicalName: string | null }) => ({
  id: String(p.id),
  name: p.name,
  code: p.code || '',
  botanicalName: p.botanicalName || undefined,
});

/** Sotuvchidan boshqa hamma xodim qo'shadi va o'zgartiradi, o'chirish faqat ADMIN'da */
router.post('/', requireAuth(), async (req: AuthRequest, res) => {
  if (req.user?.role === 'SELLER') {
    return res.status(403).json({ error: 'Sizga ruxsat berilmagan' });
  }
  const parsed = productSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });
  const orderIndex = await prisma.tnvedProduct.count();
  res.json(toDto(await prisma.tnvedProduct.create({ data: { ...parsed.data, orderIndex } })));
});

router.put('/:id', requireAuth(), async (req: AuthRequest, res) => {
  if (req.user?.role === 'SELLER') {
    return res.status(403).json({ error: 'Sizga ruxsat berilmagan' });
  }
  const id = parseInt(req.params.id, 10);
  if (!Number.isFinite(id)) return res.status(400).json({ error: "Noto'g'ri ID" });
  const parsed = productSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });
  if (!(await prisma.tnvedProduct.findUnique({ where: { id }, select: { id: true } }))) {
    return res.status(404).json({ error: "Mahsulot topilmadi, u o'chirilgan bo'lishi mumkin" });
  }
  res.json(toDto(await prisma.tnvedProduct.update({ where: { id }, data: parsed.data })));
});

router.delete('/:id', requireAuth('ADMIN'), async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (!Number.isFinite(id)) return res.status(400).json({ error: "Noto'g'ri ID" });
  if (!(await prisma.tnvedProduct.findUnique({ where: { id }, select: { id: true } }))) {
    return res.status(404).json({ error: "Mahsulot allaqachon o'chirilgan" });
  }
  const { name } = await prisma.tnvedProduct.delete({ where: { id } });
  setAuditDetail(res, { name });
  res.json({ success: true });
});

export default router;
