import React from 'react';
import type { PremiumStats } from '../../types/dashboard';
import { CardEmpty, CardError, CardLoading, DashboardCard } from './DashboardCard';

interface DashboardProcessTimesProps {
  premiumStats: PremiumStats | null;
  error: boolean;
  onRetry: () => void;
}

const formatDuration = (minutes: number) => {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return `${rest} daq`;
  return rest === 0 ? `${hours} soat` : `${hours} soat ${rest} daq`;
};

export const DashboardProcessTimes: React.FC<DashboardProcessTimesProps> = ({ premiumStats, error, onRetry }) => {
  const stages = premiumStats?.processTimes ?? [];
  const average = premiumStats?.averageTaskTotalMinutes ?? 0;
  const longest = Math.max(...stages.map((s) => s.averageMinutes), 1);

  return (
    <DashboardCard title="Jarayonga sarflangan vaqt" subtitle="O'rtacha · so'nggi 7 kun" icon="solar:clock-circle-bold-duotone">
      {error && !premiumStats ? (
        <CardError onRetry={onRetry} />
      ) : !premiumStats ? (
        <CardLoading />
      ) : stages.length === 0 ? (
        <CardEmpty icon="solar:clock-circle-bold-duotone">So'nggi 7 kunda tugagan bosqich yo'q</CardEmpty>
      ) : (
        <>
          {average > 0 && (
            <div className="flex items-baseline justify-between gap-3 rounded-xl bg-gray-50 px-3.5 py-3 dark:bg-gray-700">
              <span className="text-sm text-gray-600 dark:text-gray-300">Bitta ishga o'rtacha</span>
              <span className="whitespace-nowrap text-lg font-bold tabular-nums text-gray-900 dark:text-white">{formatDuration(average)}</span>
            </div>
          )}
          <ul className="m-0 flex list-none flex-col gap-3 p-0">
            {stages.map((stage) => (
              <li key={stage.name}>
                <div className="flex items-baseline justify-between gap-3 text-sm">
                  <span className="min-w-0 truncate text-gray-700 dark:text-gray-200">{stage.name}</span>
                  <span className="whitespace-nowrap font-semibold tabular-nums text-gray-900 dark:text-white">{formatDuration(stage.averageMinutes)}</span>
                </div>
                <div aria-hidden="true" className="mt-1 h-1.5 overflow-hidden rounded-full bg-gray-100 dark:bg-gray-700">
                  <div className="h-full rounded-full bg-indigo-500" style={{ width: `${(stage.averageMinutes / longest) * 100}%` }} />
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </DashboardCard>
  );
};
