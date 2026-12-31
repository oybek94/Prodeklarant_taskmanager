import { describe, expect, it } from 'vitest';
import type { PrismaClient } from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';
import { computeClientAssignmentBonusBreakdown } from '../services/client-assignment-bonus';

const D = (v: number) => new Decimal(v);
const log = (id: number, stageName: string, amount: number, uzs: number) => ({
  id, userId: 2, stageName, amount: D(amount), amount_original: D(uzs), amount_uzs: D(uzs), currency: 'UZS', currency_universal: 'UZS',
  user: { id: 2, name: 'Ali', role: 'MANAGER' },
});
const kpiLogs = [log(1, 'Deklaratsiya', 40_000, 40_000), log(2, 'Sifat Indeksi (Quality Score)', 0, 1_000_000)];

interface FindArgs { include: { kpiLogs: { where?: { stageName?: { not?: string } } } } }
/** Baza kabi: `where` berilgan bo'lsa jurnal shu bo'yicha saralanadi */
const tx = {
  task: {
    findUnique: async ({ include }: FindArgs) => ({
      id: 1, clientId: 5, branchId: 1, createdAt: new Date('2026-10-01'), snapshotContractPaymentType: 'CASH_ONLY',
      snapshotDealAmount: D(700_000), snapshotDealAmount_amount_uzs: D(700_000),
      client: { assignedUserId: 3, contractPaymentType: 'CASH_ONLY' },
      kpiLogs: kpiLogs.filter((l) => l.stageName !== include.kpiLogs.where?.stageName?.not),
    }),
  },
  certifierFeeConfig: { findFirst: async () => null },
} as unknown as PrismaClient;

describe('biriktirilgan mijozdan bonus', () => {
  it("boshqa xodimning Ace medali puli foydadan ayirilmaydi, bosqich haqi ayiriladi", async () => {
    const b = await computeClientAssignmentBonusBreakdown(tx, 1);
    expect(b?.otherWorkers.lines.map((l) => l.stageName)).toEqual(['Deklaratsiya']);
    expect([b?.otherWorkers.amountUzs, b?.profitUzs, b?.bonusUzs].map(Number)).toEqual([40_000, 660_000, 330_000]);
  });
});
