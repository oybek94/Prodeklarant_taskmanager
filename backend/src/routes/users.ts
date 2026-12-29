import { invalidateStaffSession } from '../utils/staff-session';
import { Router } from 'express';
import { prisma } from '../prisma';
import { requireAuth, AuthRequest } from '../middleware/auth';
import { hashPassword, MIN_PASSWORD_LENGTH, PASSWORD_TOO_SHORT_MESSAGE } from '../utils/hash';
import { z } from 'zod';
import { confirmPassword } from '../utils/confirm-password';
import { googleEmailField, GOOGLE_EMAIL_TAKEN_MESSAGE } from '../utils/google-email';
import { normalizeStaffPhone, INVALID_PHONE_MESSAGE, PHONE_TAKEN_MESSAGE } from '../utils/phone';

const router = Router();

router.get('/', requireAuth(), async (req: AuthRequest, res) => {
  // Lightweight list for dropdowns (e.g. mijozni xodimga biriktirish) — har qanday
  // autentifikatsiyalangan foydalanuvchi ko'ra oladi, moliyaviy/maxfiy maydonlarsiz.
  if (req.query.selectList === 'true') {
    try {
      const users = await prisma.user.findMany({
        where: { active: true },
        select: { id: true, name: true, role: true },
        orderBy: { name: 'asc' },
      });
      return res.json(users);
    } catch (error: any) {
      console.error('[Users] Error fetching select list:', error);
      return res.status(500).json({ error: 'Xodimlar ro\'yxatini yuklashda xatolik yuz berdi' });
    }
  }

  if (req.user?.role !== 'ADMIN') {
    return res.status(403).json({ error: 'Forbidden' });
  }

  try {
    console.log('[Users] Fetching users...');
    const users = await prisma.user.findMany({
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        googleEmail: true,
        role: true,
        branchId: true,
        position: true,
        salary: true,
        active: true,
        createdAt: true,
        branch: {
          select: {
            id: true,
            name: true
          }
        },
      },
      orderBy: {
        name: 'asc',
      },
    });

    console.log(`[Users] Found ${users.length} users`);

    // Format users to ensure branch is null if branchId is null
    const formattedUsers = users.map((user: any) => {
      try {
        return {
          ...user,
          branch: user.branchId ? user.branch : null,
          salary: user.salary ? Number(user.salary) : null,
        };
      } catch (err) {
        console.error('Error formatting user:', user.id, err);
        return {
          ...user,
          branch: null,
          salary: user.salary ? Number(user.salary) : null,
        };
      }
    });

    console.log(`[Users] Returning ${formattedUsers.length} formatted users`);
    res.json(formattedUsers);
  } catch (error: any) {
    console.error('[Users] Error fetching users:', error);
    console.error('[Users] Error details:', {
      message: error.message,
      code: error.code,
      meta: error.meta,
      stack: error.stack,
    });
    res.status(500).json({
      error: error.message || 'Xatolik yuz berdi. Iltimos, database migration bajarilganligini tekshiring.',
      details: error instanceof Error ? error.stack : String(error),
      code: error.code || 'UNKNOWN_ERROR',
    });
  }
});

router.get('/:id', requireAuth('ADMIN'), async (req, res) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: parseInt(req.params.id) },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        googleEmail: true,
        role: true,
        branchId: true,
        position: true,
        salary: true,
        active: true,
        branch: { select: { id: true, name: true } },
      },
    });
    if (!user) return res.status(404).json({ error: 'User not found' });
    res.json(user);
  } catch (error: any) {
    console.error('Error fetching user:', error);
    res.status(500).json({
      error: error.message || 'Xatolik yuz berdi. Iltimos, database migration bajarilganligini tekshiring.'
    });
  }
});

const HAS_HISTORY = "Bu xodimning ish tarixi bor, shuning uchun o'chirib bo'lmaydi. Ishdan chiqqan bo'lsa, u arxivda turadi";
const STAFF_ROLES = ['ADMIN', 'MANAGER', 'DEKLARANT', 'SELLER', 'CERTIFICATE_WORKER'] as const;
const nameField = z.string().trim().min(2, "Ism kamida 2 ta harfdan iborat bo'lsin");
const emailField = z.string().email("Email noto'g'ri yozilgan");
const salaryField = z.number().nonnegative("Oylik manfiy bo'lmaydi");

const createUserSchema = z.object({
  name: nameField,
  email: emailField.optional(),
  password: z.string().min(MIN_PASSWORD_LENGTH, PASSWORD_TOO_SHORT_MESSAGE),
  role: z.enum(STAFF_ROLES),
  googleEmail: googleEmailField,
  // Telefon — tizimga kirish logini; har bir xodimda bo'lishi va takrorlanmasligi shart
  phone: z.string(),
  branchId: z.number().optional(),
  position: z.string().optional(),
  salary: salaryField.optional(),
});

router.post('/', requireAuth('ADMIN'), async (req: AuthRequest, res) => {
  try {
    const parsed = createUserSchema.safeParse(req.body);
    if (!parsed.success) {
      console.error('Validation error:', parsed.error);
      return res.status(400).json({ error: parsed.error.issues[0].message });
    }

    const phone = normalizeStaffPhone(parsed.data.phone);
    if (!phone) return res.status(400).json({ error: INVALID_PHONE_MESSAGE });
    const phoneOwner = await prisma.user.findFirst({ where: { phone }, select: { id: true } });
    if (phoneOwner) return res.status(400).json({ error: PHONE_TAKEN_MESSAGE });

    const { googleEmail } = parsed.data;
    if (googleEmail && (await prisma.user.findFirst({ where: { googleEmail }, select: { id: true } }))) {
      return res.status(400).json({ error: GOOGLE_EMAIL_TAKEN_MESSAGE });
    }

    // Yangi hisob ochish = kirish huquqi berish: admin o'z parolini tasdiqlaydi (PUT dagi izohga qarang)
    if (!(await confirmPassword(req, res, req.body?.currentPassword))) return;

    // Generate email if not provided
    let email = parsed.data.email;
    if (!email) {
      email = `user_${Date.now()}_${Math.random().toString(36).substring(7)}@local.test`;
    }

    const exists = await prisma.user.findUnique({ where: { email } });
    if (exists) {
      // If email exists, generate a new one
      email = `user_${Date.now()}_${Math.random().toString(36).substring(7)}@local.test`;
    }

    // BranchId logic: Manager roli uchun branchId optional, Deklarant uchun majburiy
    let branchId = parsed.data.branchId;
    if (parsed.data.role === 'MANAGER') {
      // Manager roli uchun branchId null bo'lishi mumkin (barcha filiallarga kirish)
      branchId = branchId || undefined;
    } else if (parsed.data.role === 'DEKLARANT') {
      // Deklarant roli uchun branchId majburiy
      if (!branchId) {
        const firstBranch = await prisma.branch.findFirst();
        if (firstBranch) {
          branchId = firstBranch.id;
        } else {
          return res.status(400).json({ error: 'Deklarant roli uchun filial tanlash majburiy. Iltimos, filial yarating.' });
        }
      }
    } else {
      // Admin roli uchun ham default branch
      if (!branchId) {
        const firstBranch = await prisma.branch.findFirst();
        if (firstBranch) {
          branchId = firstBranch.id;
        }
      }
    }

    console.log('Creating user with data:', {
      name: parsed.data.name,
      email: email,
      role: parsed.data.role,
      branchId
    });

    // Prisma data object - faqat mavjud field'larni qo'shamiz
    const userData: any = {
      name: parsed.data.name,
      email: email,
      phone,
      googleEmail: googleEmail ?? null,
      passwordHash: await hashPassword(parsed.data.password),
      role: parsed.data.role,
      branchId: branchId || null,
    };

    // Optional field'larni qo'shamiz
    if (parsed.data.position !== undefined && parsed.data.position !== null && parsed.data.position !== '') {
      userData.position = parsed.data.position;
    }
    // Decimal field uchun - faqat mavjud va null bo'lmagan qiymatni
    if (parsed.data.salary !== undefined && parsed.data.salary !== null && !isNaN(parsed.data.salary)) {
      userData.salary = parsed.data.salary;
    }

    const user = await prisma.user.create({
      data: userData,
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        branchId: true,
        position: true,
        salary: true,
      },
    });

    res.status(201).json(user);
  } catch (error: any) {
    console.error('Error creating user:', error);
    return res.status(500).json({ error: 'Xatolik yuz berdi' });
  }
});

const updateUserSchema = z.object({
  name: nameField.optional(),
  email: emailField.optional(),
  googleEmail: googleEmailField,
  // Bo'sh satr — "parolni o'zgartirma" (forma maydoni bo'sh qoldirilgan)
  password: z.string().min(MIN_PASSWORD_LENGTH, PASSWORD_TOO_SHORT_MESSAGE).optional().or(z.literal('')),
  role: z.enum(STAFF_ROLES).optional(),
  phone: z.string().optional(),
  branchId: z.union([z.number(), z.null()]).optional(),
  position: z.string().optional(),
  salary: salaryField.nullable().optional(), // null: yozilgani o'chiriladi
  active: z.boolean().optional(),
});

router.put('/:id', requireAuth('ADMIN'), async (req: AuthRequest, res) => {
  const parsed = updateUserSchema.safeParse(req.body);
  if (!parsed.success) {
    console.error('Validation error:', parsed.error);
    return res.status(400).json({ error: parsed.error.issues[0].message });
  }
  const data: any = { ...parsed.data };

  if (data.phone !== undefined) {
    const phone = normalizeStaffPhone(data.phone);
    if (!phone) return res.status(400).json({ error: INVALID_PHONE_MESSAGE });
    const phoneOwner = await prisma.user.findFirst({
      where: { phone, id: { not: parseInt(req.params.id) } },
      select: { id: true },
    });
    if (phoneOwner) return res.status(400).json({ error: PHONE_TAKEN_MESSAGE });
    data.phone = phone;
  }

  if (data.googleEmail) {
    const owner = await prisma.user.findFirst({
      where: { googleEmail: data.googleEmail, id: { not: parseInt(req.params.id) } },
      select: { id: true },
    });
    if (owner) return res.status(400).json({ error: GOOGLE_EMAIL_TAKEN_MESSAGE });
  }

  if (data.password) {
    data.passwordHash = await hashPassword(data.password);
  }
  // `password` Prisma maydoni emas — bo'sh satr bo'lsa ham update'ga o'tib ketmasin
  delete data.password;

  // BranchId logic: Manager roli uchun branchId null bo'lishi kerak
  // Agar branchId undefined bo'lsa, o'zgartirmaymiz (mavjud qiymatni saqlaymiz)
  if (data.role === 'MANAGER') {
    data.branchId = null;
  } else if (data.role === 'DEKLARANT' && data.branchId === undefined) {
    // Agar Deklarant roli tanlangan va branchId berilmagan bo'lsa, default branch olish
    const firstBranch = await prisma.branch.findFirst();
    if (firstBranch) {
      data.branchId = firstBranch.id;
    } else {
      return res.status(400).json({ error: 'Deklarant roli uchun filial tanlash majburiy. Iltimos, filial yarating.' });
    }
  }

  // Agar branchId null bo'lsa, uni to'g'ridan-to'g'ri yuboramiz
  // Agar branchId undefined bo'lsa, uni data'dan olib tashlaymiz (mavjud qiymatni saqlash uchun)
  if (data.branchId === undefined) {
    delete data.branchId;
  }

  const targetId = parseInt(req.params.id);
  // Shu tufayli tizimda doim kamida bitta faol admin qoladi: amalni bajarayotgan adminning o'zi
  if (targetId === req.user!.id && (data.active === false || (data.role !== undefined && data.role !== req.user!.role))) {
    return res.status(400).json({ error: data.active === false ? "O'zingizni arxivlab bo'lmaydi" : "O'z rolingizni o'zgartirib bo'lmaydi" });
  }

  // Kirish huquqiga ta'sir qiluvchi o'zgarish (parol, rol, filial, bloklash) bo'lsa xodimning
  // eski tokenlari bekor qilinadi. Forma har safar o'zgarmagan rol/filialni ham yuboradi,
  // shuning uchun faqat HAQIQATAN o'zgargani hisobga olinadi.
  const current = await prisma.user.findUnique({
    where: { id: targetId },
    select: { role: true, branchId: true, active: true, phone: true, email: true, googleEmail: true },
  });
  if (!current) return res.status(404).json({ error: 'User not found' });
  // Kirish huquqini beradigan har qanday o'zgarish (parol, rol, filial, qayta faollashtirish, kirish
  // telefoni/emaili) admin o'z parolini qayta kiritishini talab qiladi: aks holda
  // o'g'irlangan token bilan yangi parol qo'yib, zaxira olishdagi parol tekshiruvini chetlab o'tish mumkin
  const changesScope =
    (data.role !== undefined && data.role !== current.role) ||
    (data.branchId !== undefined && data.branchId !== current.branchId);
  const reactivates = data.active === true && !current.active;
  // Forma o'zgarmagan telefon/emailni ham yuboradi — faqat haqiqiy o'zgarish hisobga olinadi
  const changesGoogle = data.googleEmail !== undefined && data.googleEmail !== current.googleEmail;
  const changesLogin =
    (data.phone !== undefined && data.phone !== current.phone) ||
    (data.email !== undefined && data.email !== current.email) ||
    changesGoogle;
  const grantsAccess = !!data.passwordHash || changesScope || reactivates || changesLogin;
  if (grantsAccess && !(await confirmPassword(req, res, req.body?.currentPassword))) return;
  const accessChanged =
    !!data.passwordHash ||
    changesScope ||
    // Avvalgi Google akkaunti bilan ochilgan sessiyalar yopiladi
    (changesGoogle && !!current.googleEmail) ||
    (data.active === false && current.active);
  if (accessChanged) data.tokenVersion = { increment: 1 };

  const user = await prisma.user.update({
    where: { id: targetId },
    data,
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      branchId: true,
      position: true,
      salary: true,
      active: true,
    },
  });
  if (accessChanged) invalidateStaffSession(targetId);
  res.json(user);
});

router.delete('/:id', requireAuth('ADMIN'), async (req: AuthRequest, res) => {
  try {
    const userId = parseInt(req.params.id);
    if (userId === req.user!.id) return res.status(400).json({ error: "O'zingizni o'chirib bo'lmaydi" });
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }
    const [
      taskCount,
      taskStageCount,
      taskErrorCount,
      taskVersionCount,
      kpiLogCount,
      transactionCount,
      taskDocumentCount,
      archiveDocumentCount,
      workerPaymentCount,
      previousYearDebtCount,
    ] = await Promise.all([
      prisma.task.count({
        where: { OR: [{ createdById: userId }, { updatedById: userId }] },
      }),
      prisma.taskStage.count({ where: { assignedToId: userId } }),
      prisma.taskError.count({
        where: { OR: [{ workerId: userId }, { createdById: userId }] },
      }),
      prisma.taskVersion.count({ where: { changedBy: userId } }),
      prisma.kpiLog.count({ where: { userId } }),
      prisma.transaction.count({ where: { workerId: userId } }),
      prisma.taskDocument.count({ where: { uploadedById: userId } }),
      prisma.archiveDocument.count({ where: { uploadedById: userId } }),
      prisma.workerPayment.count({ where: { workerId: userId } }),
      prisma.previousYearWorkerDebt.count({ where: { workerId: userId } }),
    ]);

    const hasParticipation =
      taskCount > 0 ||
      taskStageCount > 0 ||
      taskErrorCount > 0 ||
      taskVersionCount > 0 ||
      kpiLogCount > 0 ||
      transactionCount > 0 ||
      taskDocumentCount > 0 ||
      archiveDocumentCount > 0 ||
      workerPaymentCount > 0 ||
      previousYearDebtCount > 0;

    // Indamay arxivlab qo'yilmaydi: admin xodim o'chdi deb o'ylardi
    if (hasParticipation) return res.status(409).json({ error: HAS_HISTORY });

    try {
      await prisma.user.delete({ where: { id: userId } });
      invalidateStaffSession(userId);
      res.status(204).send();
    } catch (dbError: any) {
      // Yuqorida sanalmagan bog'lanish (lid, eslatma, bonus...)
      if (dbError.code === 'P2003') return res.status(409).json({ error: HAS_HISTORY });
      throw dbError;
    }
  } catch (error: any) {
    console.error('Error deleting user:', error);
    res.status(500).json({ error: error.message || 'Xatolik yuz berdi' });
  }
});

export default router;

