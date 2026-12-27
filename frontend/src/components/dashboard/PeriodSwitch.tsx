export type Period = 'weekly' | 'monthly' | 'yearly';

interface PeriodSwitchProps {
  /** Ekran o'quvchi uchun: nimaning davri */
  label: string;
  value: Period;
  onChange: (period: Period) => void;
  labels: Record<Period, string>;
  /** Doim qora turadigan karta (reyting) ustida */
  onDark?: boolean;
}

const PERIODS: Period[] = ['weekly', 'monthly', 'yearly'];

export function PeriodSwitch({ label, value, onChange, labels, onDark = false }: PeriodSwitchProps) {
  const selected = onDark
    ? 'bg-slate-600 text-white'
    : 'bg-white text-indigo-600 shadow-sm dark:bg-gray-600 dark:text-white';
  const idle = onDark
    ? 'text-slate-300 hover:text-white'
    : 'text-gray-600 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white';
  return (
    <div role="group" aria-label={label} className={`flex gap-1 rounded-xl p-1 ${onDark ? 'bg-slate-800' : 'bg-gray-100 dark:bg-gray-700'}`}>
      {PERIODS.map((period) => (
        <button
          key={period}
          type="button"
          aria-pressed={value === period}
          onClick={() => onChange(period)}
          className={`min-h-8 flex-1 whitespace-nowrap rounded-lg px-3 text-sm font-semibold transition-colors ${value === period ? selected : idle}`}
        >
          {labels[period]}
        </button>
      ))}
    </div>
  );
}
