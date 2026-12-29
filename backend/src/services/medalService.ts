import { MedalType, Prisma } from '@prisma/client';
import { prisma } from '../prisma';
import { lastFinishedPeriod, type MedalPeriod, type MedalRound } from '../utils/medal-period';
import { calculateWorkerRanking } from './dashboard-stats.service';
import { socketEmitter } from './socketEmitter';

/**
 * Oylik sifat mukofoti ("Ace"). Bazada bo'sh turgan GROWTH_CHAMPION turida saqlanadi: oldin GOLDEN_KD bilan
 * yozilardi va oylik K/D medali bilan aralashib ketardi.
 */
const QUALITY_MEDAL = MedalType.GROWTH_CHAMPION;
const QUALITY_MIN_TASKS = 100;
const QUALITY_CASH_UZS = 1000000;

export interface MedalNomination {
  userId: number;
  medalType: MedalType;
  period: string;
  reason: string;
  cashBonus: number;
  xpBonus: number;
  /** Sifat mukofoti KpiLog'ga ham yoziladi (amount = 0), unga vazifa kerak */
  kpiTaskId?: number;
}

const ROUND_TITLES: Record<MedalRound, string> = {
  WEEKLY: 'Hafta qahramonlari aniqlandi! Barcha yutuqdorlarni tabriklaymiz!',
  MONTHLY: 'Oylik qahramonlar aniqlandi! O\'tgan oyning eng zo\'rlari:',
  QUARTERLY: 'Choraklik qahramonlar aniqlandi! Ular haqiqiy afsonalar:',
  YEARLY: 'Yil yulduzlari aniqlandi! Butun kompaniya qahramoni:',
};

/** Shu nominatsiya o'rnida allaqachon berilgan medal. Bir davrga bitta g'olib, sifat mukofoti esa har kimga alohida */
const alreadyGiven = ({ userId, medalType, period }: MedalNomination): Prisma.UserMedalWhereInput =>
  medalType === QUALITY_MEDAL
    ? { userId, period, OR: [{ medalType }, { medalType: MedalType.GOLDEN_KD, cashBonus: QUALITY_CASH_UZS }] }
    : { medalType, period };

const MAX_ATTEMPTS = 3;

/** Bir vaqtda ikki hisob ishlasa ham medal ikkita bo'lmasin; to'qnashuvda qayta uriniladi */
async function serializable<T>(run: (tx: Prisma.TransactionClient) => Promise<T>, attempt = 1): Promise<T> {
  try {
    return await prisma.$transaction(run, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  } catch (error) {
    if ((error as { code?: string }).code !== 'P2034' || attempt >= MAX_ATTEMPTS) throw error;
    return serializable(run, attempt + 1);
  }
}

export const MEDAL_NAMES: Record<string, string> = {
  FAST_WORKER: 'Entry Fragger',
  SHIELD: 'Flawless Defuser',
  EAGLE_EYE: 'Overwatch',
  GOLDEN_KD: 'Top Fragger',
  GROWTH_CHAMPION: 'Ace',
  NIGHT_OWL: 'Midnight Operative',
  COMPANY_PILLAR: 'The Global Elite',
  PROBLEM_SOLVER: 'Clutch Master',
  YEAR_STAR: 'HLTV #1 Player'
};

export const MEDAL_DESCRIPTIONS: Record<string, string> = {
  FAST_WORKER: 'Hafta davomida eng ko\'p jarayonlarni yopgan',
  SHIELD: 'Hafta davomida xatosiz eng ko\'p jarayon bajargan',
  EAGLE_EYE: 'Boshqalarning eng ko\'p xatosini topgan',
  GOLDEN_KD: 'Oydagi eng yaxshi K/D ko\'rsatkichi',
  GROWTH_CHAMPION: 'Bir oyda kamida 100 ta vazifada ishlab, birorta ham xato qilmagan',
  NIGHT_OWL: 'Kechasi soat 22:00 dan 06:00 gacha eng ko\'p ishlagan',
  COMPANY_PILLAR: 'Choraklik eng yaxshi K/D',
  PROBLEM_SOLVER: 'Choraklik eng ko\'p xato topgan',
  YEAR_STAR: 'Yillik reytingda eng peshqadam xodim'
};

export class MedalService {

  // Direktor (ADMIN) ishchi emas — hech qanday musobaqa/medalda qatnashmaydi
  private static async getAdminIds(): Promise<number[]> {
    const admins = await prisma.user.findMany({ where: { role: 'ADMIN' }, select: { id: true } });
    return admins.map(a => a.id);
  }

  static nominate(round: MedalRound, { start, end, key }: MedalPeriod): Promise<MedalNomination[]> {
    if (round === 'WEEKLY') return this.calculateWeeklyWinners(start, end, key);
    if (round === 'MONTHLY') return this.calculateMonthlyWinners(start, end, key);
    if (round === 'QUARTERLY') return this.calculateQuarterlyWinners(start, end, key);
    return this.calculateYearlyWinners(start, end, key);
  }

  /** Oxirgi tugagan davr g'oliblarini aniqlab, medal beradi va e'lon qiladi. Cron ham, admin ham shuni chaqiradi */
  static async runRound(round: MedalRound, now = new Date()) {
    const nominations = await this.nominate(round, lastFinishedPeriod(round, now));
    return this.awardMedals(nominations, ROUND_TITLES[round]);
  }

  /** Oylik sifat mukofoti: kamida 100 ta vazifada ishlagan va xatosi yo'q har bir xodim */
  private static async qualityNominations(startDate: Date, endDate: Date, period: string, workersWithErrors: Set<number | null>): Promise<MedalNomination[]> {
    const workers = await prisma.user.findMany({
      where: { role: { in: ['DEKLARANT', 'MANAGER', 'CERTIFICATE_WORKER'] }, active: true },
      select: { id: true },
    });
    const stages = await prisma.taskStage.findMany({
      where: { status: 'TAYYOR', assignedToId: { in: workers.map((w) => w.id) }, completedAt: { gte: startDate, lte: endDate } },
      select: { assignedToId: true, taskId: true },
    });
    return workers.flatMap(({ id }) => {
      const taskIds = [...new Set(stages.filter((s) => s.assignedToId === id).map((s) => s.taskId))];
      if (taskIds.length < QUALITY_MIN_TASKS || workersWithErrors.has(id)) return [];
      return [{
        userId: id,
        medalType: QUALITY_MEDAL,
        period,
        reason: `${taskIds.length} ta vazifada birorta ham xato qilmadi`,
        cashBonus: QUALITY_CASH_UZS,
        xpBonus: 100,
        kpiTaskId: taskIds[0],
      }];
    });
  }

  // Haftalik medallar: FAST_WORKER, SHIELD, EAGLE_EYE
  static async calculateWeeklyWinners(startDate: Date, endDate: Date, periodStr: string): Promise<MedalNomination[]> {
    const nominations: MedalNomination[] = [];
    const adminIds = await this.getAdminIds();
    
    // 1. FAST_WORKER (Entry Fragger)
    const stages = await prisma.taskStage.groupBy({
      by: ['assignedToId'],
      where: { completedAt: { gte: startDate, lte: endDate }, assignedToId: { not: null, notIn: adminIds } },
      _count: { id: true },
      orderBy: { _count: { id: 'desc' } },
    });
    
    const topWorker = stages[0];
    if (topWorker && topWorker.assignedToId) {
      nominations.push({
        userId: topWorker.assignedToId,
        medalType: 'FAST_WORKER',
        period: periodStr,
        reason: `Hafta davomida eng ko'p jarayon bajardi (${topWorker._count.id} ta)`,
        cashBonus: 100000,
        xpBonus: 20,
      });
    }

    // 2. SHIELD (Flawless Defuser)
    const errors = await prisma.taskError.groupBy({
      by: ['workerId'],
      where: { date: { gte: startDate, lte: endDate } },
      _count: { id: true }
    });
    const workersWithErrors = new Set(errors.map(e => e.workerId));
    const flawlessWinner = stages.find(s => s.assignedToId && !workersWithErrors.has(s.assignedToId));
    if (flawlessWinner?.assignedToId) {
      nominations.push({
        userId: flawlessWinner.assignedToId,
        medalType: 'SHIELD',
        period: periodStr,
        reason: `0 ta xato va ${flawlessWinner._count.id} ta jarayon bajarildi`,
        cashBonus: 50000,
        xpBonus: 10,
      });
    }

    // 3. EAGLE_EYE (Overwatch)
    const foundErrors = await prisma.taskError.findMany({
      where: { date: { gte: startDate, lte: endDate } },
    });
    const foundCount: Record<number, number> = {};
    foundErrors.forEach(e => {
      if (e.workerId !== null && e.createdById !== e.workerId && !adminIds.includes(e.createdById)) {
        foundCount[e.createdById] = (foundCount[e.createdById] || 0) + 1;
      }
    });
    const topFinderId = Object.keys(foundCount).sort((a, b) => foundCount[Number(b)] - foundCount[Number(a)])[0];
    if (topFinderId) {
      nominations.push({
        userId: Number(topFinderId),
        medalType: 'EAGLE_EYE',
        period: periodStr,
        reason: `Eng ko'p xato topdi (${foundCount[Number(topFinderId)]} ta)`,
        cashBonus: 100000,
        xpBonus: 20,
      });
    }

    return nominations;
  }

  // Oylik medallar: sifat mukofoti, GOLDEN_KD, NIGHT_OWL
  static async calculateMonthlyWinners(startDate: Date, endDate: Date, periodStr: string): Promise<MedalNomination[]> {
    const nominations: MedalNomination[] = [];
    const adminIds = await this.getAdminIds();
    
    // 1. GOLDEN_KD (Top Fragger)
    const stages = await prisma.taskStage.groupBy({
      by: ['assignedToId'],
      where: { completedAt: { gte: startDate, lte: endDate }, assignedToId: { not: null, notIn: adminIds } },
      _count: { id: true },
    });
    const errors = await prisma.taskError.groupBy({
      by: ['workerId'],
      where: { date: { gte: startDate, lte: endDate } },
      _count: { id: true },
    });
    
    let bestKdWinner: { assignedToId: number } | null = null;
    let bestKd = -1;
    for (const s of stages) {
      if (!s.assignedToId) continue;
      const errs = errors.find(e => e.workerId === s.assignedToId)?._count.id || 0;
      const kd = errs === 0 ? s._count.id : s._count.id / errs;
      if (kd > bestKd) { bestKd = kd; bestKdWinner = { assignedToId: s.assignedToId }; }
    }
    
    // Sifat mukofotini (1 mln) olgan odamga shu oy uchun yana K/D mukofoti qo'shilmaydi
    const quality = await this.qualityNominations(startDate, endDate, periodStr, new Set(errors.map(e => e.workerId)));
    nominations.push(...quality);
    const qualityHolders = await prisma.userMedal.findMany({ where: { medalType: QUALITY_MEDAL, period: periodStr }, select: { userId: true } });
    const paidForQuality = new Set([...quality, ...qualityHolders].map(m => m.userId));

    if (bestKdWinner && !paidForQuality.has(bestKdWinner.assignedToId)) {
      nominations.push({
        userId: bestKdWinner.assignedToId,
        medalType: 'GOLDEN_KD',
        period: periodStr,
        reason: `Eng yuqori K/D nisbati (${bestKd.toFixed(2)})`,
        cashBonus: 500000,
        xpBonus: 100,
      });
    }

    // 2. NIGHT_OWL (Midnight Operative) - 22:00 dan 06:00 gacha ishlaganlar
    const allStages = await prisma.taskStage.findMany({
      where: { completedAt: { gte: startDate, lte: endDate }, assignedToId: { not: null, notIn: adminIds } },
      select: { assignedToId: true, completedAt: true }
    });

    const nightOwlCounts: Record<number, number> = {};
    allStages.forEach(s => {
      if (s.completedAt && s.assignedToId) {
        // Javascript Date.getHours() returns local time. We need to be careful with timezone if the server is in UTC.
        // Assuming the DB stores UTC and we want to check 22:00 to 06:00 in +05:00 Timezone.
        // So let's get the UTC hour and adjust it to Tashkent Time (UTC+5).
        const utcHour = s.completedAt.getUTCHours();
        const localHour = (utcHour + 5) % 24;
        
        if (localHour >= 22 || localHour < 6) {
          nightOwlCounts[s.assignedToId] = (nightOwlCounts[s.assignedToId] || 0) + 1;
        }
      }
    });

    const topOwlId = Object.keys(nightOwlCounts).sort((a, b) => nightOwlCounts[Number(b)] - nightOwlCounts[Number(a)])[0];
    if (topOwlId) {
      nominations.push({
        userId: Number(topOwlId),
        medalType: 'NIGHT_OWL',
        period: periodStr,
        reason: `Kechasi 22:00-06:00 oralig'ida eng ko'p jarayon bajardi (${nightOwlCounts[Number(topOwlId)]} ta)`,
        cashBonus: 200000,
        xpBonus: 40,
      });
    }

    return nominations;
  }

  // Choraklik medallar: COMPANY_PILLAR, PROBLEM_SOLVER
  static async calculateQuarterlyWinners(startDate: Date, endDate: Date, periodStr: string): Promise<MedalNomination[]> {
    const nominations: MedalNomination[] = [];
    const adminIds = await this.getAdminIds();
    
    // 1. COMPANY_PILLAR (The Global Elite)
    const stages = await prisma.taskStage.groupBy({
      by: ['assignedToId'],
      where: { completedAt: { gte: startDate, lte: endDate }, assignedToId: { not: null, notIn: adminIds } },
      _count: { id: true },
    });
    const errors = await prisma.taskError.groupBy({
      by: ['workerId'],
      where: { date: { gte: startDate, lte: endDate } },
      _count: { id: true },
    });
    
    let bestKdWinner: { assignedToId: number } | null = null;
    let bestKd = -1;
    for (const s of stages) {
      if (!s.assignedToId) continue;
      const errs = errors.find(e => e.workerId === s.assignedToId)?._count.id || 0;
      const kd = errs === 0 ? s._count.id : s._count.id / errs;
      if (kd > bestKd) { bestKd = kd; bestKdWinner = { assignedToId: s.assignedToId }; }
    }
    
    if (bestKdWinner) {
      nominations.push({
        userId: bestKdWinner.assignedToId,
        medalType: 'COMPANY_PILLAR',
        period: periodStr,
        reason: `Chorak davomida eng baland K/D (${bestKd.toFixed(2)})`,
        cashBonus: 1500000,
        xpBonus: 300,
      });
    }

    // 2. PROBLEM_SOLVER (Clutch Master)
    const foundErrors = await prisma.taskError.findMany({
      where: { date: { gte: startDate, lte: endDate } },
    });
    const foundCount: Record<number, number> = {};
    foundErrors.forEach(e => {
      if (e.workerId !== null && e.createdById !== e.workerId && !adminIds.includes(e.createdById)) {
        foundCount[e.createdById] = (foundCount[e.createdById] || 0) + 1;
      }
    });
    const topFinderId = Object.keys(foundCount).sort((a, b) => foundCount[Number(b)] - foundCount[Number(a)])[0];
    if (topFinderId) {
      nominations.push({
        userId: Number(topFinderId),
        medalType: 'PROBLEM_SOLVER',
        period: periodStr,
        reason: `Chorakda eng ko'p xato topdi (${foundCount[Number(topFinderId)]} ta)`,
        cashBonus: 1000000,
        xpBonus: 200,
      });
    }

    return nominations;
  }

  // Yillik medallar: YEAR_STAR
  static async calculateYearlyWinners(startDate: Date, endDate: Date, periodStr: string): Promise<MedalNomination[]> {
    // Dashboard'dagi "Mavsum" reytingi bilan bir xil hisob: bosqich, xato, eslatma va medal XP
    const [top] = await calculateWorkerRanking(startDate, endDate, {}, true);
    if (!top || top.completedStages <= 0) return [];
    return [{
      userId: top.userId,
      medalType: 'YEAR_STAR',
      period: periodStr,
      reason: `Yil davomida eng ko'p XP yig'di (${top.completedStages} XP)`,
      cashBonus: 10000000,
      xpBonus: 1000,
    }];
  }

  static async awardMedals(nominations: MedalNomination[], title?: string) {
    const awardedMedals: (MedalNomination & { user: { id: number; name: string } | null })[] = [];
    const adminIds = await this.getAdminIds();

    for (const nom of nominations) {
      if (!nom.userId || adminIds.includes(nom.userId)) continue;

      const metadata = { isMedalAnimation: true, medalType: nom.medalType, cashBonus: nom.cashBonus, xpBonus: nom.xpBonus };
      const notif = await serializable(async (tx) => {
        if (await tx.userMedal.findFirst({ where: alreadyGiven(nom) })) return null;

        await tx.userMedal.create({
          data: { userId: nom.userId, medalType: nom.medalType, period: nom.period, cashBonus: nom.cashBonus, xpBonus: nom.xpBonus },
        });
        await tx.user.update({ where: { id: nom.userId }, data: { xp: { increment: nom.xpBonus } } });
        if (nom.kpiTaskId) {
          await tx.kpiLog.create({
            data: {
              userId: nom.userId,
              taskId: nom.kpiTaskId,
              stageName: 'Sifat Indeksi (Quality Score)',
              amount: 0,
              currency: 'UZS',
              amount_uzs: nom.cashBonus,
              amount_original: nom.cashBonus,
              currency_universal: 'UZS',
              exchange_rate: 1,
            },
          });
        }
        return tx.notification.create({
          data: {
            userId: nom.userId,
            type: 'SYSTEM',
            title: 'Yangi Medal!',
            message: `Tabriklaymiz! Siz ${MEDAL_NAMES[nom.medalType] || nom.medalType} medalini qo'lga kiritdingiz!`,
            metadata,
          },
        });
      });

      if (notif) {
        socketEmitter.toUser(nom.userId, 'MEDAL_AWARDED', {
          ...metadata,
          notificationId: notif.id
        });
        
        awardedMedals.push({ ...nom, user: await prisma.user.findUnique({ where: { id: nom.userId }, select: { id: true, name: true } }) });
      }
    }
    
    // Send Broadcast to everyone if anyone won and title provided
    if (awardedMedals.length > 0 && title) {
      const allUsers = await prisma.user.findMany({ where: { active: true }, select: { id: true } });
      
      let broadcastMessage = `${title}\n\n`;
      awardedMedals.forEach(m => {
        broadcastMessage += `🏆 ${m.user?.name} - **${MEDAL_NAMES[m.medalType] || m.medalType}**\n(${m.reason})\n\n`;
      });

      for (const u of allUsers) {
        await prisma.notification.create({
          data: {
            userId: u.id,
            type: 'SYSTEM',
            title: 'Taqdirlash!',
            message: broadcastMessage,
          }
        });
        socketEmitter.toUser(u.id, 'NEW_NOTIFICATION', { title: 'Taqdirlash!', message: broadcastMessage });
      }
    }
    
    return awardedMedals;
  }
}
