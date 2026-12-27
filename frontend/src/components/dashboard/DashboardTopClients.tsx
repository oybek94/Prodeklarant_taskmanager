import React from 'react';
import { Pie } from 'react-chartjs-2';
import { useTheme } from '../../contexts/ThemeContext';
import type { PremiumStats } from '../../types/dashboard';
import { formatCount } from '../../lib/formatCount';
import { CardEmpty, CardError, CardLoading, DashboardCard } from './DashboardCard';
import { CLIENT_COLORS, ChartDataLabels, OTHER_COLOR, TOOLTIP_STYLE, chartTheme, percentOf, readableOn } from './chartSetup';

interface DashboardTopClientsProps {
  premiumStats: PremiumStats | null;
  error: boolean;
  onRetry: () => void;
}

export const DashboardTopClients: React.FC<DashboardTopClientsProps> = ({ premiumStats, error, onRetry }) => {
  // Kontekstdan — mavzu almashtirilganda diagramma ranglari ham yangilanadi
  const isDark = useTheme().theme === 'dark';
  const clients = (premiumStats?.topClients ?? []).filter((c) => c.count > 0);
  const total = clients.reduce((sum, c) => sum + c.count, 0);
  const colors = clients.map((c, index) => (c.clientId === null ? OTHER_COLOR : CLIENT_COLORS[index % CLIENT_COLORS.length]));

  return (
    <DashboardCard title="Eng faol mijozlar" subtitle="Barcha davr · ishlar soni" icon="solar:crown-bold-duotone">
      {error && !premiumStats ? (
        <CardError onRetry={onRetry} />
      ) : !premiumStats ? (
        <CardLoading />
      ) : clients.length === 0 ? (
        <CardEmpty icon="solar:crown-bold-duotone">Hali ish ochilmagan</CardEmpty>
      ) : (
        <div className="flex flex-1 flex-col justify-between gap-4">
          <div className="relative h-[220px] w-full">
            <Pie
              aria-label={`Eng faol mijozlar: ${clients.map((c) => `${c.name} ${c.count} ta`).join(', ')}`}
              plugins={[ChartDataLabels]}
              data={{
                labels: clients.map((c) => c.name),
                datasets: [{ data: clients.map((c) => c.count), backgroundColor: colors, borderColor: chartTheme(isDark).surface, borderWidth: 3, hoverOffset: 8 }],
              }}
              options={{
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                  legend: { display: false },
                  datalabels: {
                    color: (ctx) => readableOn(colors[ctx.dataIndex]),
                    font: { family: 'inherit', size: 12, weight: 700 },
                    // Kichik bo'laklarga yozuv sig'maydi
                    display: (ctx) => Number(ctx.dataset.data[ctx.dataIndex]) / total >= 0.06,
                  },
                  tooltip: { ...TOOLTIP_STYLE, callbacks: { label: (ctx) => ` ${ctx.parsed} ta ish (${percentOf(ctx.parsed, total)}%)` } },
                },
              }}
            />
          </div>
          <ul className="m-0 flex list-none flex-col gap-1.5 p-0 text-sm">
            {clients.map((client, index) => (
              <li key={client.clientId ?? 'other'} className="flex items-center gap-2">
                <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: colors[index] }} />
                <span title={client.name} className="min-w-0 flex-1 truncate text-gray-700 dark:text-gray-200">{client.name}</span>
                <span className="font-semibold tabular-nums text-gray-900 dark:text-white">{formatCount(client.count)}</span>
                <span className="w-12 text-right text-xs tabular-nums text-gray-500 dark:text-gray-400">{percentOf(client.count, total)}%</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </DashboardCard>
  );
};
