import { Router } from 'express';
import { prisma } from '../prisma';
import { setAuditDetail } from '../middleware/audit';
import { requireAuth, requireSelfOrAdmin } from '../middleware/auth';
import { z } from 'zod';
import { getWorkerKpiStats } from '../services/kpi';

const router = Router();

// ─── Hamma narxlar, yangisi oldin: amaldagi, oldingi va rejalashtirilganini sahifa o'zi ajratadi ───
router.get('/configs/history', requireAuth(), async (_req, res) => {
  const configs = await prisma.kpiConfig.findMany({
    orderBy: [{ effectiveFrom: 'desc' }, { id: 'desc' }],
  });
  res.json(configs);
});

// ─── Yangi narxlar: faqat o'zgargan bosqichlar, bitta sanadan ───
// Bor yozuv ustidan yozilmaydi. Bosqich qo'shish va o'chirish yo'q: 8 ta bosqich STAGE_TEMPLATES da qotirilgan
const batchCreateSchema = z.object({
  effectiveFrom: z.string().datetime({ offset: true, message: 'Sanani tanlang' }).optional(), // berilmasa hozirdan
  note: z.string().trim().max(500, 'Izoh juda uzun').optional(),
  prices: z.array(z.object({
    stageName: z.string().trim().min(1),
    price: z.number({ message: 'Narxni yozing' }).nonnegative("Narx manfiy bo'lmaydi"),
  })).min(1, "Hech bir narx o'zgarmagan"),
});

router.post('/configs/batch', requireAuth('ADMIN'), async (req, res) => {
  const parsed = batchCreateSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });

  const { note, prices } = parsed.data;
  const effectiveFrom = parsed.data.effectiveFrom ? new Date(parsed.data.effectiveFrom) : new Date();

  const old = await Promise.all(prices.map(({ stageName }) => prisma.kpiConfig.findFirst({
    where: { stageName, effectiveFrom: { lte: effectiveFrom } },
    orderBy: [{ effectiveFrom: 'desc' }, { id: 'desc' }],
    select: { price: true },
  })));
  const result = await prisma.$transaction(
    prices.map((item) => prisma.kpiConfig.create({ data: { ...item, effectiveFrom, note: note || null } }))
  );
  setAuditDetail(res, {
    changes: prices.map(({ stageName, price }, i) => ({ fieldLabel: stageName, oldValue: String(old[i]?.price ?? '—'), newValue: String(price) })),
  });
  res.json(result);
});

// ─── Rejalashtirilgan narxni bekor qilish: kuchga kirgani o'chmaydi, u bilan ish haqi hisoblangan ───
router.delete('/configs/:id', requireAuth('ADMIN'), async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: "Noto'g'ri ID" });
  const record = await prisma.kpiConfig.findUnique({ where: { id } });
  if (!record) return res.status(404).json({ error: "Bu yozuv allaqachon o'chirilgan" });
  if (record.effectiveFrom <= new Date()) return res.status(400).json({ error: "Kuchga kirgan narx o'chirilmaydi. Yangi narx qo'shing." });
  await prisma.kpiConfig.delete({ where: { id } });
  setAuditDetail(res, { name: `${record.stageName}: ${record.price}` });
  res.json({ success: true });
});

// ─── KPI Logs ───
router.get('/logs', requireAuth('ADMIN'), async (_req, res) => {
  const logs = await prisma.kpiLog.findMany({
    orderBy: { createdAt: 'desc' },
    take: 200,
  });
  res.json(logs);
});

// ─── Worker Performance Stats ───
router.get('/worker-stats/:workerId', requireAuth(), requireSelfOrAdmin('workerId'), async (req, res) => {
  try {
    const workerId = parseInt(req.params.workerId, 10);
    if (isNaN(workerId)) {
      return res.status(400).json({ error: "Noto'g'ri ishchi IDsi" });
    }

    const { startDate, endDate } = req.query;

    let start: Date | undefined;
    let end: Date | undefined;

    if (startDate) {
      start = new Date(startDate as string);
    }
    if (endDate) {
      end = new Date(endDate as string);
    }

    const stats = await getWorkerKpiStats(workerId, start, end);
    res.json(stats);
  } catch (error: any) {
    console.error('Error fetching worker KPI stats:', error);
    res.status(500).json({ error: "Ishchi statistikasini yuklashda xatolik yuz berdi" });
  }
});

export default router;
