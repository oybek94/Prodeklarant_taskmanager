import type { CertifierFeeConfig } from '@prisma/client';
import { Router } from 'express';
import { prisma } from '../prisma';
import { requireAuth, AuthRequest } from '../middleware/auth';
import { z } from 'zod';

const router = Router();

const rate = z.coerce.number({ message: 'Summani yozing' }).min(0, "Summa manfiy bo'lmaydi").default(0);
const certifierFeeSchema = z.object({
  branchId: z.coerce.number().int().positive(),
  st1Rate: rate,
  fitoRate: rate,
  aktRate: rate,
  fumigationRate: rate,
  hiredWorkerRate: rate,
  serviceFeeTaxRatePercent: z.coerce.number({ message: 'Foizni yozing' }).min(0, "Foiz 0 dan 100 gacha bo'ladi").max(100, "Foiz 0 dan 100 gacha bo'ladi").default(9.5),
});

const toDto = (config: CertifierFeeConfig) => ({
  id: config.id,
  st1Rate: Number(config.st1Rate),
  fitoRate: Number(config.fitoRate),
  aktRate: Number(config.aktRate),
  fumigationRate: Number(config.fumigationRate),
  hiredWorkerRate: Number(config.hiredWorkerRate),
  serviceFeeTaxRatePercent: Number(config.serviceFeeTaxRatePercent),
  createdAt: config.createdAt,
});

// GET /certifier-fee-config - Har filialning amaldagi va undan oldingi tarifi; kiritilmagan bo'lsa null
router.get('/', requireAuth('ADMIN'), async (_req: AuthRequest, res) => {
  try {
    const branches = await prisma.branch.findMany({
      orderBy: { name: 'asc' },
      select: { id: true, name: true, isActive: true, certifierFeeConfigs: { orderBy: { createdAt: 'desc' }, take: 2 } },
    });
    res.json(branches.map(({ certifierFeeConfigs: [current, previous], ...branch }) => ({
      branch,
      current: current ? toDto(current) : null,
      previous: previous ? toDto(previous) : null,
    })));
  } catch (error) {
    console.error('Error fetching certifier fee config:', error);
    res.status(500).json({ error: "Sertifikatchi tariflarini yuklab bo'lmadi" });
  }
});

// POST /certifier-fee-config - Filial uchun yangi tarif (eskisi tarixda qoladi)
router.post('/', requireAuth('ADMIN'), async (req: AuthRequest, res) => {
  const parsed = certifierFeeSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0].message });
  }
  try {
    const config = await prisma.certifierFeeConfig.create({ data: parsed.data });
    res.status(201).json(toDto(config));
  } catch (error) {
    console.error('Error saving certifier fee config:', error);
    res.status(500).json({ error: 'Sertifikatchi tarifi saqlanmadi' });
  }
});

export default router;
