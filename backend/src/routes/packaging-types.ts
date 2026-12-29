import { Router } from 'express';
import { prisma } from '../prisma';
import { setAuditDetail } from '../middleware/audit';
import { requireAuth, AuthRequest } from '../middleware/auth';
import { z } from 'zod';

const router = Router();

/** Barcha foydalanuvchilar o‘qishi mumkin (invoyda qadoq turi kodini tanlash, FSS backendda shu ro‘yxatdan foydalanadi) */
router.get('/', requireAuth(), async (_req, res) => {
  try {
    const list = await prisma.packagingType.findMany({
      orderBy: [{ orderIndex: 'asc' }, { id: 'asc' }],
    });
    res.json(list.map(toDto));
  } catch (error) {
    console.error('[packaging-types] GET error:', error);
    res.status(500).json({ error: "Qadoq turlarini yuklab bo'lmadi" });
  }
});

/** Prisma Decimal -> number, invoys tekshiruvi raqam bilan ishlaydi */
function toDto(p: { id: number; name: string; code: string | null; tareMin: unknown; tareMax: unknown }) {
  return {
    id: String(p.id),
    name: p.name,
    code: p.code || '',
    tareMin: p.tareMin != null ? Number(p.tareMin) : null,
    tareMax: p.tareMax != null ? Number(p.tareMax) : null,
  };
}

// Tara oralig'i ixtiyoriy — ikkala chegara bo'lmasa bu tur uchun tekshiruv yurmaydi (services/packaging-tare.ts)
const tareField = z.number({ message: "Tara son bo'lishi kerak" }).nonnegative("Tara manfiy bo'lmaydi").nullish().transform((value) => value ?? null);
const packagingSchema = z.object({
  name: z.string({ message: 'Qadoq nomini yozing' }).trim().min(1, 'Qadoq nomini yozing'),
  code: z.string().trim().default(''),
  tareMin: tareField,
  tareMax: tareField,
}).refine(({ tareMin, tareMax }) => tareMin === null || tareMax === null || tareMin <= tareMax, 'Taraning eng kami eng ko\'pidan katta bo\'lmaydi');

/** Sotuvchidan boshqa hamma xodim qo'shadi va o'zgartiradi, o'chirish faqat ADMIN'da */
router.post('/', requireAuth(), async (req: AuthRequest, res) => {
  if (req.user?.role === 'SELLER') {
    return res.status(403).json({ error: 'Sizga ruxsat berilmagan' });
  }
  const parsed = packagingSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });
  const orderIndex = await prisma.packagingType.count();
  res.json(toDto(await prisma.packagingType.create({ data: { ...parsed.data, orderIndex } })));
});

router.put('/:id', requireAuth(), async (req: AuthRequest, res) => {
  if (req.user?.role === 'SELLER') {
    return res.status(403).json({ error: 'Sizga ruxsat berilmagan' });
  }
  const id = parseInt(req.params.id, 10);
  if (!Number.isFinite(id)) return res.status(400).json({ error: "Noto'g'ri ID" });
  const parsed = packagingSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });
  if (!(await prisma.packagingType.findUnique({ where: { id }, select: { id: true } }))) {
    return res.status(404).json({ error: "Qadoq turi topilmadi, u o'chirilgan bo'lishi mumkin" });
  }
  res.json(toDto(await prisma.packagingType.update({ where: { id }, data: parsed.data })));
});

router.delete('/:id', requireAuth('ADMIN'), async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (!Number.isFinite(id)) return res.status(400).json({ error: "Noto'g'ri ID" });
  if (!(await prisma.packagingType.findUnique({ where: { id }, select: { id: true } }))) {
    return res.status(404).json({ error: "Qadoq turi allaqachon o'chirilgan" });
  }
  const { name } = await prisma.packagingType.delete({ where: { id } });
  setAuditDetail(res, { name });
  res.json({ success: true });
});

export default router;
