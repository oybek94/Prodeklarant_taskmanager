import { prisma } from '../prisma';
import { medalEarnedAt } from '../utils/medal-period';

/** Shu oraliqda ishlab topilgan medallar XP si, xodim bo'yicha */
export async function medalXpByUser(start: Date, end: Date, userId?: number): Promise<Map<number, number>> {
  // Medal ishlab topilgan paytidan oldin berilmaydi, shuning uchun pastki chegara bazada ham to'g'ri
  const medals = await prisma.userMedal.findMany({
    where: { awardedAt: { gte: start }, ...(userId === undefined ? {} : { userId }) },
    select: { userId: true, period: true, xpBonus: true, awardedAt: true },
  });
  const xp = new Map<number, number>();
  for (const medal of medals) {
    const earnedAt = medalEarnedAt(medal);
    if (earnedAt >= start && earnedAt <= end) xp.set(medal.userId, (xp.get(medal.userId) ?? 0) + medal.xpBonus);
  }
  return xp;
}
