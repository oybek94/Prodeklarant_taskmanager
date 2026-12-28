import { useMemo, useState } from 'react';
import { Icon } from '@iconify/react';
import { formatDateOnly } from '../../utils/dateFormatting';
import { CARD, LINK, MUTED, choice } from '../common/ui';
import { StatusPill } from '../invoices/helpers';
import type { ClientTask } from './clientTypes';

interface ClientTasksTabProps {
  tasks: ClientTask[];
  onOpenTask: (taskId: number) => void;
}

const PAGE_SIZE = 20;
const branchOf = (task: ClientTask) => task.branch?.name || 'Filialsiz';

const MONTHS = ['yan', 'fev', 'mar', 'apr', 'may', 'iyun', 'iyul', 'avg', 'sen', 'okt', 'noy', 'dek'];
/** Yil va oy bitta son: 2026-dekabr = 2026 * 12 + 11 */
const monthOf = (iso: string) => { const date = new Date(iso); return date.getFullYear() * 12 + date.getMonth(); };
const monthLabel = (month: number) => `${MONTHS[month % 12]} ${Math.floor(month / 12)}`;

export default function ClientTasksTab({ tasks, onOpenTask }: ClientTasksTabProps) {
  const [month, setMonth] = useState<number | null>(null);
  const [branch, setBranch] = useState<string | null>(null);
  const [visible, setVisible] = useState(PAGE_SIZE);

  // Grafik tanlangan filialni, filiallar tanlangan oyni hisobga oladi: hamma son ro'yxat bilan mos chiqadi
  const inBranch = useMemo(() => tasks.filter((task) => !branch || branchOf(task) === branch), [tasks, branch]);
  const inMonth = useMemo(() => tasks.filter((task) => month === null || monthOf(task.createdAt) === month), [tasks, month]);
  const filtered = useMemo(() => inBranch.filter((task) => month === null || monthOf(task.createdAt) === month), [inBranch, month]);
  const branches = useMemo(() => {
    const counts = new Map<string, number>();
    for (const task of tasks) counts.set(branchOf(task), 0);
    for (const task of inMonth) counts.set(branchOf(task), counts.get(branchOf(task))! + 1);
    return [...counts].sort((a, b) => b[1] - a[1]);
  }, [tasks, inMonth]);

  const filter = (nextMonth: number | null, nextBranch: string | null) => {
    setMonth(nextMonth);
    setBranch(nextBranch);
    setVisible(PAGE_SIZE);
  };

  if (tasks.length === 0) {
    return (
      <div className="flex flex-col items-center gap-1.5 px-4 py-14 text-center">
        <Icon icon="solar:inbox-bold-duotone" className={`h-10 w-10 ${MUTED}`} aria-hidden="true" />
        <p className="m-0 text-[15px] font-semibold">Hali ish yo'q</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <MonthlyChart tasks={inBranch} branch={branch} selected={month} onSelect={(next) => filter(next, branch)} />

      {branches.length > 1 && (
        <div role="group" aria-label="Filial" className="flex flex-wrap gap-2">
          <button type="button" aria-pressed={branch === null} onClick={() => filter(month, null)} className={choice(branch === null)}>Barchasi <span className="font-normal tabular-nums">{inMonth.length}</span></button>
          {branches.map(([name, count]) => (
            <button key={name} type="button" aria-pressed={branch === name} onClick={() => filter(month, name)} className={choice(branch === name)}>{name} <span className="font-normal tabular-nums">{count}</span></button>
          ))}
        </div>
      )}

      <section className="overflow-hidden rounded-2xl border border-[#E3E6EB] bg-white dark:border-gray-700 dark:bg-gray-800">
        <div className="flex min-h-11 items-center justify-between gap-3 border-b border-[#E3E6EB] px-4 text-sm dark:border-gray-700">
          <span>{month !== null && `${monthLabel(month)}: `}<strong className="tabular-nums">{filtered.length}</strong> ta ish</span>
          {(month !== null || branch) && <button type="button" onClick={() => filter(null, null)} className={`h-11 font-semibold ${LINK}`}>Filtrni tozalash</button>}
        </div>
        {filtered.length === 0 ? <p className={`m-0 py-10 text-center text-sm ${MUTED}`}>Tanlangan filtr bo'yicha ish yo'q</p> : (
          <ul className="m-0 list-none divide-y divide-[#E3E6EB] p-0 dark:divide-gray-700">
            {filtered.slice(0, visible).map((task) => (
              <li key={task.id}>
                <button type="button" onClick={() => onOpenTask(task.id)} className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-[#F4F6F9] dark:hover:bg-gray-700">
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold [overflow-wrap:anywhere]">{task.title || `Ish №${task.id}`}</span>
                    <span className={`mt-0.5 block text-[13px] tabular-nums ${MUTED}`}>№{task.id}, {branchOf(task)}, {formatDateOnly(task.createdAt)}{task.hasPsr && ', PSR'}</span>
                  </span>
                  <StatusPill status={task.status} />
                </button>
              </li>
            ))}
          </ul>
        )}
        {filtered.length > visible && (
          <button type="button" onClick={() => setVisible((n) => n + PAGE_SIZE)} className={`h-11 w-full border-t border-[#E3E6EB] text-sm font-semibold transition-colors hover:bg-[#F4F6F9] dark:border-gray-700 dark:hover:bg-gray-700 ${LINK}`}>
            Yana ko'rsatish ({filtered.length - visible} ta qoldi)
          </button>
        )}
      </section>
    </div>
  );
}

function MonthlyChart({ tasks, branch, selected, onSelect }: { tasks: ClientTask[]; branch: string | null; selected: number | null; onSelect: (month: number | null) => void }) {
  const last = monthOf(new Date().toISOString());
  const counts = new Map<number, number>();
  for (const { createdAt } of tasks) counts.set(monthOf(createdAt), (counts.get(monthOf(createdAt)) ?? 0) + 1);
  const months = Array.from({ length: 12 }, (_, i) => ({ month: last - 11 + i, count: counts.get(last - 11 + i) ?? 0 }));
  const max = Math.max(...months.map(({ count }) => count), 1);
  const total = months.reduce((sum, { count }) => sum + count, 0);
  return (
    <section className={CARD}>
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-3">
        <h3 className="m-0 text-[15px] font-bold">Oxirgi 12 oy{branch && `, ${branch}`}</h3>
        <span className={`text-[13px] ${MUTED}`}>{total} ta ish. Oyni bossangiz, ro'yxat o'sha oyniki bo'ladi.</span>
      </div>
      <div className="flex items-stretch">
        {months.map(({ month, count }) => {
          const active = selected === month;
          return (
            <button
              key={month}
              type="button"
              disabled={count === 0 && !active}
              aria-pressed={active}
              aria-label={`${monthLabel(month)}: ${count} ta ish`}
              onClick={() => onSelect(active ? null : month)}
              className="group flex min-w-0 flex-1 flex-col items-center px-[3px] disabled:cursor-default"
            >
              <span className="flex h-28 w-full flex-col items-center justify-end">
                {count > 0 && <span className={`mb-0.5 text-[11px] tabular-nums ${active ? 'font-bold' : MUTED}`}>{count}</span>}
                <span
                  className={`w-full rounded-t-md transition-colors ${active ? 'bg-[#004E98] dark:bg-[#A9CEF5]' : 'bg-[#5B8FC2] group-enabled:group-hover:bg-[#2F6FAE] dark:bg-[#4A80B5] dark:group-enabled:group-hover:bg-[#6FA3D4]'}`}
                  style={{ height: `${(count / max) * 80}%`, minHeight: count > 0 ? 3 : 1 }}
                />
              </span>
              <span className={`mt-1.5 text-center text-[11px] ${active ? 'font-bold' : MUTED}`}>{MONTHS[month % 12]}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
