import type { Prisma } from '@prisma/client';
import { endOfTashkentDay } from './tashkent-time';

/** Ish tugagan lidlar: qo'ng'iroq sanasi qolib ketgan bo'lsa ham eslatilmaydi */
const FINISHED = ['CLOSED_WON', 'CLOSED_LOST', 'WRONG_NUMBER'] as const;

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
