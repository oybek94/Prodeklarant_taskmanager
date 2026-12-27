import React, { useMemo, useState } from 'react';
import type { PremiumStats } from '../../types/dashboard';
import { formatCount } from '../../lib/formatCount';
import { CardError, CardLoading, DashboardCard } from './DashboardCard';
import { buildHeatmap, dayLabel } from './heatmap';

interface DashboardActivityHeatmapProps {
  premiumStats: PremiumStats | null;
  error: boolean;
  onRetry: () => void;
}

const WEEKDAYS = ['Du', 'Se', 'Cho', 'Pa', 'Ju', 'Sha', 'Yak'];
/** Pog'onalar index.css dagi --heat-* ranglaridan (kunduzgi va qorong'i rejim alohida) */
const level = (count: number) => (count === 0 ? 0 : count <= 3 ? 1 : count <= 8 ? 2 : count <= 15 ? 3 : 4);
const LEVELS = ["Ish yo'q", '1–3 ta', '4–8 ta', '9–15 ta', '16 tadan ko‘p'];

export const DashboardActivityHeatmap: React.FC<DashboardActivityHeatmapProps> = ({ premiumStats, error, onRetry }) => {
  const [now] = useState(() => Date.now());
  const map = useMemo(() => (premiumStats ? buildHeatmap(premiumStats.githubActivity ?? [], now) : null), [premiumStats, now]);
  const summary = map && `Jami ${formatCount(map.total)} ta ish${map.busiest ? `, eng ko'pi ${dayLabel(map.busiest.date)}: ${map.busiest.count} ta` : ''}`;

  return (
    <DashboardCard title="Umumiy faollik" subtitle="Kuniga nechta yangi ish ochilgan · so'nggi 6 oy" icon="solar:calendar-bold-duotone">
      {error && !map ? (
        <CardError onRetry={onRetry} />
      ) : !map ? (
        <CardLoading />
      ) : (
        <div className="flex flex-1 flex-col justify-between gap-4">
          <div
            role="img"
            aria-label={`So'nggi 6 oy. ${summary}`}
            className="grid gap-[3px] text-[11px] text-gray-500 dark:text-gray-400 sm:gap-1"
            style={{ gridTemplateColumns: `auto repeat(${map.weeks.length}, minmax(0, 1fr))` }}
          >
            {map.months.map(({ label, column }) => (
              <span key={column} className="whitespace-nowrap leading-4" style={{ gridRow: 1, gridColumn: `${column + 2} / span 1`, width: 0 }}>{label}</span>
            ))}
            {WEEKDAYS.map((day, row) => (row % 2 === 0 ? (
              <span key={day} className="flex items-center pr-1.5 leading-none" style={{ gridRow: row + 2, gridColumn: 1 }}>{day}</span>
            ) : null))}
            {map.weeks.map((week, column) => week.map((day, row) => (
              <span
                key={day.date}
                title={`${dayLabel(day.date)}: ${day.count} ta ish`}
                className="aspect-square w-full rounded-[3px]"
                style={{ gridRow: row + 2, gridColumn: column + 2, backgroundColor: `var(--heat-${level(day.count)})` }}
              />
            )))}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-xs text-gray-600 dark:text-gray-300">
            <span className="font-medium">{summary}</span>
            <span className="flex items-center gap-1.5" aria-hidden="true">
              Kam
              {LEVELS.map((title, index) => (
                <span key={title} title={title} className="h-3.5 w-3.5 rounded-[3px]" style={{ backgroundColor: `var(--heat-${index})` }} />
              ))}
              Ko'p
            </span>
          </div>
        </div>
      )}
    </DashboardCard>
  );
};
