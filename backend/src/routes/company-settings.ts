import { Router } from 'express';
import { prisma } from '../prisma';
import { requireAuth, AuthRequest } from '../middleware/auth';
import { z } from 'zod';

const router = Router();

const required = (message: string) => z.string({ message }).trim().min(1, message);
// Bo'sh yuborilgan maydon bazada ham bo'shaydi; umuman yuborilmagani o'zgarmaydi
const clearable = z.string().trim().transform((value) => value || null).optional();

const companySettingsSchema = z.object({
  name: required('Kompaniya nomini yozing'),
  legalAddress: required('Yuridik manzilni yozing'),
  actualAddress: required('Haqiqiy manzilni yozing'),
  inn: clearable,
  director: clearable,
  phone: clearable,
  email: z.union([z.literal(''), z.string().trim().email("Email noto'g'ri yozilgan")]).transform((value) => value || null).optional(),
  bankName: clearable,
  bankAddress: clearable,
  bankAccount: clearable,
  mfo: clearable,
  swiftCode: clearable,
  correspondentBank: clearable,
  correspondentBankAddress: clearable,
  correspondentBankSwift: clearable,
});

// GET /company-settings - Kompaniya sozlamalarini olish
router.get('/', requireAuth('ADMIN'), async (req: AuthRequest, res) => {
  try {
    const settings = await prisma.companySettings.findFirst();
    
    if (!settings) {
      return res.json(null);
    }

    res.json(settings);
  } catch (error: any) {
    console.error('Error fetching company settings:', error);
    res.status(500).json({ error: error.message || 'Xatolik yuz berdi' });
  }
});

/**
 * GET /company-settings/requisites — shartnomadagi «БАЖАРУВЧИ» ustuni uchun.
 *
 * `GET /` faqat ADMIN uchun ochiq, shartnomani esa har qanday xodim tuzadi:
 * o'sha yerdan so'ralganda 403 qaytardi va Bajaruvchi rekvizitlari bo'sh
 * qolardi. Shu sababli faqat hujjatga tushadigan maydonlar alohida beriladi —
 * bank-korrespondent va SWIFT kabi qolgan sozlamalar bu yerga chiqmaydi.
 */
router.get('/requisites', requireAuth(), async (_req: AuthRequest, res) => {
  try {
    const settings = await prisma.companySettings.findFirst({
      select: {
        name: true,
        inn: true,
        director: true,
        legalAddress: true,
        bankName: true,
        bankAccount: true,
        mfo: true,
        phone: true,
        email: true,
      },
    });

    res.json(settings ?? null);
  } catch (error: any) {
    console.error('Error fetching company requisites:', error);
    res.status(500).json({ error: error.message || 'Xatolik yuz berdi' });
  }
});

// POST /company-settings - Kompaniya sozlamalarini yaratish/yangilash
router.post('/', requireAuth('ADMIN'), async (req: AuthRequest, res) => {
  const parsed = companySettingsSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0].message });
  }
  try {
    const existing = await prisma.companySettings.findFirst({ select: { id: true } });
    const settings = existing
      ? await prisma.companySettings.update({ where: { id: existing.id }, data: parsed.data })
      : await prisma.companySettings.create({ data: parsed.data });
    res.json(settings);
  } catch (error) {
    console.error('Error saving company settings:', error);
    res.status(500).json({ error: "Kompaniya ma'lumotlari saqlanmadi" });
  }
});

export default router;
