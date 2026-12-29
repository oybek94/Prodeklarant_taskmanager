import { useMemo, useState } from 'react';
import { MUTED } from '../common/ui';
import { usePicked } from '../common/usePicked';
import { earningBars, money, type Bar, type DayEarning } from './profileText';

const STEP: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowDown: -1, ArrowUp: 1 };
const barText = ({ label, amountUzs }: Bar) => `${label}: ${amountUzs > 0 ? money(amountUzs) : "pul ishlanmagan"}`;

/** Ishlangan pul kunlar (uzun davrda oylar) bo'yicha. Ustun bosilsa yoki ustiga borilsa, summasi yozuv bo'lib chiqadi */
export function EarningsChart({ days, since }: { days: DayEarning[]; since: string }) {
  const { unit, bars } = useMemo(() => earningBars(days, since), [days, since]);
  const { index, slider } = usePicked(bars.map(({ key }) => key), STEP);
  const [hovered, setHovered] = useState<string | null>(null);
  if (bars.length < 2) return null; // bitta ustun yuqoridagi raqamning o'zi

  const top = bars.reduce((best, bar) => (bar.amountUzs > best.amountUzs ? bar : best));
  const shown = bars.find(({ key }) => key === hovered) ?? bars[index];
  const summary = `Eng ko'pi ${barText(top)}`;
  // Oxirgi ustun (bugun) doim yoziladi, qolganlari orasi ochiq qolsin
  const every = bars.length > 12 ? 5 : 1;

  return (
    <figure className="m-0 mt-5">
      <figcaption className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 text-sm">
        <span className="font-semibold">Ishlangan pul, {unit === 'kun' ? 'kunlar' : 'oylar'} bo'yicha</span>
        <span className={`tabular-nums ${shown ? 'font-medium' : MUTED}`}>{shown ? barText(shown) : summary}</span>
      </figcaption>
      <div
        {...slider}
        aria-label={unit === 'kun' ? 'Kun' : 'Oy'}
        aria-valuetext={index < 0 ? summary : barText(bars[index])}
        onPointerLeave={() => setHovered(null)}
        className="mt-3 flex cursor-pointer rounded"
      >
        {bars.map((bar, i) => (
          <div key={bar.key} data-key={bar.key} onPointerEnter={(e) => { if (e.pointerType === 'mouse') setHovered(bar.key); }} className="min-w-0 flex-1">
            <div className="flex h-28 items-end justify-center border-b border-[#D5D9E0] px-px dark:border-gray-600">
              <div
                className={`w-full max-w-6 rounded-t bg-indigo-600 transition-opacity dark:bg-[#8FBFEA] ${shown && shown.key !== bar.key ? 'opacity-40' : ''}`}
                style={{ height: bar.amountUzs > 0 ? `max(2px, ${(bar.amountUzs / top.amountUzs) * 100}%)` : 0 }}
              />
            </div>
            <span className={`mt-1 flex justify-center text-[11px] leading-4 whitespace-nowrap tabular-nums ${MUTED}`}>{(bars.length - 1 - i) % every === 0 ? bar.tick : ' '}</span>
          </div>
        ))}
      </div>
    </figure>
  );
}
