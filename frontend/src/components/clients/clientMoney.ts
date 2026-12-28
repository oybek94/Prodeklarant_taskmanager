/** Summa maydoni yozilayotganda: "2700000,5" → "2 700 000.5" */
export const groupMoney = (raw: string): string => {
  const [whole, ...rest] = raw.replace(/,/g, '.').replace(/[^\d.]/g, '').split('.');
  const grouped = whole.replace(/^0+(?=\d)/, '').replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return rest.length > 0 ? `${grouped}.${rest.join('').slice(0, 2)}` : grouped;
};

/** Maydondagi matndan son; bo'sh yoki tushunarsiz bo'lsa null */
export const parseMoney = (text: string): number | null => {
  const clean = text.replace(/\s/g, '');
  const value = Number(clean);
  return /\d/.test(clean) && Number.isFinite(value) ? value : null;
};

export type DebtKind = 'debt' | 'advance' | 'none';

/** Qarz, avans yoki hisob teng: tiyin ichidagi farq qarz emas (server filtri ham shunday yaxlitlaydi) */
export const debtState = (balance: number): { kind: DebtKind; label: string; amount: number } => {
  const amount = Math.round(balance * 100) / 100;
  if (amount > 0) return { kind: 'debt', label: 'Qarz', amount };
  if (amount < 0) return { kind: 'advance', label: 'Avans', amount: -amount };
  return { kind: 'none', label: "Qarz yo'q", amount: 0 };
};

export const DEBT_TONE: Record<DebtKind, string> = {
  debt: 'text-orange-800 dark:text-orange-300',
  advance: 'text-emerald-700 dark:text-emerald-400',
  none: 'text-[#151A22] dark:text-gray-100',
};
