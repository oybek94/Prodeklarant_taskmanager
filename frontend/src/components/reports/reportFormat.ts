const MONTHS = ['Yanvar', 'Fevral', 'Mart', 'Aprel', 'May', 'Iyun', 'Iyul', 'Avgust', 'Sentabr', 'Oktabr', 'Noyabr', 'Dekabr'];

export const monthName = (key: string): string => MONTHS[Number(key.slice(5)) - 1] ?? key;
/** Grafik ostidagi qisqa nom; Iyun va Iyul 3 harfda bir xil bo'lib qolardi */
export const monthShort = (key: string): string => monthName(key).slice(0, monthName(key).startsWith('Iyu') ? 4 : 3);
export const monthTitle = (key: string): string => `${monthName(key)} ${key.slice(0, 4)}`;

/** "2026-12" + 1 → "2027-01" */
export const shiftMonth = (key: string, by: number): string => {
  const index = Number(key.slice(0, 4)) * 12 + Number(key.slice(5)) - 1 + by;
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`;
};

/** 32 512 000 → "32,5 mln"; minus belgisi saqlanadi */
export const shortSom = (value: number): string => {
  const abs = Math.abs(Math.round(value));
  const sign = value < 0 && abs > 0 ? '−' : '';
  const cut = (n: number, digits: number) => n.toFixed(digits).replace('.', ',');
  // 999 950 000 dan boshlab "1000,0 mln" chiqib qolmasin
  if (abs >= 999_950_000) return `${sign}${cut(abs / 1e9, 2)} mlrd`;
  if (abs >= 999_500) return `${sign}${cut(abs / 1e6, 1)} mln`;
  if (abs >= 1000) return `${sign}${Math.round(abs / 1000)} ming`;
  return `${sign}${abs}`;
};
