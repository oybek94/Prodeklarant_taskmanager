import type { LeadStage } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../prisma';

/** Bosqich nomlari — sahifadagi (frontend leadStages.ts) bilan bir xil: tarixda boshqa nom chiqmasin */
const STAGE_LABELS: Record<LeadStage, string> = {
  COLD: 'Yangi',
  IN_PROGRESS: 'Aloqada',
  MEETING: 'Uchrashuv',
  FOLLOW_UP: "O'ylanyapti",
  CLOSED_WON: 'Mijoz',
  CLOSED_LOST: 'Rad etdi',
  WRONG_NUMBER: 'Raqam xato',
  UNREACHABLE: "O'chiq / Ko'tarmadi",
};
export const stageChangeNote = (from: LeadStage, to: LeadStage, reason?: string | null): string =>
  `Bosqich: ${STAGE_LABELS[from]} → ${STAGE_LABELS[to]}${reason ? ` (Sabab: ${reason})` : ''}`;

/** Lidni yangilash so'rovining "Qo'ng'iroq natijasi" qismi: yozuv, bosqich va keyingi vaqt bitta so'rovda keladi */
export const leadProgressSchema = z.object({
  activity: z.object({ type: z.enum(['call', 'comment']), note: z.string().trim().min(1).max(5000) }).optional(),
  stage: z.enum(Object.keys(STAGE_LABELS) as [LeadStage, ...LeadStage[]]).optional(),
  lostReason: z.string().trim().max(2000).nullish(),
  nextCallAt: z.coerce.date().nullish(),
});

/**
 * Lid sahifasidagi to'liq ma'lumot. Mijoz bo'lgan lidga kartasi ham qo'shiladi: eski lidlarda
 * clientId yozilmagan, shuning uchun ro'yxatdagi kabi nomi yoki telefoni bo'yicha topiladi —
 * aks holda bor mijozga ikkinchi karta ochish taklif qilinardi.
 */
export const loadLead = async (id: number) => {
  const lead = await prisma.lead.findUnique({
    where: { id },
    include: {
      assignedTo: { select: { id: true, name: true } },
      activities: {
        include: { user: { select: { id: true, name: true } } },
        orderBy: { createdAt: 'desc' },
      },
    },
  });
  if (!lead) return null;
  const client = lead.stage !== 'CLOSED_WON' ? null : await prisma.client.findFirst({
    where: lead.clientId
      ? { id: lead.clientId }
      : { OR: [{ name: lead.companyName }, ...(lead.phone ? [{ phone: lead.phone }] : [])] },
    select: { id: true, name: true },
  });
  return { ...lead, client };
};
