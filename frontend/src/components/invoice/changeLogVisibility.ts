import type { ChangeLogEntry } from './types';

/** "DD.MM.YYYY HH:mm" (Toshkent) — shu daqiqaning oxiri, ms */
const changedAtEnd = (changedAt: string | undefined): number => {
  const m = /^(\d{2})\.(\d{2})\.(\d{4}) (\d{2}):(\d{2})$/.exec(changedAt ?? '');
  return m ? Date.parse(`${m[3]}-${m[2]}-${m[1]}T${m[4]}:${m[5]}:59.999+05:00`) : NaN;
};

/**
 * Hisobotda faqat vazifaga xato qo'shilgandan keyingi o'zgarishlar ko'rinadi.
 * Server hamma o'zgarishni yozadi, shuning uchun yangi (nusxa olingan) invoysni
 * oddiy to'ldirish ham tarixga tushadi — u bu yerda ko'rsatilmaydi.
 */
export function changesAfterError(changeLog: unknown, errors: { createdAt?: string }[] | undefined): ChangeLogEntry[] {
  if (!Array.isArray(changeLog) || !errors || errors.length === 0) return [];
  const firstError = Math.min(...errors.map((e) => Date.parse(e.createdAt ?? '')).filter((t) => !Number.isNaN(t)));
  return (changeLog as ChangeLogEntry[]).filter((entry) => {
    // `at` siz yozuvlar 2026-12-26 dan oldingi: ular faqat xatodan keyin yozilardi
    if (!entry.at || !Number.isFinite(firstError)) return true;
    // `at` — birlashtirilgan tahrirning boshi, `changedAt` — oxirgi o'zgarish vaqti
    const last = changedAtEnd(entry.changedAt);
    return (Number.isNaN(last) ? Date.parse(entry.at) : last) >= firstError;
  });
}
