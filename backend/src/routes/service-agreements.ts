import { Router } from 'express';
import { Prisma } from '@prisma/client';
import { prisma } from '../prisma';
import { requireAuth, AuthRequest } from '../middleware/auth';
import { setAuditDetail } from '../middleware/audit';
import { agreementChanges, nextAgreementNumber } from './service-agreements.helpers';
import {
  agreementCreateSchema,
  agreementUpdateSchema,
  terminateSchema,
  AgreementCreateInput,
} from './service-agreements.schema';

const router = Router();

/** Tarif va kredit limitini ko'radigan, shartnomani o'zgartiradigan rollar */
const AGREEMENT_MANAGER_ROLES = ['ADMIN', 'MANAGER'];
const canManageAgreements = (req: AuthRequest): boolean =>
  !!req.user && AGREEMENT_MANAGER_ROLES.includes(req.user.role);

/** Boshqa xodimlarga: invoys va mijoz kartochkasiga yetarli maydonlar, narx shartlarisiz */
const agreementReferenceSelect = {
  id: true,
  clientId: true,
  agreementNumber: true,
  agreementDate: true,
  status: true,
  customerName: true,
  customerInn: true,
} satisfies Prisma.ServiceAgreementSelect;

const isPrismaError = (error: unknown, code: string): boolean =>
  typeof error === 'object' && error !== null && (error as { code?: string }).code === code;

/** Ro'yxat: bitta `q` maydoni korxona nomi, INN va shartnoma raqami bo'ylab qidiradi */
const agreementListSelect = {
  id: true,
  clientId: true,
  agreementNumber: true,
  agreementDate: true,
  status: true,
  customerName: true,
  customerInn: true,
  paymentModel: true,
  pricingMode: true,
  mainTariffBhm: true,
  mainTariffUzs: true,
  creditLimit: true,
} satisfies Prisma.ServiceAgreementSelect;

router.get('/', requireAuth(), async (req: AuthRequest, res) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const status = typeof req.query.status === 'string' ? req.query.status : '';
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 25));
    // Mijoz kartochkasi aynan shu mijozning shartnomalarini so'raydi
    const clientId = Number(req.query.clientId) || 0;

    // Ro'yxat sahifasi faqat jadval maydonlarini va holatlar sanog'ini so'raydi (view=list)
    const listView = req.query.view === 'list';

    const baseWhere = {
      ...(clientId > 0 ? { clientId } : {}),
      ...(q
        ? {
            OR: [
              { customerName: { contains: q, mode: 'insensitive' as const } },
              { customerInn: { contains: q, mode: 'insensitive' as const } },
              { agreementNumber: { contains: q, mode: 'insensitive' as const } },
            ],
          }
        : {}),
    };
    const where = {
      ...baseWhere,
      ...(status && ['DRAFT', 'ACTIVE', 'TERMINATED'].includes(status)
        ? { status: status as 'DRAFT' | 'ACTIVE' | 'TERMINATED' }
        : {}),
    };
    const findArgs = {
      where,
      orderBy: [{ agreementDate: 'desc' as const }, { id: 'desc' as const }],
      skip: (page - 1) * limit,
      take: limit,
    };

    if (!canManageAgreements(req)) {
      const [items, total] = await Promise.all([
        prisma.serviceAgreement.findMany({ ...findArgs, select: agreementReferenceSelect }),
        prisma.serviceAgreement.count({ where }),
      ]);
      return res.json({ items, total, page, limit });
    }

    if (listView) {
      const [items, total, grouped] = await Promise.all([
        prisma.serviceAgreement.findMany({ ...findArgs, select: agreementListSelect }),
        prisma.serviceAgreement.count({ where }),
        prisma.serviceAgreement.groupBy({ by: ['status'], where: baseWhere, _count: { _all: true } }),
      ]);
      const counts = { DRAFT: 0, ACTIVE: 0, TERMINATED: 0 };
      for (const row of grouped) counts[row.status] = row._count._all;
      return res.json({ items, total, page, limit, counts });
    }

    const [items, total] = await Promise.all([
      prisma.serviceAgreement.findMany(findArgs),
      prisma.serviceAgreement.count({ where }),
    ]);

    res.json({ items, total, page, limit });
  } catch (error: unknown) {
    console.error('[service-agreements] GET error:', error);
    res.status(500).json({ error: 'Shartnomalarni olishda xatolik' });
  }
});

/** Keyingi bo'sh shartnoma raqami */
router.get('/next-number', requireAuth(...AGREEMENT_MANAGER_ROLES), async (req, res) => {
  const year = Number(req.query.year) || new Date().getFullYear();
  const rows = await prisma.serviceAgreement.findMany({
    where: { agreementNumber: { startsWith: `${year}/` } },
    select: { agreementNumber: true },
  });
  res.json({ agreementNumber: nextAgreementNumber(year, rows.map((r) => r.agreementNumber)) });
});

router.get('/:id', requireAuth(...AGREEMENT_MANAGER_ROLES), async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (!Number.isFinite(id)) return res.status(400).json({ error: 'Invalid id' });
  const item = await prisma.serviceAgreement.findUnique({ where: { id } });
  if (!item) return res.status(404).json({ error: 'Shartnoma topilmadi' });
  res.json(item);
});

// Zod chiqarishida `agreementDate` matn (string), Prisma esa `Date` kutadi.
// Qolgan maydonlar Zod tipini saqlab qoladi — shu sababli Prisma create
// chaqiruvida `as never` kerak bo'lmaydi (u strukturaviy nomuvofiqliklarni
// butunlay yashirib qo'yardi).
type PrismaCreateData = Omit<AgreementCreateInput, 'agreementDate'> & { agreementDate: Date };

/** Zod natijasini Prisma `data` ga o'giradi (sana matndan Date ga) */
function toPrismaData(input: AgreementCreateInput): PrismaCreateData {
  const { agreementDate, ...rest } = input;
  return { ...rest, agreementDate: new Date(agreementDate) };
}

router.post('/', requireAuth(...AGREEMENT_MANAGER_ROLES), async (req: AuthRequest, res) => {
  const parsed = agreementCreateSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  try {
    const created = await prisma.serviceAgreement.create({
      data: {
        ...toPrismaData(parsed.data),
        createdById: req.user?.id ?? null,
        updatedById: req.user?.id ?? null,
      },
    });
    setAuditDetail(res, { contractNumber: created.agreementNumber, name: created.customerName });
    res.status(201).json(created);
  } catch (error: unknown) {
    if (isPrismaError(error, 'P2002')) {
      return res.status(409).json({ error: 'Bu shartnoma raqami allaqachon band' });
    }
    console.error('[service-agreements] POST error:', error);
    res.status(500).json({ error: 'Shartnoma yaratishda xatolik' });
  }
});

/**
 * PATCH uchun: `agreementDate` kelgan bo'lsa Date'ga o'giradi, kelmagan bo'lsa
 * maydonni umuman qo'shmaydi — qolgan barcha maydonlar Zod tipida o'zgarishsiz
 * o'tadi (agreementUpdateSchema qisman/partial bo'lgani uchun generik ishlatiladi).
 */
function toPrismaUpdateData<T extends { agreementDate?: string }>(
  input: T,
): Omit<T, 'agreementDate'> & { agreementDate?: Date } {
  const { agreementDate, ...rest } = input;
  return agreementDate !== undefined ? { ...rest, agreementDate: new Date(agreementDate) } : rest;
}

router.patch('/:id', requireAuth(...AGREEMENT_MANAGER_ROLES), async (req: AuthRequest, res) => {
  const id = parseInt(req.params.id, 10);
  if (!Number.isFinite(id)) return res.status(400).json({ error: 'Invalid id' });
  const parsed = agreementUpdateSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  try {
    const before = await prisma.serviceAgreement.findUnique({ where: { id } });
    if (!before) return res.status(404).json({ error: 'Shartnoma topilmadi' });
    if (before.status === 'TERMINATED') return res.status(400).json({ error: "Tugatilgan shartnoma o'zgartirilmaydi" });
    // Aks holda faol shartnomani qoralamaga qaytarib, keyin o'chirib yuborish mumkin bo'lardi
    if (before.status === 'ACTIVE' && parsed.data.status === 'DRAFT') {
      return res.status(400).json({ error: "Faol shartnoma qoralamaga qaytarilmaydi, uni tugatish mumkin" });
    }
    const updated = await prisma.serviceAgreement.update({
      // Tekshiruv bilan yozuv orasida holat o'zgargan bo'lsa, hech narsa yozilmaydi (P2025)
      where: { id, status: before.status },
      data: {
        ...toPrismaUpdateData(parsed.data),
        updatedById: req.user?.id ?? null,
      },
    });
    setAuditDetail(res, {
      contractNumber: updated.agreementNumber,
      name: updated.customerName,
      changes: agreementChanges(before, updated, Object.keys(parsed.data)),
    });
    res.json(updated);
  } catch (error: unknown) {
    if (isPrismaError(error, 'P2025')) {
      return res.status(400).json({ error: "Shartnoma boshqa joyda o'zgartirilgan. Sahifani yangilab, qayta kiriting." });
    }
    if (isPrismaError(error, 'P2002')) {
      return res.status(409).json({ error: 'Bu shartnoma raqami allaqachon band' });
    }
    console.error('[service-agreements] PATCH error:', error);
    res.status(500).json({ error: 'Shartnomani yangilashda xatolik' });
  }
});

router.post('/:id/terminate', requireAuth(...AGREEMENT_MANAGER_ROLES), async (req: AuthRequest, res) => {
  const id = parseInt(req.params.id, 10);
  if (!Number.isFinite(id)) return res.status(400).json({ error: 'Invalid id' });
  const parsed = terminateSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  try {
    const updated = await prisma.serviceAgreement.update({
      // Tugatilganini qayta tugatib, sanasi va sababini almashtirib bo'lmaydi
      where: { id, status: { not: 'TERMINATED' } },
      data: {
        status: 'TERMINATED',
        terminatedAt: new Date(),
        terminationReason: parsed.data.terminationReason,
        updatedById: req.user?.id ?? null,
      },
    });
    setAuditDetail(res, {
      contractNumber: updated.agreementNumber,
      name: updated.customerName,
      terminationReason: updated.terminationReason,
    });
    res.json(updated);
  } catch (error: unknown) {
    if (isPrismaError(error, 'P2025')) return res.status(404).json({ error: 'Shartnoma topilmadi' });
    console.error('[service-agreements] TERMINATE error:', error);
    res.status(500).json({ error: 'Shartnomani tugatishda xatolik' });
  }
});

/**
 * Qoralamani bazadan butunlay o'chiradi. Amal QAYTARILMAYDI, shuning uchun
 * frontend tasdiqlash so'raydi. Tuzilgan shartnoma o'chirilmaydi: uning raqami
 * bo'shab, `nextAgreementNumber` uni boshqa mijozga berib yuborardi. Uni
 * tugatish uchun `POST /:id/terminate` bor.
 */
router.delete('/:id', requireAuth(...AGREEMENT_MANAGER_ROLES), async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (!Number.isFinite(id)) return res.status(400).json({ error: 'Invalid id' });
  try {
    const found = await prisma.serviceAgreement.findUnique({ where: { id }, select: { status: true } });
    if (!found) return res.status(404).json({ error: 'Shartnoma topilmadi' });
    if (found.status !== 'DRAFT') {
      return res.status(400).json({ error: "Faqat qoralama o'chiriladi. Tuzilgan shartnomani tugatish mumkin." });
    }
    const deleted = await prisma.serviceAgreement.delete({ where: { id, status: 'DRAFT' } });
    setAuditDetail(res, {
      contractNumber: deleted.agreementNumber,
      name: deleted.customerName,
      customerInn: deleted.customerInn,
      status: deleted.status,
    });
    res.status(204).end();
  } catch (error: unknown) {
    // P2025 — o'chiriladigan yozuv topilmadi
    if (isPrismaError(error, 'P2025')) {
      return res.status(404).json({ error: 'Shartnoma topilmadi' });
    }
    console.error('[service-agreements] DELETE error:', error);
    res.status(500).json({ error: 'Shartnomani o\'chirishda xatolik' });
  }
});

export default router;
