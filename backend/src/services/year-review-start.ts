import { Prisma } from '@prisma/client';
import { prisma } from '../prisma';
import { yearRange } from '../utils/review-year';
import { MedalService } from './medalService';
import { notify } from './notificationService';
import { socketEmitter } from './socketEmitter';
import { reviewStaff } from './year-review';

/** Tartibi muhim: yil deklaranti hisobiga dekabr va 4-chorak medallarining XP si ham kiradi */
const ROUNDS = ['MONTHLY', 'QUARTERLY', 'YEARLY'] as const;

export async function isReviewOpen(year: number): Promise<boolean> {
  return (await prisma.yearReviewOpening.findUnique({ where: { year } })) !== null;
}

/** Direktor sahifasi uchun: qachon boshlangan va kim yil deklaranti bo'lgan */
export async function getOpening(year: number) {
  const [opening, star] = await Promise.all([
    prisma.yearReviewOpening.findUnique({ where: { year } }),
    prisma.userMedal.findFirst({ where: { medalType: 'YEAR_STAR', period: String(year) }, select: { user: { select: { name: true } } } }),
  ]);
  return { openedAt: opening?.openedAt ?? null, star: star?.user.name ?? null };
}

/**
 * Yil yakunini boshlaydi: qolgan medallarni beradi, keyin istoriyani hammaga ochadi.
 * Yarmida xato chiqsa qayta bosish xavfsiz: berilgan medal ikkinchi marta berilmaydi, yozuv esa oxirida qo'yiladi.
 */
export async function startYearReview(year: number): Promise<void> {
  // Yil hali tugamagan bo'lsa ham shu yil yopilayotgandek hisoblanadi. 1-yanvardagi cron ham shu davrlarni oladi
  const yearEnd = yearRange(year + 1).gte;
  for (const round of ROUNDS) await MedalService.runRound(round, yearEnd);

  try {
    await prisma.yearReviewOpening.create({ data: { year } });
  } catch (error) {
    // Ikkinchi bosish: birinchisi ochib, xabarni ham yuborgan
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') return;
    throw error;
  }

  const staff = await prisma.user.findMany({ where: reviewStaff, select: { id: true } });
  await notify({
    userIds: staff.map(({ id }) => id),
    type: 'SYSTEM',
    title: `${year}-yilingiz tayyor`,
    message: "Bir yilda qilgan ishlaringizni istoriya ko'rinishida ko'ring.",
    actionUrl: '/yilim',
  });
  socketEmitter.broadcast('year-review:opened', { year });
}
