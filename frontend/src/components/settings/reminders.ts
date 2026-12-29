import type { ProcessSetting } from '../../types/settings';

export const REMINDER_KEYS = ['reminder1', 'reminder2', 'reminder3'] as const;

export const PROCESS_LABELS: Record<ProcessSetting['processType'], string> = { TIR: 'TIR-SMR', CERT: 'Zayavka', DECLARATION: 'Deklaratsiya' };

/** Saqlanmagan jarayon uchun server shu daqiqalarni oladi (process-reminder.ts) */
const DEFAULTS = { reminder1: 10, reminder2: 20, reminder3: 40 };

export const withDefaults = (saved: ProcessSetting[]): ProcessSetting[] =>
  (Object.keys(PROCESS_LABELS) as ProcessSetting['processType'][]).map((processType) => saved.find((item) => item.processType === processType) ?? { processType, ...DEFAULTS });

/** 90 → "1 soat 30 daqiqa" */
export function durationText(minutes: number): string {
  const parts = [[Math.floor(minutes / 1440), 'kun'], [Math.floor((minutes % 1440) / 60), 'soat'], [minutes % 60, 'daqiqa']] as const;
  return parts.filter(([value]) => value > 0).map(([value, unit]) => `${value} ${unit}`).join(' ') || '0 daqiqa';
}

type Reminders = Record<(typeof REMINDER_KEYS)[number], string>;

export function reminderErrors(form: Reminders): Partial<Reminders> {
  const errors: Partial<Reminders> = {};
  REMINDER_KEYS.forEach((key, i) => {
    const value = Number(form[key]);
    const previous = i > 0 ? Number(form[REMINDER_KEYS[i - 1]]) : 0;
    if (!value) errors[key] = 'Daqiqani yozing';
    else if (value <= previous) errors[key] = `${previous} daqiqadan ko'p bo'lishi kerak`;
  });
  return errors;
}
