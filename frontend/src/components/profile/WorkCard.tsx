import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { formatCount } from '../../lib/formatCount';
import { ResourceCard } from '../common/ResourceCard';
import { LINK, MUTED } from '../common/ui';
import { useResource } from '../common/useResource';
import { EarningsChart } from './EarningsChart';
import { RecordsWindow } from './RecordsWindow';
import { dateText, joined, money, PERIODS, rangeText, type DoneStage, type Earning, type Period, type Work, type WorkError, type WorkRow } from './profileText';

const REWARD = 'Topshiriq mukofoti';

function Stat({ label, value, hint, onOpen }: { label: string; value: string; hint?: string; onOpen?: () => void }) {
  const body = (
    <>
      <span className={`block text-[13px] ${onOpen ? `font-medium underline decoration-1 underline-offset-2 ${LINK}` : MUTED}`}>{label}</span>
      <span className="mt-0.5 block text-xl leading-7 font-bold tracking-tight tabular-nums">{value}</span>
      {hint && <span className={`block text-[13px] tabular-nums ${MUTED}`}>{hint}</span>}
    </>
  );
  const shape = 'min-w-0 rounded-xl bg-[#F4F6F9] px-3.5 py-3 text-left dark:bg-gray-900';
  return onOpen
    ? <button type="button" onClick={onOpen} className={`${shape} transition-colors hover:bg-[#E9EDF2] dark:hover:bg-gray-700`}>{body}</button>
    : <div className={shape}>{body}</div>;
}

const CELL = 'py-2.5 align-top';

function StageTable({ rows, earnedUzs }: { rows: WorkRow[]; earnedUzs: number }) {
  const wide = 'max-sm:hidden';
  return (
    <>
      <table className="mt-5 w-full border-collapse text-sm">
        <caption className="sr-only">Bosqichlar bo'yicha</caption>
        <thead className={`border-b border-[#E3E6EB] text-xs dark:border-gray-700 ${MUTED}`}>
          <tr>
            <th scope="col" className="pb-2 text-left font-semibold">Bosqich</th>
            <th scope="col" className={`pb-2 pl-4 text-right font-semibold ${wide}`}>Hozirgi narxi</th>
            <th scope="col" className="pb-2 pl-4 text-right font-semibold">Soni</th>
            <th scope="col" className="pb-2 pl-4 text-right font-semibold">Ishlangan</th>
            <th scope="col" className={`w-[26%] pb-2 pl-6 text-left font-semibold ${wide}`}>Ulushi</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#E3E6EB] dark:divide-gray-700">
          {rows.map((row) => {
            const share = earnedUzs > 0 ? Math.round((row.earnedUzs / earnedUzs) * 100) : 0;
            return (
              <tr key={row.stage ?? REWARD}>
                <th scope="row" className={`${CELL} text-left font-medium [overflow-wrap:anywhere]`}>{row.stage ?? REWARD}</th>
                <td className={`${CELL} pl-4 text-right whitespace-nowrap tabular-nums ${wide} ${MUTED}`}>{row.priceUzs === null ? '—' : money(row.priceUzs)}</td>
                <td className={`${CELL} pl-4 text-right tabular-nums`}>{formatCount(row.count)}</td>
                <td className={`${CELL} pl-4 text-right font-semibold whitespace-nowrap tabular-nums`}>{money(row.earnedUzs)}</td>
                <td className={`${CELL} pl-6 ${wide}`}>
                  <span className="flex items-center gap-2.5">
                    <span aria-hidden="true" className="h-2 flex-1 overflow-hidden rounded-full bg-[#E9EDF2] dark:bg-gray-700"><span className="block h-full rounded-full bg-indigo-600 dark:bg-[#8FBFEA]" style={{ width: `${share}%` }} /></span>
                    <span className={`w-9 shrink-0 text-right text-[13px] tabular-nums ${MUTED}`}>{share}%</span>
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className={`m-0 mt-3 text-[13px] ${MUTED}`}>Ishlangan pul bosqich tugagan kundagi narxda. O'z mijozining ishi uchun bosqich haqi o'rniga mijoz bonusi beriladi.</p>
    </>
  );
}

function PeriodSwitch({ value, onChange }: { value: Period; onChange: (slug: string) => void }) {
  return (
    <div role="group" aria-label="Bajarilgan ish davri" className="flex gap-1 rounded-2xl bg-[#E9EDF2] p-1 sm:self-start dark:bg-gray-900">
      {PERIODS.map((period) => (
        <button
          key={period.value}
          type="button"
          aria-pressed={period.value === value}
          onClick={() => onChange(period.slug)}
          className={`h-11 min-w-0 flex-1 rounded-xl px-1 text-sm font-semibold transition-colors sm:min-w-24 ${period.value === value
            ? 'bg-white text-[#004E98] shadow-sm dark:bg-gray-700 dark:text-[#A9CEF5]'
            : `${MUTED} hover:text-[#151A22] dark:hover:text-gray-100`}`}
        >
          {period.label}
        </button>
      ))}
    </div>
  );
}

function StagesWindow({ workerId, period, onClose }: { workerId: number; period: (typeof PERIODS)[number]; onClose: () => void }) {
  const resource = useResource<DoneStage[]>(`/workers/${workerId}/stages?period=${period.value}`);
  return (
    <RecordsWindow
      title={`Tugatilgan bosqichlar: ${period.title}`}
      icon="solar:checklist-bold-duotone"
      resource={resource}
      toItem={(s) => ({ key: s.id, title: s.title, meta: joined(s.stage, dateText(s.date)) })}
      empty="Bu davrda tugatilgan bosqich yo'q."
      onClose={onClose}
    />
  );
}

function EarningsWindow({ workerId, period, onClose }: { workerId: number; period: (typeof PERIODS)[number]; onClose: () => void }) {
  const resource = useResource<Earning[]>(`/workers/${workerId}/earnings?period=${period.value}`);
  return (
    <RecordsWindow
      title={`Ishlangan pul: ${period.title}`}
      icon="solar:money-bag-bold-duotone"
      resource={resource}
      toItem={(e) => ({ key: e.key, title: e.title, meta: joined(e.stage ?? REWARD, dateText(e.date)), amount: money(e.amountUzs) })}
      total={(list) => `jami ${money(list.reduce((sum, e) => sum + e.amountUzs, 0))}`}
      empty="Bu davrda ishlangan pul yo'q."
      onClose={onClose}
    />
  );
}

/** Tanlangan davrdagi ish. Davr manzilda turadi (?davr=hafta): sahifa yangilansa ham saqlanadi */
export function WorkCard({ workerId }: { workerId: number }) {
  const [params, setParams] = useSearchParams();
  const period = PERIODS.find(({ slug }) => slug === params.get('davr')) ?? PERIODS[PERIODS.length - 1];
  const resource = useResource<Work>(`/workers/${workerId}/work?period=${period.value}`);
  const [open, setOpen] = useState<'stages' | 'earnings' | 'errors' | null>(null);
  const close = () => setOpen(null);
  const fines = (list: WorkError[]) => money(list.reduce((sum, e) => sum + e.amountUzs, 0));

  return (
    <>
      <PeriodSwitch value={period.value} onChange={(slug) => setParams({ davr: slug }, { replace: true })} />
      <ResourceCard title="Bajarilgan ish" hint={resource.data && resource.status === 'ready' ? rangeText(resource.data.since) : period.title} resource={resource}>
        {({ since, tasks, stages, earnedUzs, rows, days, errors }) => (
          <>
            <div className="grid grid-cols-2 gap-2.5 xl:grid-cols-4">
              <Stat label="Vazifalar" value={formatCount(tasks)} />
              <Stat label="Bosqichlar" value={formatCount(stages)} onOpen={stages > 0 ? () => setOpen('stages') : undefined} />
              <Stat label="Ishlangan" value={money(earnedUzs)} onOpen={earnedUzs > 0 ? () => setOpen('earnings') : undefined} />
              <Stat label="Xatolar" value={`${errors.length} ta`} hint={errors.length > 0 ? fines(errors) : undefined} onOpen={errors.length > 0 ? () => setOpen('errors') : undefined} />
            </div>
            {earnedUzs > 0 && <EarningsChart key={since} days={days} since={since} />}
            {rows.length > 0 ? <StageTable rows={rows} earnedUzs={earnedUzs} /> : <p className={`m-0 mt-5 text-sm ${MUTED}`}>Bu davrda tugatilgan bosqich yo'q.</p>}
          </>
        )}
      </ResourceCard>
      {open === 'stages' && <StagesWindow workerId={workerId} period={period} onClose={close} />}
      {open === 'earnings' && <EarningsWindow workerId={workerId} period={period} onClose={close} />}
      {open === 'errors' && (
        <RecordsWindow
          title={`Xatolar: ${period.title}`}
          icon="solar:danger-triangle-bold-duotone"
          resource={{ ...resource, data: resource.data?.errors }}
          toItem={(e) => ({ key: e.id, title: e.title, meta: joined(e.stage, dateText(e.date)), note: e.comment, amount: money(e.amountUzs) })}
          total={(list) => `jarima ${fines(list)}`}
          empty="Bu davrda xato yozilmagan."
          onClose={close}
        />
      )}
    </>
  );
}
