import { prisma } from '../prisma';
import type { ExpertizaSnapshot } from './expertiza';

/** karantin.service.ts dagi saveSnapshot bilan bir xil qoida: eskirog'i yozilmaydi — false qaytadi */
export async function saveExpertizaSnapshot(input: ExpertizaSnapshot, userId: number, now: Date = new Date()): Promise<boolean> {
  // Kompyuter soati oldinda bo'lsa, kelajakdagi vaqt keyingi yangilanishlarni to'sib qo'yardi
  const capturedAt = input.capturedAt > now ? now : input.capturedAt;
  return prisma.$transaction(async (tx) => {
    const current = await tx.expertizaCompany.findUnique({ where: { tin: input.tin }, select: { capturedAt: true } });
    if (current && current.capturedAt >= capturedAt) return false;

    const data = { name: input.companyName, capturedAt, capturedById: userId };
    const { id: companyId } = await tx.expertizaCompany.upsert({
      where: { tin: input.tin },
      create: { tin: input.tin, ...data },
      update: data,
      select: { id: true },
    });
    await tx.expertizaContract.deleteMany({ where: { companyId } });
    await tx.expertizaContract.createMany({ data: input.contracts.map((contract) => ({ companyId, ...contract })), skipDuplicates: true });
    return true;
  });
}
