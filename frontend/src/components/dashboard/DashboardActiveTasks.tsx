import React from 'react';
import { Bar } from 'react-chartjs-2';
import { useTheme } from '../../contexts/ThemeContext';
import type { PremiumStats } from '../../types/dashboard';
import { CardEmpty, CardError, CardLoading, DashboardCard } from './DashboardCard';
import { ChartDataLabels, LABEL_FONT, OTHER_COLOR, STAGE_COLORS, TOOLTIP_STYLE, chartTheme, readableOn } from './chartSetup';

interface DashboardActiveTasksProps {
  premiumStats: PremiumStats | null;
  error: boolean;
  onRetry: () => void;
}

/**
 * Server har xodimning eng ko'p 3 bosqichini va jamini beradi. Farqi "Boshqa bosqichlar" bo'lib
 * qo'shiladi — ustun uzunligi xodimning haqiqiy jamiga teng bo'lsin.
 */
const buildDatasets = (workers: PremiumStats['activeTasks'], border: string) => {
  const names = [...new Set(workers.flatMap((w) => w.stages.map((s) => s.name)))];
  const rest = workers.map((w) => Math.max(0, w.total - w.stages.reduce((sum, s) => sum + s.count, 0)));
  const style = { borderColor: border, borderWidth: 1.5, borderRadius: 4, barPercentage: 0.75 };
  return [
    ...names.map((name, index) => ({
      label: name,
      data: workers.map((w) => w.stages.find((s) => s.name === name)?.count ?? 0),
      backgroundColor: STAGE_COLORS[index % STAGE_COLORS.length],
      ...style,
    })),
    ...(rest.some((n) => n > 0) ? [{ label: 'Boshqa bosqichlar', data: rest, backgroundColor: OTHER_COLOR, ...style }] : []),
  ];
};

export const DashboardActiveTasks: React.FC<DashboardActiveTasksProps> = ({ premiumStats, error, onRetry }) => {
  const theme = chartTheme(useTheme().theme === 'dark');
  const workers = premiumStats?.activeTasks ?? [];

  return (
    <DashboardCard title="Kim qaysi ishni ko'proq bajaryapti" subtitle="Bajarilgan bosqichlar soni · so'nggi 30 kun" icon="solar:users-group-rounded-bold-duotone">
      {error && !premiumStats ? (
        <CardError onRetry={onRetry} />
      ) : !premiumStats ? (
        <CardLoading />
      ) : workers.length === 0 ? (
        <CardEmpty icon="solar:users-group-rounded-bold-duotone">So'nggi 30 kunda bajarilgan bosqich yo'q</CardEmpty>
      ) : (
        <div className="relative min-h-[380px] w-full flex-1">
          <div className="absolute inset-0">
            <Bar
              aria-label={`Bajarilgan bosqichlar: ${workers.map((w) => `${w.name} ${w.total} ta`).join(', ')}`}
              plugins={[ChartDataLabels]}
              data={{ labels: workers.map((w) => `${w.name} · ${w.total}`), datasets: buildDatasets(workers, theme.surface) }}
              options={{
                indexAxis: 'y',
                responsive: true,
                maintainAspectRatio: false,
                scales: {
                  x: { stacked: true, beginAtZero: true, border: { display: false }, grid: { color: theme.grid }, ticks: { color: theme.axis, font: LABEL_FONT, precision: 0 } },
                  y: { stacked: true, border: { display: false }, grid: { display: false }, ticks: { color: theme.axis, font: LABEL_FONT } },
                },
                plugins: {
                  legend: { position: 'bottom', labels: { color: theme.legend, font: LABEL_FONT, usePointStyle: true, boxWidth: 8, padding: 12 } },
                  datalabels: {
                    color: (ctx) => readableOn(ctx.dataset.backgroundColor as string),
                    font: { family: 'inherit', size: 11, weight: 700 },
                    // Bo'lak juda qisqa bo'lsa raqam qo'shnisining ustiga chiqardi
                    display: (ctx) => {
                      const longest = Math.max(...workers.map((w) => w.total));
                      return Number(ctx.dataset.data[ctx.dataIndex]) / longest >= 0.05;
                    },
                  },
                  tooltip: { ...TOOLTIP_STYLE, mode: 'index', intersect: false, filter: (item) => Number(item.raw) > 0 },
                },
              }}
            />
          </div>
        </div>
      )}
    </DashboardCard>
  );
};
