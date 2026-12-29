import { Router, type NextFunction, type Response } from 'express';
import { z } from 'zod';
import { prisma } from '../prisma';
import { setAuditDetail } from '../middleware/audit';
import { requireAuth, AuthRequest } from '../middleware/auth';
import { sortRegionsByUsage } from '../utils/region-usage';

const router = Router();

/** Tumanlar tartibi shuncha so'nggi invoysga qarab belgilanadi: mavsum almashsa, tartib ham almashadi */
const USAGE_INVOICES = 1000;

const regionCodeSchema = z.object({
  name: z.string({ message: 'Hudud nomini yozing' }).trim().min(1, 'Hudud nomini yozing'),
  internalCode: z.string({ message: 'Ichki kodni yozing' }).trim().min(1, 'Ichki kodni yozing'),
  externalCode: z.string({ message: 'Tashqi kodni yozing' }).trim().min(1, 'Tashqi kodni yozing'),
});

const notSeller = (req: AuthRequest, res: Response, next: NextFunction) => {
  if (req.user?.role === 'SELLER') {
    res.status(403).json({ error: 'Sizga ruxsat berilmagan' });
    return;
  }
  next();
};

// GET /api/region-codes - alifbo bo'yicha; ?sort=usage — invoyslarda ko'p tanlangani tepada
router.get('/', requireAuth(), async (req, res) => {
  try {
    const regionCodes = await prisma.regionCode.findMany({
      orderBy: { name: 'asc' },
    });
    if (req.query.sort !== 'usage') return res.json(regionCodes);
    const invoices = await prisma.invoice.findMany({ select: { additionalInfo: true }, orderBy: { id: 'desc' }, take: USAGE_INVOICES });
    res.json(sortRegionsByUsage(regionCodes, invoices.map((i) => i.additionalInfo)));
  } catch (error) {
    console.error('Error fetching region codes:', error);
    res.status(500).json({ error: 'Hudud kodlarini yuklashda xatolik yuz berdi' });
  }
});

// POST /api/region-codes - Create new region code
router.post('/', requireAuth(), notSeller, async (req, res) => {
  const parsed = regionCodeSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });
  try {
    res.status(201).json(await prisma.regionCode.create({ data: parsed.data }));
  } catch (error) {
    console.error('Error creating region code:', error);
    res.status(500).json({ error: "Hudud kodi qo'shilmadi" });
  }
});

// PUT /api/region-codes/:id - Xato yozilgan kodni tuzatish: o'chirib qayta qo'shilsa filial tumansiz qolardi
router.put('/:id', requireAuth(), notSeller, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: "Noto'g'ri ID" });
  const parsed = regionCodeSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });
  try {
    if (!(await prisma.regionCode.findUnique({ where: { id }, select: { id: true } }))) {
      return res.status(404).json({ error: 'Hudud kodi topilmadi' });
    }
    res.json(await prisma.regionCode.update({ where: { id }, data: parsed.data }));
  } catch (error) {
    console.error('Error updating region code:', error);
    res.status(500).json({ error: 'Hudud kodi saqlanmadi' });
  }
});

// DELETE /api/region-codes/:id - faqat ADMIN: bog'langan filial tumansiz qoladi
router.delete('/:id', requireAuth('ADMIN'), async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: "Noto'g'ri ID" });
  try {
    const existing = await prisma.regionCode.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({ error: 'Hudud kodi topilmadi' });
    }
    await prisma.regionCode.delete({ where: { id } });
    setAuditDetail(res, { name: existing.name });
    res.status(204).send();
  } catch (error) {
    console.error('Error deleting region code:', error);
    res.status(500).json({ error: "Hudud kodi o'chirilmadi" });
  }
});

export default router;
