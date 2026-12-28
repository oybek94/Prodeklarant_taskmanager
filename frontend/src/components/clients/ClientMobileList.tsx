import { Icon } from '@iconify/react';
import { Link } from 'react-router-dom';
import { formatAmount } from '../../utils/currencyFormatting';
import { MUTED } from '../common/ui';
import { dialNumber } from '../leads/leadCall';
import { DEBT_TONE, debtState } from './clientMoney';
import type { ClientRow } from './clientTypes';
import OverCreditBadge from './OverCreditBadge';

/** Tor ekran: bosilsa mijoz to'liq ochiladi, yonida qo'ng'iroq */
export default function ClientMobileList({ clients, showMoney }: { clients: ClientRow[]; showMoney: boolean }) {
  return (
    <ul className="m-0 list-none divide-y divide-[#E3E6EB] overflow-hidden rounded-2xl border border-[#E3E6EB] bg-white p-0 dark:divide-gray-700 dark:border-gray-700 dark:bg-gray-800">
      {clients.map((client) => {
        const debt = debtState(client.balance);
        return (
          <li key={client.id} className="flex items-center">
            <Link to={`/clients/${client.id}`} state={{ fromList: true }} className="min-w-0 flex-1 py-3.5 pr-3 pl-3.5 text-[#151A22] active:bg-[#F8F9FB] dark:text-gray-100 dark:active:bg-gray-700/50">
              <span className="block text-base leading-[21px] font-bold [overflow-wrap:anywhere]">{client.name}</span>
              {showMoney && (
                <span className={`mt-1 block text-[15px] tabular-nums ${debt.kind === 'none' ? MUTED : `font-semibold ${DEBT_TONE[debt.kind]}`}`}>
                  {debt.kind === 'none' ? debt.label : `${debt.label} ${formatAmount(debt.amount, client.balanceCurrency)}`}
                </span>
              )}
              {client.overCredit && <span className="mt-1.5 block"><OverCreditBadge /></span>}
              <span className={`mt-1 block text-[13px] leading-[18px] ${MUTED}`}>{client.assignedUser?.name ?? 'Admin'}, {client.tasksCount} ta ish</span>
            </Link>
            {client.phone && (
              <a
                href={`tel:${dialNumber(client.phone)}`}
                target="_top"
                rel="noopener noreferrer"
                aria-label={`Qo'ng'iroq qilish: ${client.name}, ${client.phone}`}
                className="mr-3.5 inline-flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-2xl bg-[#004E98] text-[#FFFFFF] dark:bg-[#1D6DBB]"
              >
                <Icon icon="solar:phone-bold-duotone" className="h-6 w-6" aria-hidden="true" />
              </a>
            )}
          </li>
        );
      })}
    </ul>
  );
}
