import type { ReactNode } from 'react';
import { Icon } from '@iconify/react';
import { Link } from 'react-router-dom';
import { formatAmount } from '../../utils/currencyFormatting';
import { LINK, MUTED } from '../common/ui';
import { dialNumber } from '../leads/leadCall';
import { DEBT_TONE, debtState } from './clientMoney';
import type { ClientRow } from './clientTypes';
import type { ClientSort, ClientSortField } from './clientView';
import OverCreditBadge from './OverCreditBadge';

interface Props extends ClientSort {
  clients: ClientRow[];
  showMoney: boolean;
  onSort: (sort: ClientSort) => void;
  /** Yon panelda ko'rsatilayotgan mijoz; panel sig'masa null */
  selectedId: number | null;
  /** Qator bosildi: panel bo'lsa — tanlanadi, bo'lmasa — mijoz oynasi ochiladi */
  onPick: (id: number) => void;
}

const CELL = 'px-4 py-3 align-top';
const NAME = 'text-left font-semibold [overflow-wrap:anywhere] text-[#151A22] hover:underline dark:text-gray-100';
/** Birinchi bosishda foydalisi chiqadi: eng katta summa, lekin alifbo boshidan */
const FIRST_ORDER: Record<ClientSortField, 'asc' | 'desc'> = { createdAt: 'desc', name: 'asc', price: 'desc', debt: 'desc' };

export default function ClientTable({ clients, showMoney, sortField, sortOrder, onSort, selectedId, onPick }: Props) {
  const head = (label: string, field?: ClientSortField, right = false): ReactNode => {
    const align = right ? 'justify-end text-right' : 'text-left';
    if (!field) return <th scope="col" className={`px-4 py-3 font-semibold ${align}`}>{label}</th>;
    const active = sortField === field;
    const next = active ? (sortOrder === 'asc' ? 'desc' : 'asc') : FIRST_ORDER[field];
    return (
      <th scope="col" aria-sort={active ? (sortOrder === 'asc' ? 'ascending' : 'descending') : undefined} className="p-0">
        <button type="button" onClick={() => onSort({ sortField: field, sortOrder: next })} className={`group/sort flex w-full items-center gap-1 px-4 py-3 font-semibold transition-colors hover:text-[#151A22] dark:hover:text-white ${align} ${active ? LINK : ''}`}>
          {label}
          <Icon
            icon={!active ? 'solar:sort-vertical-bold-duotone' : sortOrder === 'asc' ? 'solar:alt-arrow-up-bold-duotone' : 'solar:alt-arrow-down-bold-duotone'}
            className={`h-3.5 w-3.5 shrink-0 ${active ? '' : 'can-hover:opacity-0 group-hover/sort:opacity-100 group-focus-visible/sort:opacity-100'}`}
            aria-hidden="true"
          />
        </button>
      </th>
    );
  };

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[620px] table-fixed border-collapse text-sm leading-5">
        <colgroup>
          <col className="w-[38%]" />
          <col />
          {showMoney ? <><col className="w-[19%]" /><col className="w-[24%]" /></> : <col className="w-[16%]" />}
        </colgroup>
        <thead className={`border-b border-[#E3E6EB] text-xs dark:border-gray-700 ${MUTED}`}>
          <tr>
            {head('Mijoz', 'name')}
            {head("Mas'ul xodim")}
            {showMoney ? <>{head('Bir ish narxi', 'price', true)}{head('Qarz', 'debt', true)}</> : head('Ishlar', undefined, true)}
          </tr>
        </thead>
        <tbody className="divide-y divide-[#E3E6EB] dark:divide-gray-700">
          {clients.map((client) => {
            const debt = debtState(client.balance);
            const selected = client.id === selectedId;
            return (
              <tr
                key={client.id}
                onClick={(e) => { if (!(e.target as HTMLElement).closest('a, button')) onPick(client.id); }}
                className={`cursor-pointer transition-colors ${selected ? 'bg-[#EAF2FA] shadow-[inset_3px_0_0_#004E98] dark:bg-[#1D3A57] dark:shadow-[inset_3px_0_0_#8FBFEA]' : 'hover:bg-[#F4F6F9] dark:hover:bg-gray-700'}`}
              >
                <td className={CELL}>
                  {selectedId === null
                    ? <Link to={`/clients/${client.id}`} state={{ fromList: true }} className={NAME}>{client.name}</Link>
                    : <button type="button" aria-current={selected || undefined} onClick={() => onPick(client.id)} className={NAME}>{client.name}</button>}
                  {client.phone && (
                    <div className="mt-0.5">
                      <a href={`tel:${dialNumber(client.phone)}`} target="_top" rel="noopener noreferrer" aria-label={`Qo'ng'iroq qilish: ${client.name}, ${client.phone}`} className={`text-[13px] hover:underline ${LINK}`}>{client.phone}</a>
                    </div>
                  )}
                </td>
                <td className={`${CELL} [overflow-wrap:anywhere]`}>{client.assignedUser?.name ?? 'Admin'}</td>
                {showMoney ? (
                  <>
                    <td className={`${CELL} text-right tabular-nums`}>{Number(client.dealAmount) > 0 ? formatAmount(Number(client.dealAmount), client.balanceCurrency) : <span className={MUTED}>—</span>}</td>
                    <td className={`${CELL} text-right tabular-nums`}>
                      {debt.kind === 'none'
                        ? <span className={MUTED}>{debt.label}</span>
                        : <span className={`font-semibold ${DEBT_TONE[debt.kind]}`}>{debt.kind === 'advance' && `${debt.label} `}{formatAmount(debt.amount, client.balanceCurrency)}</span>}
                      {client.overCredit && <div className="mt-1"><OverCreditBadge /></div>}
                    </td>
                  </>
                ) : <td className={`${CELL} text-right tabular-nums`}>{client.tasksCount}</td>}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
