import type { ReactNode } from 'react';
import { Icon } from '@iconify/react';
import { Link, useNavigate } from 'react-router-dom';
import { DANGER, ICON_BUTTON, LINK, MUTED } from '../common/ui';
import { money } from '../profile/profileText';
import { OnlineMark } from './OnlineMark';
import { initials, ROLE_META, roleLabel } from './roles';
import { branchLabel, type WorkerRow, type WorkerSort } from './workerList';

const CELL = 'py-3 pr-4 align-middle';

function Left({ left, salaryCurrency }: WorkerRow) {
  if (left === null) return <span className={`font-medium ${DANGER}`}>Hisoblanmadi</span>;
  if (left < 0) return <><span className={`block text-[13px] ${MUTED}`}>Ortiqcha to'langan</span><span className="font-medium">{money(-left, salaryCurrency)}</span></>;
  return <span className={left > 0 ? 'text-[15px] font-bold' : MUTED}>{money(left, salaryCurrency)}</span>;
}

interface Props {
  workers: WorkerRow[];
  sort: WorkerSort;
  onSort: (sort: WorkerSort) => void;
  /** Xodim onlaynmi; ulanish hali kelmagan bo'lsa null (hech narsa yozilmaydi) */
  onlineIds: ReadonlySet<number> | null;
  /** O'z qatorida arxivlash yo'q: admin o'zini yopib qo'ymasin */
  ownId?: number;
  onEdit: (worker: WorkerRow) => void;
  onArchive: (worker: WorkerRow, active: boolean) => void;
  onDelete: (worker: WorkerRow) => void;
}

/** Bitta jadval hamma ekranda: telefonda filial va qolgan haq ism ostiga tushadi, yon tomonga surilmaydi */
export function WorkerTable({ workers, sort, onSort, onlineIds, ownId, onEdit, onArchive, onDelete }: Props) {
  const navigate = useNavigate();
  const [field, order] = sort.split('-');

  /** Birinchi bosishda foydalisi chiqadi: eng katta haq, lekin alifbo boshidan */
  const sortHead = (label: string, key: 'name' | 'left', right = false): ReactNode => {
    const active = field === key;
    const next: WorkerSort = active ? `${key}-${order === 'asc' ? 'desc' : 'asc'}` : key === 'name' ? 'name-asc' : 'left-desc';
    return (
      <th scope="col" aria-sort={active ? (order === 'asc' ? 'ascending' : 'descending') : undefined} className="p-0 pr-4">
        <button type="button" onClick={() => onSort(next)} className={`flex min-h-11 w-full items-center gap-1 font-semibold transition-colors hover:text-[#151A22] dark:hover:text-white ${right ? 'justify-end' : ''} ${active ? LINK : ''}`}>
          {label}
          <Icon icon={!active ? 'solar:sort-vertical-bold-duotone' : order === 'asc' ? 'solar:alt-arrow-up-bold-duotone' : 'solar:alt-arrow-down-bold-duotone'} className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        </button>
      </th>
    );
  };
  const action = (worker: WorkerRow, label: string, icon: string, onClick: () => void, tone = '') => (
    <button type="button" aria-label={`${label}: ${worker.name}`} title={label} onClick={onClick} className={`${ICON_BUTTON} ${tone}`}>
      <Icon icon={icon} className="h-[18px] w-[18px]" aria-hidden="true" />
    </button>
  );

  return (
    <table className="w-full border-collapse text-sm leading-5">
      <thead className={`border-b border-[#E3E6EB] text-xs dark:border-gray-700 max-sm:hidden ${MUTED}`}>
        <tr className="[&>th:first-child]:pl-4">
          {sortHead('Xodim', 'name')}
          <th scope="col" className="pr-4 text-left font-semibold">Filial</th>
          {sortHead('Qolgan haq', 'left', true)}
          <th scope="col" className="w-26"><span className="sr-only">Amallar</span></th>
        </tr>
      </thead>
      <tbody className="divide-y divide-[#E3E6EB] dark:divide-gray-700">
        {workers.map((worker) => (
          <tr
            key={worker.id}
            onClick={(e) => { if (!(e.target as HTMLElement).closest('a, button')) navigate(`/workers/${worker.id}`); }}
            className="cursor-pointer transition-colors hover:bg-[#F4F6F9] dark:hover:bg-gray-700"
          >
            <td className={`${CELL} pl-4`}>
              <div className="flex items-center gap-3.5 max-sm:items-start">
                <span aria-hidden="true" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] bg-[#E9EDF2] text-[15px] font-bold text-[#004E98] dark:bg-gray-700 dark:text-[#A9CEF5]">{initials(worker.name)}</span>
                <div className="min-w-0">
                  <Link to={`/workers/${worker.id}`} className="text-[15px] font-semibold [overflow-wrap:anywhere] text-[#151A22] hover:underline dark:text-gray-100">{worker.name}</Link>
                  <div className={`mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[13px] ${MUTED}`}>
                    <span className={`inline-flex h-6 items-center rounded-full px-2.5 text-xs font-semibold ${ROLE_META[worker.role]?.chip ?? 'bg-gray-100 text-gray-800'}`}>{roleLabel(worker.role)}</span>
                    {worker.active && onlineIds && <OnlineMark online={onlineIds.has(worker.id)} />}
                    {worker.phone && <span className="whitespace-nowrap tabular-nums">{worker.phone}</span>}
                  </div>
                  {worker.active && !worker.googleEmail && <p className="m-0 mt-1 text-[13px] font-medium text-amber-800 dark:text-amber-300">Tizimga kira olmaydi: Google pochtasi yozilmagan</p>}
                  <div className="mt-1.5 tabular-nums sm:hidden">
                    <p className={`m-0 text-[13px] ${MUTED}`}>{branchLabel(worker)}</p>
                    <p className="m-0 mt-0.5">{(worker.left ?? 0) >= 0 && <span className={`text-[13px] ${MUTED}`}>Qolgan haq </span>}<Left {...worker} /></p>
                  </div>
                </div>
              </div>
            </td>
            <td className={`${CELL} [overflow-wrap:anywhere] max-sm:hidden`}>{branchLabel(worker)}</td>
            <td className={`${CELL} text-right whitespace-nowrap tabular-nums max-sm:hidden`}><Left {...worker} /></td>
            <td className="w-26 py-2 pr-2 align-middle max-sm:align-top">
              <div className="flex justify-end">
                {worker.active ? (
                  <>
                    {action(worker, 'Tahrirlash', 'solar:pen-bold-duotone', () => onEdit(worker))}
                    {worker.id !== ownId && action(worker, 'Arxivlash', 'solar:archive-down-bold-duotone', () => onArchive(worker, false))}
                  </>
                ) : (
                  <>
                    {action(worker, 'Arxivdan qaytarish', 'solar:restart-bold-duotone', () => onArchive(worker, true))}
                    {action(worker, "O'chirish", 'solar:trash-bin-trash-bold-duotone', () => onDelete(worker), DANGER)}
                  </>
                )}
              </div>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
