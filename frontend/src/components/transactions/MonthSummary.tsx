import { useEffect, useState } from 'react';
import { Icon } from '@iconify/react';
import { format } from 'date-fns';
import { uz } from 'date-fns/locale';
import apiClient from '../../lib/api';
import { CARD, MUTED, SECONDARY } from '../common/ui';
import { formatSom } from './format';
import type { MonthFigure, MonthlyStats } from './types';

const FIGURES = [
  { key: 'income', label: 'Kirim' },
  { key: 'expense', label: 'Chiqim va ish haqi' },
  { key: 'net', label: 'Sof foyda' },
] as const;

/** "Dekabr. Foizlar noyabrning 1–28-kunlariga nisbatan": tugamagan oy to'liq oy bilan solishtirilmaydi */
const caption = (comparedTo: string): string => {
  const [year, month, day] = comparedTo.split('-').map(Number);
  const name = (index: number) => format(new Date(year, index, 1), 'LLLL', { locale: uz });
  return `${name(month)}. Foizlar ${name(month - 1).toLowerCase()}ning ${day === 1 ? '1-kuniga' : `1–${day}-kunlariga`} nisbatan`;
};

/** Joriy oy hisobi, faqat admin uchun. `version` o'zgarsa qayta yuklanadi */
export default function MonthSummary({ version }: { version: number }) {
  const [stats, setStats] = useState<MonthlyStats | null>(null);
  const [failed, setFailed] = useState(false);
  const [retries, setRetries] = useState(0);

  useEffect(() => {
    let stale = false;
    setFailed(false);
    apiClient.get<{ accounting: MonthlyStats }>('/transactions/stats/monthly')
      .then(({ data }) => { if (!stale) setStats(data.accounting); })
      .catch(() => { if (!stale) setFailed(true); });
    return () => { stale = true; };
  }, [version, retries]);

  if (failed) {
    return (
      <div role="alert" className={`${CARD} flex flex-wrap items-center justify-between gap-3`}>
        <p className="m-0 text-sm">Oylik hisobni yuklab bo'lmadi.</p>
        <button type="button" onClick={() => setRetries((n) => n + 1)} className={SECONDARY}>Qayta urinish</button>
      </div>
    );
  }

  return (
    <section aria-label="Oylik hisob" aria-busy={!stats} className={CARD}>
      <dl className="m-0 grid gap-x-8 gap-y-2 sm:grid-cols-3">
        {FIGURES.map(({ key, label }) => (
          <div key={key} className="flex min-w-0 items-baseline justify-between gap-3 sm:flex-col sm:justify-start sm:gap-0">
            <dt className={`flex flex-wrap items-baseline gap-x-2 text-[13px] ${MUTED}`}>{label}{stats && <Change change={stats[key].change} />}</dt>
            <dd className="m-0 shrink-0 text-base leading-7 font-bold tabular-nums sm:text-xl">{stats ? `${stats[key].current < 0 ? '−' : ''}${formatSom(Math.abs(stats[key].current))} so'm` : '…'}</dd>
          </div>
        ))}
      </dl>
      <p className={`mt-2 mb-0 text-[13px] ${MUTED}`}>{stats ? caption(stats.comparedTo) : 'Hisoblanmoqda…'}</p>
    </section>
  );
}

function Change({ change }: Pick<MonthFigure, 'change'>) {
  if (change === null) return null;
  const size = Math.abs(change);
  if (size < 0.05) return <span>o'zgarmadi</span>;
  return (
    <span className="inline-flex items-center gap-0.5 whitespace-nowrap tabular-nums">
      <Icon icon={change > 0 ? 'solar:arrow-up-bold-duotone' : 'solar:arrow-down-bold-duotone'} className="h-3.5 w-3.5" aria-hidden="true" />
      <span className="sr-only">{change > 0 ? "ko'paydi:" : 'kamaydi:'} </span>
      {size.toFixed(size < 10 ? 1 : 0).replace('.', ',')}%
    </span>
  );
}
