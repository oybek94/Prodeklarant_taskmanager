import cron from 'node-cron';
import { checkDiskSpace } from './services/disk-space';
import { prisma } from './prisma';
import { BackupService } from './services/backup.service';
import { MedalService } from './services/medalService';
import { notify } from './services/notificationService';
import { reviewStaff } from './services/year-review';
import type { MedalRound } from './utils/medal-period';
import { reviewYear } from './utils/review-year';

const scheduleMedals = (rule: string, round: MedalRound, label: string) => {
  cron.schedule(rule, async () => {
    console.log(`[CRON] ${label} medallar hisoblanmoqda...`);
    try {
      const awarded = await MedalService.runRound(round);
      console.log(`[CRON] ${label} medallar taqsimlandi: ${awarded.length} ta.`);
    } catch (e) {
      console.error(`[CRON] ${label} medallar xatolik:`, e);
    }
  });
};

export const initCronJobs = () => {
  // Run database backup daily at 03:00 AM
  cron.schedule('0 3 * * *', async () => {
    console.log('[CRON] Kundalik ma\'lumotlar zaxirasi boshlandi.');
    // Yiqilsa zaxira guruhiga ogohlantirish yuboradi (services/backup.service.ts)
    await BackupService.runScheduledBackup();
  });
  console.log('[CRON] Kundalik DB zaxiralash (03:00) ishga tushdi.');

  // ===============================
  // AVTOMATIK MEDALLAR (CS-THEMED)
  // ===============================

  // Har biri oxirgi tugagan davr uchun beriladi. Tartibi muhim: yil yulduzi hisobiga dekabr va
  // 4-chorak medallarining XP si ham kiradi, shuning uchun u oxirida.
  scheduleMedals('5 0 * * 1', 'WEEKLY', 'Haftalik'); // dushanba 00:05
  scheduleMedals('10 0 1 * *', 'MONTHLY', 'Oylik'); // oyning 1-sanasi 00:10
  scheduleMedals('15 0 1 1,4,7,10 *', 'QUARTERLY', 'Choraklik'); // chorak boshi 00:15
  scheduleMedals('20 0 1 1 *', 'YEARLY', 'Yillik'); // 1-yanvar 00:20

  // Yil yakuni istoriyasi ochildi: vaqti utils/review-year.ts dagi bilan bir xil
  cron.schedule('0 8 1 1 *', async () => {
    try {
      const staff = await prisma.user.findMany({ where: reviewStaff, select: { id: true } });
      await notify({
        userIds: staff.map(({ id }) => id),
        type: 'SYSTEM',
        title: `${reviewYear(new Date())}-yilingiz tayyor`,
        message: "Bir yilda qilgan ishlaringizni istoriya ko'rinishida ko'ring.",
        actionUrl: '/yilim',
      });
    } catch (e) {
      console.error('[CRON] Yil yakuni bildirishnomasi yuborilmadi:', e);
    }
  }, { timezone: 'Asia/Tashkent' });

  // Disk hajmi: har soatda, 80% dan oshsa admin guruhiga xabar (sutkada bir marta)
  cron.schedule('17 * * * *', async () => {
    try {
      await checkDiskSpace();
    } catch (error) {
      console.error('[CRON] Disk hajmini tekshirishda xatolik:', error);
    }
  });

  // AuditLog retention: eski access-loglarni tozalash (kunlik 03:30, backupdan keyin).
  // Jadval faqat yoziladi — retention cheksiz o'sishning (111k+ qator) oldini oladi.
  // Saqlash muddati: AUDIT_LOG_RETENTION_DAYS env (default 90 kun).
  cron.schedule('30 3 * * *', async () => {
    const days = Number(process.env.AUDIT_LOG_RETENTION_DAYS) || 90;
    const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    console.log(`[CRON] AuditLog retention: ${days} kundan eski yozuvlar tozalanmoqda (< ${cutoff.toISOString()}).`);
    try {
      let deleted = 0;
      // Katta birinchi tozalashda uzoq lock bo'lmasligi uchun partiyalab (5000 tadan) o'chiramiz.
      for (;;) {
        const batch = await prisma.auditLog.findMany({
          where: { createdAt: { lt: cutoff } },
          select: { id: true },
          take: 5000,
        });
        if (batch.length === 0) break;
        const r = await prisma.auditLog.deleteMany({
          where: { id: { in: batch.map((b) => b.id) } },
        });
        deleted += r.count;
        if (batch.length < 5000) break;
      }
      console.log(`[CRON] AuditLog retention tugadi: ${deleted} ta yozuv o'chirildi.`);
    } catch (e) {
      console.error('[CRON] AuditLog retention xatolik:', e);
    }
  });

  // ==========================================
  // LIDLAR KEYINGI QO'NG'IROQ ES LATMALARI (TELEGRAM BOT)
  // Har 1 daqiqada tekshiradi: nextCallAt <= now va reminderSent = false
  // ==========================================
  cron.schedule('* * * * *', async () => {
    try {
      const now = new Date();
      const pendingReminders = await prisma.lead.findMany({
        where: {
          nextCallAt: { lte: now },
          reminderSent: false,
          stage: { notIn: ['CLOSED_WON', 'CLOSED_LOST'] },
        },
        select: { id: true, companyName: true, nextCallAt: true },
      });

      if (pendingReminders.length > 0) {
        console.log(`[CRON] ${pendingReminders.length} ta lid bo'yicha qo'ng'iroq vaqti bo'ldi. Telegram bot orqali eslatilmoqda...`);
        const { sendLeadCallReminder } = await import('./services/lead-reminder-bot.service');

        for (const lead of pendingReminders) {
          try {
            await sendLeadCallReminder(lead.id);
            console.log(`[CRON] Lid #${lead.id} (${lead.companyName}) eslatmasi Telegram bot orqali yuborildi.`);
          } catch (err) {
            console.error(`[CRON] Lid #${lead.id} eslatma yuborishda xatolik:`, err);
          }
        }
      }
    } catch (e) {
      console.error('[CRON] Lid eslatma cron xatolik:', e);
    }
  });
  console.log('[CRON] Lidlar keyingi qo\'ng\'iroq eslatmalari (daqiqalik) ishga tushdi.');

  // ==========================================
  // FUMIGATSIYA ESLATMALARI (TELEGRAM NOTIFY BOT)
  // Har 1 daqiqada: remindAt <= now va sentAt = null bo'lganlarni guruhga yuboradi
  // ==========================================
  cron.schedule('* * * * *', async () => {
    try {
      const { sendDueFumigationReminders } = await import('./services/fumigation-reminder.service');
      const sent = await sendDueFumigationReminders();
      if (sent > 0) {
        console.log(`[CRON] ${sent} ta fumigatsiya eslatmasi Telegram orqali yuborildi.`);
      }
    } catch (e) {
      console.error('[CRON] Fumigatsiya eslatma cron xatolik:', e);
    }
  });
  console.log('[CRON] Fumigatsiya eslatmalari (daqiqalik) ishga tushdi.');
};

