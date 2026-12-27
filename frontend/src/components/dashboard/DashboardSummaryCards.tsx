import React from 'react';
import { Icon } from '@iconify/react';
import { Line } from 'react-chartjs-2';
import type { ChartOptions, ScriptableContext } from 'chart.js';
import type { CompletedSummary } from '../../types/dashboard';
import { formatCount } from '../../lib/formatCount';
import { CardError, CardLoading, DashboardCard } from './DashboardCard';
import './chartSetup';

interface DashboardSummaryCardsProps {
  completedSummary: CompletedSummary | null;
  error: boolean;
  onRetry: () => void;
}

const SPARK = '59, 130, 246';
const sparkFill = ({ chart: { ctx, chartArea } }: ScriptableContext<'line'>) => {
  if (!chartArea) return 'transparent';
  const gradient = ctx.createLinearGradient(0, chartArea.top, 0, chartArea.bottom);
  gradient.addColorStop(0, `rgba(${SPARK}, 0.3)`);
  gradient.addColorStop(1, `rgba(${SPARK}, 0)`);
  return gradient;
};
const SPARK_OPTIONS: ChartOptions<'line'> = {
  responsive: true,
  maintainAspectRatio: false,
  layout: { padding: { top: 3 } },
  plugins: { legend: { display: false }, tooltip: { enabled: false }, datalabels: { display: false } },
  scales: { x: { display: false }, y: { display: false, beginAtZero: true } },
  events: [],
};

const TILES: { key: keyof CompletedSummary; title: string; previous: string }[] = [
  { key: 'today', title: 'Bugun', previous: 'Kecha' },
  { key: 'week', title: 'Shu hafta', previous: "O'tgan hafta shu kungacha" },
  { key: 'month', title: 'Shu oy', previous: "O'tgan oy shu kungacha" },
  { key: 'year', title: 'Shu yil', previous: "O'tgan yil shu kungacha" },
];

const Delta: React.FC<{ percent: number }> = ({ percent }) => {
  const rounded = Math.round(percent);
  if (rounded === 0) return <span className="text-xs font-semibold text-gray-500 dark:text-gray-400">o'zgarmagan</span>;
  const up = rounded > 0;
  return (
    <span className={`inline-flex items-center gap-0.5 whitespace-nowrap text-xs font-semibold ${up ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-700 dark:text-red-400'}`}>
      <Icon icon={up ? 'solar:arrow-up-bold' : 'solar:arrow-down-bold'} className="h-3 w-3" aria-hidden="true" />
      {up ? '+' : '−'}{Math.abs(rounded)}%
    </span>
  );
};

export const DashboardSummaryCards: React.FC<DashboardSummaryCardsProps> = ({ completedSummary, error, onRetry }) => (
  <DashboardCard title="Kelgan invoyslar" subtitle="Invoys sanasi bo'yicha" icon="solar:document-text-bold-duotone">
    {error && !completedSummary ? (
      <CardError onRetry={onRetry} />
    ) : !completedSummary ? (
      <CardLoading />
    ) : (
      <div className="grid flex-1 grid-cols-2 gap-3">
        {TILES.map(({ key, title, previous }) => {
          const item = completedSummary[key];
          return (
            <div key={key} className="flex min-w-0 flex-col rounded-xl border border-gray-200 p-3 dark:border-white/10">
              <div className="text-sm font-medium text-gray-600 dark:text-gray-300">{title}</div>
              <div className="mt-1 flex flex-wrap items-baseline justify-between gap-x-2">
                <span className="text-2xl font-bold leading-none tabular-nums tracking-tight text-gray-900 dark:text-white">{formatCount(item.count)}</span>
                {item.deltaPercent !== null && <Delta percent={item.deltaPercent} />}
              </div>
              <div className="mb-2 mt-1.5 text-[11px] leading-snug text-gray-500 dark:text-gray-400">{previous}: {formatCount(item.previousCount)}</div>
              <div className="mt-auto h-9">
                <Line
                  aria-hidden
                  data={{
                    labels: item.series.labels,
                    datasets: [{ data: item.series.data, borderColor: `rgb(${SPARK})`, backgroundColor: sparkFill, borderWidth: 2, tension: 0.35, pointRadius: 0, fill: true }],
                  }}
                  options={SPARK_OPTIONS}
                />
              </div>
            </div>
          );
        })}
      </div>
    )}
  </DashboardCard>
);
