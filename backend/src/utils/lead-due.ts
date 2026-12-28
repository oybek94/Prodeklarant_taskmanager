import type { LeadStage, Prisma } from '@prisma/client';
import { endOfTashkentDay, startOfTashkentDay } from './tashkent-time';

/** Ish tugagan lidlar: qo'ng'iroq sanasi qolib ketgan bo'lsa ham eslatilmaydi */
const FINISHED: LeadStage[] = ['CLOSED_WON', 'CLOSED_LOST', 'WRONG_NUMBER'];

/**
 * `due` — bugun (Toshkent kuni) qo'ng'iroq qilinadigan va kechikkan lidlar; `rest` — qolgan hammasi.
 * Ikkalasi birga butun ro'yxatni takrorsiz beradi (sanasi yo'q lidlar `rest` da).
 */
export const leadDueFilter = (kind: 'due' | 'rest', now: Date): Prisma.LeadWhereInput => {
  const dayEnd = endOfTashkentDay(now);
  return kind === 'due'
    ? { nextCallAt: { lte: dayEnd }, stage: { notIn: [...FINISHED] } }
    : { OR: [{ nextCallAt: null }, { nextCallAt: { gt: dayEnd } }, { stage: { in: [...FINISHED] } }] };
};

/** leadDueFilter('due') bilan bir xil shart, o'qib bo'lingan lidlar uchun */
export const isLeadDue = (lead: { nextCallAt: Date | null; stage: LeadStage }, now: Date): boolean =>
  lead.nextCallAt !== null && lead.nextCallAt <= endOfTashkentDay(now) && !FINISHED.includes(lead.stage);

/** Qo'ng'iroq navbati: avval bugungilar soat tartibida, keyin kechikkanlar — yaqinda o'tib ketgani birinchi */
export const compareDueCalls = (now: Date) => {
  const today = startOfTashkentDay(now).getTime();
  return (a: { nextCallAt: Date | null }, b: { nextCallAt: Date | null }): number => {
    const [x, y] = [a.nextCallAt?.getTime() ?? 0, b.nextCallAt?.getTime() ?? 0];
    if (x >= today !== y >= today) return x >= today ? -1 : 1;
    return x >= today ? x - y : y - x;
  };
};
