import React from 'react';
import { Doughnut } from 'react-chartjs-2';
import type { DashboardStats, CompletedSummary } from '../../types/dashboard';
import { useTheme } from '../../contexts/ThemeContext';
import { formatCount } from '../../lib/formatCount';
import { CardError, CardLoading, DashboardCard } from './DashboardCard';
import { percentOf } from './chartSetup';

interface DashboardYearlyGoalProps {
  stats: DashboardStats | null;
  completedSummary: CompletedSummary | null;
  error: boolean;
  onRetry: () => void;
}

export const DashboardYearlyGoal: React.FC<DashboardYearlyGoalProps> = ({ stats, completedSummary, error, onRetry }) => {
  const isDark = useTheme().theme === 'dark';
  const target = stats?.yearlyGoalTarget;
  const count = completedSummary?.year.count;
  const ready = target !== undefined && count !== undefined;
  const filled = ready ? Math.min(100, (count / target) * 100) : 0;
  const percent = ready ? percentOf(count, target) : '';

  return (
    <DashboardCard title="Yillik maqsad" subtitle={`${new Date().getFullYear()}-yil · kelgan invoyslar soni`} icon="solar:target-bold-duotone">
      {ready ? (
        <div className="flex flex-1 flex-col justify-center gap-5">
          <div className="relative mx-auto h-[150px] w-full max-w-[280px]">
            <Doughnut
              aria-label={`Yillik maqsad: ${formatCount(target)} tadan ${formatCount(count)} tasi, ${percent}%`}
              data={{
                datasets: [{
                  data: [filled, 100 - filled],
                  backgroundColor: [isDark ? '#6ea3cb' : '#3A6EA5', isDark ? '#333333' : '#EBEBEB'],
                  borderWidth: 0,
                }],
              }}
              options={{
                responsive: true,
                maintainAspectRatio: false,
                rotation: -90,
                circumference: 180,
                cutout: '80%',
                events: [],
                plugins: { legend: { display: false }, tooltip: { enabled: false }, datalabels: { display: false } },
              }}
            />
            <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col items-center">
              <span className="text-3xl font-bold leading-none tabular-nums text-gray-900 dark:text-white">{percent}%</span>
            </div>
          </div>
          <dl className="m-0 flex flex-col divide-y divide-gray-200 text-sm dark:divide-white/10">
            {[
              ['Kelgan invoyslar', count],
              ['Maqsad', target],
              ...(count >= target ? [['Maqsaddan ortiq', count - target]] : [['Qoldi', target - count]]),
            ].map(([label, value]) => (
              <div key={label} className="flex items-baseline justify-between py-2.5">
                <dt className="text-gray-600 dark:text-gray-300">{label}</dt>
                <dd className="m-0 text-base font-semibold tabular-nums text-gray-900 dark:text-white">{formatCount(Number(value))}</dd>
              </div>
            ))}
          </dl>
        </div>
      ) : error ? (
        <CardError onRetry={onRetry} />
      ) : (
        <CardLoading />
      )}
    </DashboardCard>
  );
};
