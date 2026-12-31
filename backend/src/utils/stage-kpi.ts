import type { Prisma } from '@prisma/client';

/**
 * Faqat bosqich haqlari. 2026-12-31 gacha Ace medali KpiLog'ga ham yozilgan (`amount` = 0, `amount_uzs` = 1 mln):
 * medal puli `UserMedal` da turadi, bu eski yozuvlar esa fura xarajatiga qo'shilib, foyda va bonusni kamaytirardi.
 */
export const stageKpiOnly = { stageName: { not: 'Sifat Indeksi (Quality Score)' } } satisfies Prisma.KpiLogWhereInput;
