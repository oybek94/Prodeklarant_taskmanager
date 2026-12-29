import { useMemo, useState, type KeyboardEvent, type MouseEvent } from 'react';
import { formatCount } from '../../lib/formatCount';
import { buildHeatmap, dayLabel, type HeatmapDay } from './heatmap';

const WEEKDAYS = ['Du', 'Se', 'Cho', 'Pa', 'Ju', 'Sha', 'Yak'];
/** Pog'onalar index.css dagi --heat-* ranglaridan (kunduzgi va qorong'i rejim alohida) */
const level = (count: number) => (count === 0 ? 0 : count <= 3 ? 1 : count <= 8 ? 2 : count <= 15 ? 3 : 4);
const LEVELS = ["Ish yo'q", '1–3 ta', '4–8 ta', '9–15 ta', '16 tadan ko‘p'];
const STEP: Record<string, number> = { ArrowLeft: -7, ArrowRight: 7, ArrowUp: -1, ArrowDown: 1 };

/** So'nggi 6 oy kunlar bo'yicha. Kun bosilsa yoki strelka bilan tanlansa, soni pastda yozuv bo'lib chiqadi: rangning o'zi yetarli emas */
export function ActivityMap({ activity, unit }: {
  activity: HeatmapDay[];
  /** Nima sanalgani: "ish", "bosqich" */
  unit: string;
}) {
  const [now] = useState(() => Date.now());
  const [chosen, setChosen] = useState<string | null>(null);
  const map = useMemo(() => buildHeatmap(activity, now), [activity, now]);
  const days = useMemo(() => map.weeks.flat(), [map]);
  const index = chosen ? days.findIndex(({ date }) => date === chosen) : -1;
  const dayText = ({ date, count }: HeatmapDay) => `${dayLabel(date)}: ${count === 0 ? "ish yo'q" : `${count} ta ${unit}`}`;
  const summary = `Jami ${formatCount(map.total)} ta ${unit}${map.busiest ? `, eng ko'pi ${dayLabel(map.busiest.date)}: ${map.busiest.count} ta` : ''}`;

  const move = (event: KeyboardEvent) => {
    const last = days.length - 1;
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? last : event.key in STEP ? (index < 0 ? last : index + STEP[event.key]) : null;
    if (next === null) return;
    event.preventDefault();
    if (next >= 0 && next <= last) setChosen(days[next].date);
  };
  const pick = (event: MouseEvent) => {
    const { date } = (event.target as HTMLElement).dataset;
    if (date) setChosen(date === chosen ? null : date);
  };

  return (
    <div className="flex flex-1 flex-col justify-between gap-4">
      <div
        role="slider"
        tabIndex={0}
        aria-label="Kun"
        aria-valuemin={1}
        aria-valuemax={days.length}
        aria-valuenow={(index < 0 ? days.length - 1 : index) + 1}
        aria-valuetext={index < 0 ? `So'nggi 6 oy. ${summary}` : dayText(days[index])}
        onKeyDown={move}
        onClick={pick}
        className="grid cursor-pointer gap-[3px] rounded text-[11px] text-gray-500 dark:text-gray-400 sm:gap-1"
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
            data-date={day.date}
            title={dayText(day)}
            className={`aspect-square w-full rounded-[3px] ${day.date === chosen ? 'ring-2 ring-[#151A22] dark:ring-white' : ''}`}
            style={{ gridRow: row + 2, gridColumn: column + 2, backgroundColor: `var(--heat-${level(day.count)})` }}
          />
        )))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-xs text-gray-600 dark:text-gray-300">
        <span className="font-medium">{index < 0 ? summary : dayText(days[index])}</span>
        <span className="flex items-center gap-1.5" aria-hidden="true">
          Kam
          {LEVELS.map((title, i) => (
            <span key={title} title={title} className="h-3.5 w-3.5 rounded-[3px]" style={{ backgroundColor: `var(--heat-${i})` }} />
          ))}
          Ko'p
        </span>
      </div>
    </div>
  );
}
