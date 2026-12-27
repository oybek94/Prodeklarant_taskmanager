import React from 'react';
import { Doughnut } from 'react-chartjs-2';
import type { DashboardStats } from '../../types/dashboard';
import { formatCount } from '../../lib/formatCount';
import { CardEmpty, CardError, CardLoading, DashboardCard } from './DashboardCard';
import { TOOLTIP_STYLE, percentOf } from './chartSetup';

const BRANCH_COLORS = ['#4f46e5', '#ec4899', '#f59e0b', '#10b981', '#06b6d4', '#ef4444', '#8b5cf6', '#84cc16'];

interface DashboardBranchChartProps {
  stats: DashboardStats | null;
  error: boolean;
  onRetry: () => void;
}

export const DashboardBranchChart: React.FC<DashboardBranchChartProps> = ({ stats, error, onRetry }) => {
  const branches = (stats?.tasksByBranch ?? []).filter((b) => b.count > 0).sort((a, b) => b.count - a.count);
  const total = branches.reduce((sum, b) => sum + b.count, 0);
  const color = (index: number) => BRANCH_COLORS[index % BRANCH_COLORS.length];

  return (
    <DashboardCard title="Filiallar ulushi" subtitle="Barcha davr · tugagan va ochiq ishlar" icon="solar:pie-chart-2-bold-duotone">
      {error && !stats ? (
        <CardError onRetry={onRetry} />
      ) : !stats ? (
        <CardLoading />
      ) : branches.length === 0 ? (
        <CardEmpty icon="solar:buildings-2-bold-duotone">Hali ish ochilmagan</CardEmpty>
      ) : (
        <div className="flex flex-1 flex-col justify-between gap-4">
          <div className="relative mx-auto aspect-square w-full max-w-[210px]">
            <Doughnut
              aria-label={`Filiallar ulushi, jami ${formatCount(total)} ta ish: ${branches.map((b) => `${b.branchName} ${b.count} ta`).join(', ')}`}
              data={{
                labels: branches.map((b) => b.branchName),
                datasets: [{ data: branches.map((b) => b.count), backgroundColor: branches.map((_, i) => color(i)), borderWidth: 0, hoverOffset: 6 }],
              }}
              options={{
                responsive: true,
                maintainAspectRatio: false,
                cutout: '75%',
                plugins: {
                  legend: { display: false },
                  datalabels: { display: false },
                  tooltip: { ...TOOLTIP_STYLE, callbacks: { label: (ctx) => ` ${ctx.parsed} ta (${percentOf(ctx.parsed, total)}%)` } },
                },
              }}
            />
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-xs text-gray-500 dark:text-gray-400">Jami ish</span>
              <span className="text-2xl font-bold leading-tight tabular-nums text-gray-900 dark:text-white">{formatCount(total)}</span>
            </div>
          </div>
          <ul className="m-0 flex list-none flex-col gap-1.5 p-0 text-sm">
            {branches.map((branch, index) => (
              <li key={branch.branchId ?? branch.branchName} className="flex items-center gap-2">
                <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: color(index) }} />
                <span className="min-w-0 flex-1 truncate text-gray-700 dark:text-gray-200">{branch.branchName}</span>
                <span className="font-semibold tabular-nums text-gray-900 dark:text-white">{formatCount(branch.count)}</span>
                <span className="w-12 text-right text-xs tabular-nums text-gray-500 dark:text-gray-400">{percentOf(branch.count, total)}%</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </DashboardCard>
  );
};
