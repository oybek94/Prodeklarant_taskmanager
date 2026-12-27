import {
  Chart as ChartJS,
  ArcElement,
  BarElement,
  CategoryScale,
  Filler,
  Legend,
  LinearScale,
  LineElement,
  PointElement,
  Tooltip,
} from 'chart.js';
import ChartDataLabels from 'chartjs-plugin-datalabels';

/**
 * Dashboard diagrammalari uchun umumiy chart.js sozlamasi: ranglar, o'q va izoh yozuvlari bitta joyda.
 *
 * DIQQAT: Profile.tsx datalabels plugin'ini GLOBAL ro'yxatdan o'tkazadi — o'sha sahifa
 * ochilgandan keyin u barcha grafiklarga yoqiladi. Shuning uchun har grafikda
 * `datalabels.display` aniq beriladi.
 */
ChartJS.register(ArcElement, BarElement, LineElement, PointElement, CategoryScale, LinearScale, Tooltip, Legend, Filler);

export { ChartDataLabels };

export const STAGE_COLORS = ['#3b82f6', '#ec4899', '#f59e0b', '#10b981', '#7c3aed', '#06b6d4', '#f43f5e', '#84cc16', '#d946ef', '#14b8a6'];
export const CLIENT_COLORS = ['#eab308', '#f97316', '#3b82f6', '#7c3aed', '#ec4899', '#10b981', '#06b6d4', '#f43f5e', '#14b8a6'];
/** "Boshqalar" bo'lagi — kulrang */
export const OTHER_COLOR = '#9ca3af';

/** O'q, izoh va to'r ranglari kartaning o'z foniga (oq / #1e1e1e) moslangan */
export const chartTheme = (isDark: boolean) => (isDark
  ? { axis: '#9ca3af', legend: '#d1d5db', grid: 'rgba(255, 255, 255, 0.1)', surface: '#1e1e1e' }
  : { axis: '#4b5563', legend: '#374151', grid: 'rgba(0, 0, 0, 0.08)', surface: '#ffffff' });

const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const INK = '#111827';

/** Rangli bo'lak ustidagi raqam: oq yoki qora, qaysi biri aniqroq o'qilsa */
export const readableOn = (background: string): string => {
  const bg = luminance(background) + 0.05;
  return 1.05 / bg >= bg / (luminance(INK) + 0.05) ? '#ffffff' : INK;
};

export const TOOLTIP_STYLE = {
  backgroundColor: 'rgba(15, 23, 42, 0.95)',
  padding: 10,
  cornerRadius: 10,
  titleFont: { family: 'inherit', weight: 'bold' as const },
  bodyFont: { family: 'inherit' },
};

export const LABEL_FONT = { family: 'inherit', size: 12, weight: 600 } as const;

export const percentOf = (value: number, total: number) =>
  total > 0 ? ((value / total) * 100).toFixed(1).replace('.', ',') : '0';
