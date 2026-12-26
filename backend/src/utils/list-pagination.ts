/** Bitta so'rovda ro'yxatdan qaytariladigan qatorlar chegarasi (sahifalardagi eng katta tanlov — 100) */
export const MAX_LIST_ROWS = 100;

const positiveInt = (value: unknown): number | null => {
  const parsed = typeof value === 'string' && /^\d{1,9}$/.test(value) ? Number(value) : 0;
  return parsed > 0 ? parsed : null;
};

/** Noto'g'ri, manfiy yoki berilmagan qiymat — sukut bo'yicha; limit hech qachon MAX_LIST_ROWS dan oshmaydi */
export const listPagination = (query: Record<string, unknown>, defaultLimit: number): { page: number; limit: number; skip: number } => {
  const page = positiveInt(query.page) ?? 1;
  const limit = Math.min(positiveInt(query.limit) ?? defaultLimit, MAX_LIST_ROWS);
  return { page, limit, skip: (page - 1) * limit };
};
