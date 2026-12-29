import { Router } from 'express';
import { prisma } from '../prisma';
import { setAuditDetail } from '../middleware/audit';
import { requireAuth, AuthRequest } from '../middleware/auth';
import { z } from 'zod';
import { ProcessType, TaskProcessLogAction } from '@prisma/client';
import { markProcessNotificationsRead } from '../services/notificationService';
import { PROCESS_TYPE_TO_STAGE_NAMES } from '../services/process-stage-map';
import { applyStageStatusChange, afterStageStatusCommitted, StageBefore, StageChangeResult } from '../services/stage.service';
import { alreadyDone, StageUpdateError } from '../services/stage-update.service';

const router = Router();


const downloadSchema = z.object({
  taskId: z.number().int().positive(),
  processType: z.enum(['TIR', 'CERT', 'DECLARATION']),
});

const confirmRejectSchema = z.object({
  taskProcessId: z.number().int().positive(),
  declarationPaymentAmount: z.number().nonnegative().optional(),
  bxmMultiplier: z.number().positive().optional(),
  afterHoursDeclaration: z.boolean().optional(),
});

/** Uchala eslatma ham shablon yuklab olingan paytdan sanaladi, daqiqada: ketma-ket kelishi uchun o'sib boradi */
const reminder = z.number({ message: 'Daqiqani yozing' }).int("Daqiqa butun son bo'lishi kerak").min(1, "Eslatma kamida 1 daqiqadan keyin bo'ladi").max(100_000, 'Daqiqa juda katta');
const PROCESS_NAMES = { TIR: 'TIR-SMR', CERT: 'Zayavka', DECLARATION: 'Deklaratsiya' };
const processSettingsSchema = z.object({
  settings: z.array(
    z.object({
      processType: z.enum(['TIR', 'CERT', 'DECLARATION']),
      reminder1: reminder,
      reminder2: reminder,
      reminder3: reminder,
    }).refine((s) => s.reminder1 < s.reminder2 && s.reminder2 < s.reminder3, "Har bir eslatma oldingisidan keyinroq bo'lishi kerak")
  ).min(1),
});

// POST /process/download - Record download, start timer
router.post('/download', requireAuth(), async (req: AuthRequest, res) => {
  try {
    const parsed = downloadSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.flatten() });
    }
    const { taskId, processType } = parsed.data;
    const userId = req.user!.id;

    const task = await prisma.task.findUnique({
      where: { id: taskId },
      select: { id: true, branchId: true },
    });
    if (!task) {
      return res.status(404).json({ error: 'Task topilmadi' });
    }

    // Basic access: user must belong to same branch (or admin)
    if (req.user!.role !== 'ADMIN' && req.user!.branchId !== task.branchId) {
      return res.status(403).json({ error: 'Vazifa uchun kirish huquqi yo\'q' });
    }

    const processTypeEnum = processType as ProcessType;

    // Get settings for nextReminderTime
    const settings = await prisma.processSettings.findUnique({
      where: { processType: processTypeEnum },
    });
    const reminder1 = settings?.reminder1 ?? 10;

    // Shuningdek, jarayon allaqachon yakunlangan bo'lsa (status completed/done bo'lsa), keyinchalik shablon qayta yuklab olinsa ham reminder yuborilmasin.
    const isCompletedProcess = await prisma.tasksProcess.findFirst({
      where: {
        taskId,
        processType: processTypeEnum,
        status: 'DONE',
      },
    });

    const stageNames = PROCESS_TYPE_TO_STAGE_NAMES[processTypeEnum];
    const isCompletedStage = stageNames?.length
      ? await prisma.taskStage.findFirst({
          where: {
            taskId,
            name: { in: stageNames },
            status: 'TAYYOR',
          },
        })
      : null;

    const isCompleted = !!(isCompletedProcess || isCompletedStage);

    const downloadedAt = new Date();
    // Agar jarayon allaqachon yakunlangan bo'lsa, keyingi eslatma vaqti null bo'ladi (reminder yuborilmaydi)
    const nextReminderTime = isCompleted
      ? null
      : new Date(downloadedAt.getTime() + reminder1 * 60 * 1000);

    // Edge case: if same taskId+processType+userId has IN_PROGRESS, skip duplicate
    const existing = await prisma.tasksProcess.findFirst({
      where: {
        taskId,
        processType: processTypeEnum,
        userId,
        status: { in: ['NEW', 'IN_PROGRESS'] },
      },
    });
    if (existing) {
      return res.status(200).json({ taskProcessId: existing.id });
    }

    const tp = await prisma.tasksProcess.create({
      data: {
        taskId,
        userId,
        processType: processTypeEnum,
        status: 'IN_PROGRESS',
        downloadedAt,
        nextReminderTime,
        remindersSent: 0,
      },
    });

    await prisma.taskProcessLog.create({
      data: {
        taskProcessId: tp.id,
        userId,
        action: TaskProcessLogAction.DOWNLOAD,
      },
    });

    // Tegishli stage ni boshlangan (startedAt) belgilash
    if (stageNames?.length) {
      const stage = await prisma.taskStage.findFirst({
        where: {
          taskId,
          name: { in: stageNames },
          startedAt: null,
        },
        orderBy: { stageOrder: 'asc' },
      });
      if (stage) {
        await prisma.taskStage.update({
          where: { id: stage.id },
          data: { startedAt: downloadedAt },
        });
      }
    }

    res.status(200).json({ taskProcessId: tp.id });
  } catch (error: any) {
    console.error('Process download error:', error);
    res.status(500).json({ error: error.message || 'Xatolik yuz berdi' });
  }
});

// POST /process/confirm - User confirms task done
router.post('/confirm', requireAuth(), async (req: AuthRequest, res) => {
  try {
    const parsed = confirmRejectSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.flatten() });
    }
    const { taskProcessId, declarationPaymentAmount, bxmMultiplier, afterHoursDeclaration } = parsed.data;
    const userId = req.user!.id;

    const tp = await prisma.tasksProcess.findUnique({
      where: { id: taskProcessId },
    });
    if (!tp) {
      return res.status(404).json({ error: 'Task process topilmadi' });
    }
    if (tp.userId !== userId) {
      return res.status(403).json({ error: 'Faqat tayinlangan ishchi tasdiqlashi mumkin' });
    }

    const now = new Date();
    // Bosqich TAYYOR qilingan bo'lsa — commit'dan keyingi ishlar uchun qaytariladi
    const completedStage = await prisma.$transaction(async (tx): Promise<{ before: StageBefore; result: StageChangeResult } | null> => {
      await tx.tasksProcess.update({
        where: { id: taskProcessId },
        data: {
          status: 'DONE',
          doneAt: now,
          doneById: userId,
        },
      });
      await tx.taskProcessLog.create({
        data: {
          taskProcessId,
          userId,
          action: TaskProcessLogAction.CONFIRM,
        },
      });
      // Eski InAppNotification: o'qilgan deb belgilash
      await tx.inAppNotification.updateMany({
        where: { taskProcessId },
        data: { read: true },
      });

      // Yangi Notification: o'qilgan deb belgilash
      await markProcessNotificationsRead(taskProcessId, tx);

      // Tegishli task stage ni avtomatik TAYYOR belgilash
      const stageNames = PROCESS_TYPE_TO_STAGE_NAMES[tp.processType];
      if (stageNames?.length) {
        const stage = await tx.taskStage.findFirst({
          where: {
            taskId: tp.taskId,
            name: { in: stageNames },
            status: { not: 'TAYYOR' },
          },
          orderBy: { stageOrder: 'asc' },
        });
        if (stage) {
          // Summa faqat bosqich hozir tayyor bo'layotganda yoziladi: tayyor Deklaratsiyaniki o'zgarmaydi
          if (tp.processType === 'DECLARATION' && declarationPaymentAmount !== undefined) {
            await tx.task.update({
              where: { id: tp.taskId },
              data: {
                customsPaymentMultiplier: bxmMultiplier,
                afterHoursDeclaration: afterHoursDeclaration ?? false,
                snapshotCustomsPayment: declarationPaymentAmount,
                snapshotCustomsPayment_amount_original: declarationPaymentAmount,
                snapshotCustomsPayment_currency: 'UZS',
                snapshotCustomsPayment_exchange_rate: 1,
                snapshotCustomsPayment_amount_uzs: declarationPaymentAmount,
                snapshotCustomsPayment_exchange_source: 'MANUAL',
              }
            });
          }
          const result = await applyStageStatusChange(tx, {
            stage,
            newStatus: 'TAYYOR',
            actorId: userId,
            now,
          });
          // Shu lahzada boshqa odam tayyor qilgan: xato tranzaksiyani, ya'ni yozilgan summani ham bekor qiladi
          if (!result) throw alreadyDone();
          return { before: stage, result };
        }
      }
      return null;
    });

    if (completedStage) {
      const { before, result } = completedStage;
      await afterStageStatusCommitted({
        stage: before,
        newStatus: 'TAYYOR',
        result,
        actor: { id: userId, name: req.user!.name },
      });
    }

    res.status(200).json({ success: true });
  } catch (error: any) {
    if (error instanceof StageUpdateError) return res.status(error.status).json({ error: error.message });
    console.error('Process confirm error:', error);
    res.status(500).json({ error: error.message || 'Xatolik yuz berdi' });
  }
});

// POST /process/reject - User says not done, schedule next reminder
router.post('/reject', requireAuth(), async (req: AuthRequest, res) => {
  try {
    const parsed = confirmRejectSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.flatten() });
    }
    const { taskProcessId } = parsed.data;
    const userId = req.user!.id;

    const tp = await prisma.tasksProcess.findUnique({
      where: { id: taskProcessId },
    });
    if (!tp) {
      return res.status(404).json({ error: 'Task process topilmadi' });
    }
    if (tp.userId !== userId) {
      return res.status(403).json({ error: 'Faqat tayinlangan ishchi rad etishi mumkin' });
    }

    const settings = await prisma.processSettings.findUnique({
      where: { processType: tp.processType },
    });
    const reminder2 = settings?.reminder2 ?? 20;
    const reminder3 = settings?.reminder3 ?? 40;

    const newRemindersSent = tp.remindersSent + 1;
    let nextReminderTime: Date | null = null;
    if (newRemindersSent === 1) {
      nextReminderTime = new Date(tp.downloadedAt.getTime() + reminder2 * 60 * 1000);
    } else if (newRemindersSent === 2) {
      nextReminderTime = new Date(tp.downloadedAt.getTime() + reminder3 * 60 * 1000);
    }

    if (newRemindersSent >= 3) {
      await prisma.$transaction([
        prisma.tasksProcess.update({
          where: { id: taskProcessId },
          data: { status: 'ESCALATED' },
        }),
        prisma.taskProcessLog.create({
          data: {
            taskProcessId,
            userId,
            action: TaskProcessLogAction.REJECT,
          },
        }),
        prisma.taskProcessLog.create({
          data: {
            taskProcessId,
            userId,
            action: TaskProcessLogAction.ESCALATED,
          },
        }),
        ]);
    } else {
      await prisma.$transaction([
        prisma.tasksProcess.update({
          where: { id: taskProcessId },
          data: {
            remindersSent: newRemindersSent,
            nextReminderTime,
          },
        }),
        prisma.taskProcessLog.create({
          data: {
            taskProcessId,
            userId,
            action: TaskProcessLogAction.REJECT,
          },
        }),
      ]);
    }

    // Yangi Notification: o'qilgan deb belgilash (interaktiv bildirishnomani yopish)
    await markProcessNotificationsRead(taskProcessId);

    res.status(200).json({ success: true });
  } catch (error: any) {
    console.error('Process reject error:', error);
    res.status(500).json({ error: error.message || 'Xatolik yuz berdi' });
  }
});

// POST /process/run-reminder - Qo'lda eslatma job'ini ishga tushirish (Admin only, serverda tekshirish uchun)
router.post('/run-reminder', requireAuth('ADMIN'), async (_req: AuthRequest, res) => {
  try {
    const { runProcessReminderJob } = await import('../services/process-reminder');
    const result = await runProcessReminderJob();
    res.json({ ok: true, processed: result.processed });
  } catch (error: any) {
    console.error('Process run-reminder error:', error);
    res.status(500).json({ error: error.message || 'Eslatma job ishga tushirishda xatolik' });
  }
});

// GET /process/settings - Get process settings (Admin only)
router.get('/settings', requireAuth('ADMIN'), async (_req: AuthRequest, res) => {
  try {
    const settings = await prisma.processSettings.findMany({
      orderBy: { processType: 'asc' },
    });
    res.json(settings);
  } catch (error: any) {
    console.error('Process settings get error:', error);
    res.status(500).json({ error: error.message || 'Xatolik yuz berdi' });
  }
});

// PUT /process/settings - Update process settings (Admin only)
router.put('/settings', requireAuth('ADMIN'), async (req: AuthRequest, res) => {
  try {
    const parsed = processSettingsSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0].message });
    }

    const before = await prisma.processSettings.findMany();
    await prisma.$transaction(parsed.data.settings.map(({ processType, ...reminders }) => prisma.processSettings.upsert({
      where: { processType },
      update: reminders,
      create: { processType, ...reminders },
    })));
    setAuditDetail(res, {
      changes: parsed.data.settings.map(({ processType, ...next }) => {
        const old = before.find((item) => item.processType === processType);
        return {
          fieldLabel: `${PROCESS_NAMES[processType]} eslatmalari, daqiqa`,
          oldValue: old ? `${old.reminder1}, ${old.reminder2}, ${old.reminder3}` : '—',
          newValue: `${next.reminder1}, ${next.reminder2}, ${next.reminder3}`,
        };
      }),
    });

    const settings = await prisma.processSettings.findMany({
      orderBy: { processType: 'asc' },
    });
    res.json(settings);
  } catch (error: any) {
    console.error('Process settings put error:', error);
    res.status(500).json({ error: error.message || 'Xatolik yuz berdi' });
  }
});

export default router;
