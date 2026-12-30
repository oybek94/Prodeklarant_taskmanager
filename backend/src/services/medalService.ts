import { MedalType, Prisma, type Role } from '@prisma/client';
import { prisma } from '../prisma';
import { lastFinishedPeriod, type MedalPeriod, type MedalRound } from '../utils/medal-period';
import { tashkentParts } from '../utils/tashkent-time';
import { calculateWorkerRanking } from './dashboard-stats.service';
import { socketEmitter } from './socketEmitter';

/**
 * Oylik sifat mukofoti ("Ace"). Bazada bo'sh turgan GROWTH_CHAMPION turida saqlanadi: oldin GOLDEN_KD bilan
 * yozilardi va oylik K/D medali bilan aralashib ketardi.
 */
const QUALITY_MEDAL = MedalType.GROWTH_CHAMPION;
const QUALITY_MIN_TASKS = 100;
const QUALITY_CASH_UZS = 1000000;
const QUALITY_XP = 100;
/** Oylik K/D medali ("Top Fragger") */
const KD_CASH_UZS = 500000;
const KD_XP = 100;
const QUALITY_ROLES: Role[] = ['DEKLARANT', 'MANAGER', 'CERTIFICATE_WORKER'];

/** Har bir medal uchun shu davrda eng kam ish: xodim kamida bitta bosqichini yopgan furalar (1 vazifa = 1 fura, Dashboard'dagi "ish") */
const MIN_TASKS = { WEEKLY: 10, MONTHLY: 35, QUARTERLY: 100 };
/** Xato topish medallari uchun eng kam tasdiqlangan xato */
const MIN_FOUND_ERRORS = { EAGLE_EYE: 2, PROBLEM_SOLVER: 5 };

/** Medalga da'vogar xodimning davrdagi ishi */
interface Candidate {
  userId: number;
  role: Role;
  stages: number;
  taskIds: number[];
  /** 22:00–06:00 da yopilgan bosqichlar, Toshkent vaqti */
  nightStages: number;
}

/** Eng katta natija egasi; teng bo'lsa ro'yxatda oldin turgani */
function best<T>(items: T[], score: (item: T) => number): T | undefined {
  return items.reduce<T | undefined>((top, item) => (top === undefined || score(item) > score(top) ? item : top), undefined);
}

const isNight = (date: Date) => {
  const { hour } = tashkentParts(date);
  return hour >= 22 || hour < 6;
};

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
  MONTHLY: 'Oylik qahramonlar aniqlandi! Oyning eng zo\'rlari:',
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
  GROWTH_CHAMPION: 'Bir oyda kamida 100 ta furada ishlab, birorta ham xato qilmagan',
  NIGHT_OWL: 'Kechasi soat 22:00 dan 06:00 gacha eng ko\'p ishlagan',
  COMPANY_PILLAR: 'Choraklik eng yaxshi K/D',
  PROBLEM_SOLVER: 'Choraklik eng ko\'p xato topgan',
  YEAR_STAR: 'Yillik reytingda eng peshqadam xodim'
};

export class MedalService {

  /** Direktor (ADMIN) va arxivdagi xodim hech qanday medal olmaydi */
  private static getEligibleUsers() {
    return prisma.user.findMany({ where: { active: true, role: { not: 'ADMIN' } }, select: { id: true, role: true }, orderBy: { id: 'asc' } });
  }

  /** Davrda kamida `minTasks` ta ish qilgan xodimlar. Shartni bajarmagan birinchi bo'lsa, medal keyingisiga o'tadi */
  private static async getCandidates(startDate: Date, endDate: Date, minTasks: number): Promise<Candidate[]> {
    const users = await this.getEligibleUsers();
    const stages = await prisma.taskStage.findMany({
      where: { status: 'TAYYOR', completedAt: { gte: startDate, lte: endDate }, assignedToId: { in: users.map((u) => u.id) } },
      select: { assignedToId: true, taskId: true, completedAt: true },
    });
    return users
      .map(({ id, role }) => {
        const own = stages.filter((s) => s.assignedToId === id);
        return {
          userId: id,
          role,
          stages: own.length,
          taskIds: [...new Set(own.map((s) => s.taskId))],
          nightStages: own.filter((s) => s.completedAt && isNight(s.completedAt)).length,
        };
      })
      .filter((c) => c.taskIds.length >= minTasks);
  }

  /** Xodim bo'yicha qilingan xatolar soni. Admin 0 ball qo'ygani xato emas; hali baholanmagani sanaladi */
  private static async getErrorCounts(startDate: Date, endDate: Date): Promise<Map<number | null, number>> {
    const errors = await prisma.taskError.groupBy({
      by: ['workerId'],
      // `not: 0` yozilsa, SQL da baholanmagan (null) xatolar ham tushib qolardi
      where: { date: { gte: startDate, lte: endDate }, OR: [{ adminRating: null }, { adminRating: { gt: 0 } }] },
      _count: { id: true },
    });
    return new Map(errors.map((e) => [e.workerId, e._count.id]));
  }

  /** Hamkasblarining eng ko'p xatosini topgan. Faqat admin 0 dan yuqori ball qo'ygan xato sanaladi */
  private static async getTopFinder(startDate: Date, endDate: Date, candidates: Candidate[], minErrors: number) {
    const errors = await prisma.taskError.findMany({
      where: { date: { gte: startDate, lte: endDate }, adminRating: { gt: 0 } },
      select: { createdById: true, workerId: true },
    });
    const finders = candidates
      .map(({ userId }) => ({
        userId,
        found: errors.filter((e) => e.createdById === userId && e.workerId !== null && e.workerId !== userId).length,
      }))
      .filter(({ found }) => found >= minErrors);
    return best(finders, (f) => f.found);
  }

  /** K/D: bosqichlar soni ÷ xatolar soni */
  private static getTopKd(candidates: Candidate[], errors: Map<number | null, number>) {
    return best(candidates.map(({ userId, stages }) => ({ userId, kd: stages / (errors.get(userId) || 1) })), (c) => c.kd);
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

  // Haftalik medallar: FAST_WORKER, SHIELD, EAGLE_EYE
  static async calculateWeeklyWinners(startDate: Date, endDate: Date, period: string): Promise<MedalNomination[]> {
    const candidates = await this.getCandidates(startDate, endDate, MIN_TASKS.WEEKLY);
    const errors = await this.getErrorCounts(startDate, endDate);
    const fastest = best(candidates, (c) => c.stages);
    const flawless = best(candidates.filter((c) => !errors.has(c.userId)), (c) => c.stages);
    const finder = await this.getTopFinder(startDate, endDate, candidates, MIN_FOUND_ERRORS.EAGLE_EYE);

    const nominations: MedalNomination[] = [];
    if (fastest) {
      nominations.push({
        userId: fastest.userId,
        medalType: 'FAST_WORKER',
        period,
        reason: `Hafta davomida eng ko'p jarayon bajardi (${fastest.stages} ta)`,
        cashBonus: 100000,
        xpBonus: 20,
      });
    }
    if (flawless) {
      nominations.push({
        userId: flawless.userId,
        medalType: 'SHIELD',
        period,
        reason: `0 ta xato va ${flawless.stages} ta jarayon bajarildi`,
        cashBonus: 50000,
        xpBonus: 10,
      });
    }
    if (finder) {
      nominations.push({
        userId: finder.userId,
        medalType: 'EAGLE_EYE',
        period,
        reason: `Eng ko'p xato topdi (${finder.found} ta)`,
        cashBonus: 100000,
        xpBonus: 20,
      });
    }
    return nominations;
  }

  // Oylik medallar: sifat mukofoti, GOLDEN_KD, NIGHT_OWL
  static async calculateMonthlyWinners(startDate: Date, endDate: Date, period: string): Promise<MedalNomination[]> {
    const candidates = await this.getCandidates(startDate, endDate, MIN_TASKS.MONTHLY);
    const errors = await this.getErrorCounts(startDate, endDate);

    // Yil yakuni oy tugamasdan boshlansa, K/D olgan xodim sifat shartini keyin bajarishi mumkin: unga faqat farqi
    // qo'shiladi, ikkala mukofot to'liq berilmaydi
    const kdMedals = await prisma.userMedal.findMany({ where: { medalType: MedalType.GOLDEN_KD, period }, select: { userId: true } });
    const paidForKd = new Set(kdMedals.map((m) => m.userId));

    const nominations: MedalNomination[] = candidates
      .filter((c) => QUALITY_ROLES.includes(c.role) && c.taskIds.length >= QUALITY_MIN_TASKS && !errors.has(c.userId))
      .map((c) => ({
        userId: c.userId,
        medalType: QUALITY_MEDAL,
        period,
        reason: `${c.taskIds.length} ta furada birorta ham xato qilmadi`,
        cashBonus: QUALITY_CASH_UZS - (paidForKd.has(c.userId) ? KD_CASH_UZS : 0),
        xpBonus: QUALITY_XP - (paidForKd.has(c.userId) ? KD_XP : 0),
        kpiTaskId: c.taskIds[0],
      }));

    // Sifat mukofotini (1 mln) olgan odamga shu oy uchun yana K/D mukofoti qo'shilmaydi
    const qualityHolders = await prisma.userMedal.findMany({ where: { medalType: QUALITY_MEDAL, period }, select: { userId: true } });
    const paidForQuality = new Set([...nominations, ...qualityHolders].map((m) => m.userId));
    const topKd = this.getTopKd(candidates, errors);
    if (topKd && !paidForQuality.has(topKd.userId)) {
      nominations.push({
        userId: topKd.userId,
        medalType: 'GOLDEN_KD',
        period,
        reason: `Eng yuqori K/D nisbati (${topKd.kd.toFixed(2)})`,
        cashBonus: KD_CASH_UZS,
        xpBonus: KD_XP,
      });
    }

    const owl = best(candidates.filter((c) => c.nightStages > 0), (c) => c.nightStages);
    if (owl) {
      nominations.push({
        userId: owl.userId,
        medalType: 'NIGHT_OWL',
        period,
        reason: `Kechasi 22:00-06:00 oralig'ida eng ko'p jarayon bajardi (${owl.nightStages} ta)`,
        cashBonus: 200000,
        xpBonus: 40,
      });
    }
    return nominations;
  }

  // Choraklik medallar: COMPANY_PILLAR, PROBLEM_SOLVER
  static async calculateQuarterlyWinners(startDate: Date, endDate: Date, period: string): Promise<MedalNomination[]> {
    const candidates = await this.getCandidates(startDate, endDate, MIN_TASKS.QUARTERLY);
    const topKd = this.getTopKd(candidates, await this.getErrorCounts(startDate, endDate));
    const finder = await this.getTopFinder(startDate, endDate, candidates, MIN_FOUND_ERRORS.PROBLEM_SOLVER);

    const nominations: MedalNomination[] = [];
    if (topKd) {
      nominations.push({
        userId: topKd.userId,
        medalType: 'COMPANY_PILLAR',
        period,
        reason: `Chorak davomida eng baland K/D (${topKd.kd.toFixed(2)})`,
        cashBonus: 1500000,
        xpBonus: 300,
      });
    }
    if (finder) {
      nominations.push({
        userId: finder.userId,
        medalType: 'PROBLEM_SOLVER',
        period,
        reason: `Chorakda eng ko'p xato topdi (${finder.found} ta)`,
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
    const eligible = new Set((await this.getEligibleUsers()).map((u) => u.id));

    for (const nom of nominations) {
      if (!eligible.has(nom.userId)) continue;

      const metadata = { isMedalAnimation: true, medalType: nom.medalType, period: nom.period, cashBonus: nom.cashBonus, xpBonus: nom.xpBonus };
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
