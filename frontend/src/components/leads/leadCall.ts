const DAY_MS = 24 * 60 * 60 * 1000;
const dayStart = (date: Date): number => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
const two = (value: number): string => String(value).padStart(2, '0');

/** Keyingi qo'ng'iroq yozuvi: "2 kun kechikdi", "Bugun, 15:00", "28.12, 11:00" */
export const callLabel = (iso: string, now: Date): { text: string; late: boolean } => {
  const date = new Date(iso);
  const time = `${two(date.getHours())}:${two(date.getMinutes())}`;
  const days = Math.round((dayStart(date) - dayStart(now)) / DAY_MS);
  if (days < 0) return { text: `${-days} kun kechikdi`, late: true };
  if (days === 0) return { text: `Bugun, ${time}`, late: date < now };
  if (days === 1) return { text: `Ertaga, ${time}`, late: false };
  const year = date.getFullYear() === now.getFullYear() ? '' : `.${date.getFullYear()}`;
  return { text: `${two(date.getDate())}.${two(date.getMonth() + 1)}${year}, ${time}`, late: false };
};

/** Telefon raqami — "tel:" havolasi uchun */
export const dialNumber = (phone: string): string => {
  const digits = phone.replace(/\D/g, '');
  return digits.length === 9 ? `+998${digits}` : `+${digits}`;
};
