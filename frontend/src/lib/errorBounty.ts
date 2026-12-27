/** Har ball uchun mukofot, so'm. Server bilan bir xil: backend/src/services/task-error.service.ts BOUNTY_UZS_PER_POINT */
export const BOUNTY_UZS_PER_POINT = 5000;
export const MAX_ERROR_RATING = 10;

/** Kiritilgan matn → 0–10 oralig'idagi butun baho; boshqa hollarda null */
export const parseErrorRating = (text: string): number | null => {
  const value = text.trim();
  if (!/^\d{1,2}$/.test(value)) return null;
  return Number(value) <= MAX_ERROR_RATING ? Number(value) : null;
};
