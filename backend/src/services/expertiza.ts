import type { Prisma } from '@prisma/client';
import { z } from 'zod';
import { tashkentDateKey } from '../utils/tashkent-time';
import { balanceSchema, formatBalance, formatCapturedAt, snapshotHeader, text } from './offer-format';

// app.expertiza.uz dan kengaytma o'qigan shartnomalar balansi: tekshirish va bot matni.
// Sof funksiyalar — baza: expertiza.service.ts.

export const expertizaSnapshotSchema = z.object({
  ...snapshotHeader,
  contracts: z
    .array(
      z.object({
        siteId: z.number().int().positive().max(2147483647),
        number: text(100),
        branch: z.string().trim().max(300),
        endDate: z.iso.date().transform((value) => new Date(value)).nullable(),
        // null — sayt shu shartnoma balansini bera olmagan
        balance: balanceSchema.nullable(),
      }),
    )
    .max(100),
});

export type ExpertizaSnapshot = z.infer<typeof expertizaSnapshotSchema>;

export interface ContractRow {
  number: string;
  branch: string;
  endDate: Date | null;
  balance: Prisma.Decimal | null;
}

export interface ExpertizaCompanyRow {
  tin: string;
  name: string;
  capturedAt: Date;
  contracts: ContractRow[];
}

/** `"Viloyatekspertiza" MCHJ SHXJ "Tuman" filiali` → `Viloyatekspertiza, Tuman` */
export function branchLabel(branch: string): string {
  const names = [...branch.matchAll(/["“«]([^"“”«»]+)["”»]/g)].map(([, name]) => name.trim()).filter(Boolean);
  return names.length > 0 ? names.join(', ') : branch.trim();
}

export function formatExpertizaCompany({ name, capturedAt, contracts }: ExpertizaCompanyRow, now: Date = new Date()): string {
  const today = tashkentDateKey(now);
  const lines = contracts
    .map((contract) => ({ ...contract, label: branchLabel(contract.branch) }))
    .sort((a, b) => a.label.localeCompare(b.label) || a.number.localeCompare(b.number, 'en', { numeric: true }))
    .map(({ label, number, endDate, balance }) => {
      const title = label ? `${label} (№ ${number})` : `№ ${number}`;
      // Tugash sanasining o'zi hali amalda; bazada vaqtsiz sana (UTC yarim tuni) turadi
      const expired = endDate && endDate.toISOString().slice(0, 10) < today ? ', muddati tugagan' : '';
      return `${title}: ${balance ? formatBalance(balance) : "balans o'qilmadi"}${expired}`;
    });
  return [`🏛 Ekspertiza shartnoma balansi: ${name}`, `${formatCapturedAt(capturedAt)} holatiga`, '', ...(lines.length > 0 ? lines : ["Amaldagi shartnoma yo'q"])].join('\n');
}
