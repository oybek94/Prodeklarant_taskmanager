import { FINISHED_STAGES, type Lead } from './leadStages';

const DAY_MS = 24 * 60 * 60 * 1000;
const dayStart = (date: Date): number => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
const two = (value: number): string => String(value).padStart(2, '0');

/** Keyingi qo'ng'iroq yozuvi: "2 kun kechikdi", "Bugun, 15:00", "28.12, 11:00" */
export const callLabel = (iso: string, now: Date): { text: string; late: boolean } => {
  const date = new Date(iso);
  const time = `${two(date.getHours())}:${two(date.getMinutes())}`;
  const days = Math.round((dayStart(date) - dayStart(now)) / DAY_MS);
  if (days < 0) return { text: `${-days} kun kechikdi`, late: true };
  // Kechikkani faqat qizil rang bilan bildirilmaydi: rangni ajratmaydigan odam ham bilsin
  if (days === 0) return date < now ? { text: `Bugun, ${time}, vaqti o'tdi`, late: true } : { text: `Bugun, ${time}`, late: false };
  if (days === 1) return { text: `Ertaga, ${time}`, late: false };
  const year = date.getFullYear() === now.getFullYear() ? '' : `.${date.getFullYear()}`;
  return { text: `${two(date.getDate())}.${two(date.getMonth() + 1)}${year}, ${time}`, late: false };
};

/** Lidning keyingi qo'ng'irog'i; sana yo'q yoki ishi tugagan bo'lsa — null */
export const nextCall = (lead: Pick<Lead, 'nextCallAt' | 'stage'>, now: Date) =>
  lead.nextCallAt && !FINISHED_STAGES.includes(lead.stage) ? callLabel(lead.nextCallAt, now) : null;

/** Bugungi navbatdagi lid: vaqti bugun yoki o'tib ketgan (backend utils/lead-due.ts bilan bir xil) */
export const isCallDue = (lead: Pick<Lead, 'nextCallAt' | 'stage'>, now: Date): boolean =>
  lead.nextCallAt !== null && !FINISHED_STAGES.includes(lead.stage) && dayStart(new Date(lead.nextCallAt)) <= dayStart(now);

/** "24.12.2026 15:00" */
export const formatDateTime = (iso: string): string => {
  const date = new Date(iso);
  return `${two(date.getDate())}.${two(date.getMonth() + 1)}.${date.getFullYear()} ${two(date.getHours())}:${two(date.getMinutes())}`;
};

/** Telefon raqami — "tel:" havolasi uchun */
export const dialNumber = (phone: string): string => {
  const digits = phone.replace(/\D/g, '');
  return digits.length === 9 ? `+998${digits}` : `+${digits}`;
};
