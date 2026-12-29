import { Router } from 'express';
import { prisma } from '../prisma';
import { setAuditDetail } from '../middleware/audit';
import { requireAuth } from '../middleware/auth';
import { z } from 'zod';

const router = Router();

/** Bitta sanaga ikki marta yozilgan bo'lsa, keyin qo'shilgani amal qiladi */
const NEWEST = [{ effectiveFrom: 'desc' as const }, { id: 'desc' as const }];

// ─── Get current BXM (latest effectiveFrom <= now) ───────────────────
router.get('/current', requireAuth(), async (req, res) => {
  try {
    const bxm = await prisma.bXMConfig.findFirst({
      where: { effectiveFrom: { lte: new Date() } },
      orderBy: NEWEST,
    });

    if (!bxm) {
      // No BXM yet — create default
      const created = await prisma.bXMConfig.create({
        data: {
          amountUsd: 34.4,
          amountUzs: 412000,
          effectiveFrom: new Date(),
          note: 'Boshlang\'ich qiymat',
        },
      });
      return res.json(created);
    }

    res.json(bxm);
  } catch (error: any) {
    console.error('Error fetching current BXM:', error);
    res.status(500).json({ error: error.message });
  }
});

// ─── Get BXM that was effective at a specific date ───────────────────
router.get('/at-date', requireAuth(), async (req, res) => {
  try {
    const { date } = req.query;
    if (!date || typeof date !== 'string') {
      return res.status(400).json({ error: 'date parametri kerak (ISO format)' });
    }
    const targetDate = new Date(date);

    const bxm = await prisma.bXMConfig.findFirst({
      where: { effectiveFrom: { lte: targetDate } },
      orderBy: NEWEST,
    });

    if (!bxm) {
      return res.json({ amountUsd: 34.4, amountUzs: 412000 });
    }

    res.json(bxm);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// ─── Get all BXM history (sorted by effectiveFrom desc) ──────────────
router.get('/', requireAuth('ADMIN'), async (req, res) => {
  try {
    const bxmList = await prisma.bXMConfig.findMany({
      orderBy: NEWEST,
    });
    res.json(bxmList);
  } catch (error: any) {
    console.error('Error fetching BXM list:', error);
    res.status(500).json({ error: error.message });
  }
});

// ─── Create new BXM rate ──────────────────────────────────────────────
// Bor yozuv tahrirlanmaydi: yangi qiymat o'z sanasi bilan qo'shiladi, xato yozuv o'chiriladi
const amount = z.number({ message: 'Summani yozing' }).positive("Summa 0 dan katta bo'lishi kerak");
const createBXMSchema = z.object({
  amountUsd: amount,
  amountUzs: amount,
  effectiveFrom: z.string().datetime({ offset: true, message: 'Sanani tanlang' }).optional(), // berilmasa hozirdan
  note: z.string().trim().max(500, 'Izoh juda uzun').optional(),
});

router.post('/', requireAuth('ADMIN'), async (req, res) => {
  const parsed = createBXMSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0].message });
  }
  const { effectiveFrom, note, ...amounts } = parsed.data;
  try {
    const bxm = await prisma.bXMConfig.create({
      data: { ...amounts, effectiveFrom: effectiveFrom ? new Date(effectiveFrom) : new Date(), note: note || null },
    });
    res.status(201).json(bxm);
  } catch (error) {
    console.error('Error creating BXM:', error);
    res.status(500).json({ error: "BXM qo'shilmadi" });
  }
});

// ─── Delete a BXM record ──────────────────────────────────────────────
router.delete('/:id', requireAuth('ADMIN'), async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: "Noto'g'ri ID" });
  try {
    // Amaldagi qiymatsiz qolib ketmasin: kelgusi sanadagi yozuvlar hisobga kirmaydi
    const now = new Date();
    const record = await prisma.bXMConfig.findUnique({ where: { id } });
    if (!record) return res.status(404).json({ error: "Bu yozuv allaqachon o'chirilgan" });
    if (record.effectiveFrom <= now && (await prisma.bXMConfig.count({ where: { effectiveFrom: { lte: now } } })) <= 1) {
      return res.status(400).json({ error: "Yagona amaldagi BXM o'chirilmaydi. Avval yangi qiymatni qo'shing." });
    }
    await prisma.bXMConfig.delete({ where: { id } });
    setAuditDetail(res, { name: `BXM ${record.amountUzs} so'm` });
    res.json({ success: true });
  } catch (error) {
    console.error('Error deleting BXM:', error);
    res.status(500).json({ error: "BXM yozuvi o'chirilmadi" });
  }
});

export default router;
