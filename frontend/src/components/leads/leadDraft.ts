import { isCallDue } from './leadCall';
import { FINISHED_STAGES, type LeadFull, type LeadStage } from './leadStages';

/** "Qo'ng'iroq natijasi" kartasida to'ldirilgan, hali saqlanmagan narsalar */
export interface LeadDraft {
  type: 'call' | 'comment';
  note: string;
  /** null — bosqich o'zgartirilmagan */
  stage: LeadStage | null;
  reason: string;
  /** undefined — vaqtga tegilmagan, null — kerak emas, matn — datetime-local qiymati */
  plan: string | null | undefined;
}
export const EMPTY_DRAFT: LeadDraft = { type: 'call', note: '', stage: null, reason: '', plan: undefined };

export const isDirty = (draft: LeadDraft): boolean =>
  draft.note.trim() !== '' || draft.reason.trim() !== '' || draft.stage !== null || draft.plan !== undefined;

/** datetime-local maydoni uchun: xodimning o'z soatida */
export const localInput = (date: Date): string =>
  new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);

const PLAN_HOUR = 10;
export const PLAN_PRESETS = [{ label: 'Ertaga', days: 1 }, { label: '3 kundan keyin', days: 3 }, { label: '1 haftadan keyin', days: 7 }];
export const presetValue = (days: number, now: Date): string =>
  localInput(new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, PLAN_HOUR));

const WEEKDAYS = ['yakshanba', 'dushanba', 'seshanba', 'chorshanba', 'payshanba', 'juma', 'shanba'];
export const weekday = (value: string): string => WEEKDAYS[new Date(value).getDay()];

export const isPast = (plan: LeadDraft['plan'], now: Date): boolean => Boolean(plan) && new Date(plan!) <= now;

export interface LeadUpdate {
  activity?: { type: LeadDraft['type']; note: string };
  stage?: LeadStage;
  lostReason?: string;
  nextCallAt?: string | null;
}

/** Faqat o'zgargan narsalar yuboriladi; hech narsa o'zgarmagan bo'lsa — bo'sh obyekt */
export const leadUpdate = (lead: Pick<LeadFull, 'stage' | 'nextCallAt'>, draft: LeadDraft, now: Date): LeadUpdate => {
  const update: LeadUpdate = {};
  const note = draft.note.trim();
  if (note) update.activity = { type: draft.type, note };
  if (draft.stage && draft.stage !== lead.stage) update.stage = draft.stage;
  if (update.stage === 'CLOSED_LOST') update.lostReason = draft.reason.trim();

  let nextCallAt = lead.nextCallAt;
  if (FINISHED_STAGES.includes(draft.stage ?? lead.stage)) {
    // Ish tugadi: eski vaqt qolib ketsa, Telegram bot baribir eslatardi
    if (update.stage) nextCallAt = null;
  } else if (draft.plan !== undefined) {
    nextCallAt = draft.plan && new Date(draft.plan).toISOString();
  } else if (note && draft.type === 'call' && isCallDue(lead, now)) {
    // Rejadagi qo'ng'iroq qilindi: lid bugungi navbatdan chiqadi
    nextCallAt = null;
  }
  if (nextCallAt !== lead.nextCallAt) update.nextCallAt = nextCallAt;
  return update;
};
