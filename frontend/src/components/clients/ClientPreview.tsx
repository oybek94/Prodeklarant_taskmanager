import type { ReactNode } from 'react';
import { Icon } from '@iconify/react';
import { Link } from 'react-router-dom';
import { formatAmount } from '../../utils/currencyFormatting';
import { formatDateOnly } from '../../utils/dateFormatting';
import { CARD, LINK, MUTED, PRIMARY, SECONDARY } from '../common/ui';
import { dialNumber } from '../leads/leadCall';
import { DEBT_TONE, debtState } from './clientMoney';
import type { ClientRow } from './clientTypes';
import OverCreditBadge from './OverCreditBadge';

/** Keng ekranda jadval yonida: ro'yxatdan chiqmasdan asosiy ma'lumotlar */
export default function ClientPreview({ client, isAdmin }: { client: ClientRow; isAdmin: boolean }) {
  const debt = debtState(client.balance);
  const row = (label: string, value: ReactNode) => (
    <div className="flex items-baseline justify-between gap-4 border-t border-[#E3E6EB] py-2.5 text-sm dark:border-gray-700">
      <dt className={MUTED}>{label}</dt>
      <dd className="m-0 min-w-0 text-right font-semibold tabular-nums [overflow-wrap:anywhere]">{value || <span className={`font-normal ${MUTED}`}>Kiritilmagan</span>}</dd>
    </div>
  );
  return (
    <aside aria-label="Tanlangan mijoz" className={`${CARD} sticky top-6 w-[340px] shrink-0`}>
      <h2 className="m-0 text-lg leading-6 font-bold [overflow-wrap:anywhere]">{client.name}</h2>
      {client.phone && (
        <a href={`tel:${dialNumber(client.phone)}`} target="_top" rel="noopener noreferrer" className={`mt-1 inline-flex items-center gap-1.5 text-sm font-semibold hover:underline ${LINK}`}>
          <Icon icon="solar:phone-bold-duotone" className="h-4 w-4" aria-hidden="true" />
          {client.phone}
        </a>
      )}
      {isAdmin && (
        <div className="mt-4">
          <div className={`text-sm ${MUTED}`}>{debt.kind === 'none' ? 'Hisob' : debt.label}</div>
          <div className={`text-2xl leading-8 font-bold tracking-tight tabular-nums ${DEBT_TONE[debt.kind]}`}>{debt.kind === 'none' ? debt.label : formatAmount(debt.amount, client.balanceCurrency)}</div>
          {client.overCredit && <div className="mt-1"><OverCreditBadge /></div>}
        </div>
      )}
      <dl className="m-0 mt-4">
        {row('STIR', client.inn)}
        {row("Mas'ul xodim", client.assignedUser?.name ?? 'Admin')}
        {isAdmin && row('Bir ish narxi', Number(client.dealAmount) > 0 && formatAmount(Number(client.dealAmount), client.balanceCurrency))}
        {row('Jami ishlar', String(client.tasksCount))}
        {row("Qo'shilgan", formatDateOnly(client.createdAt))}
      </dl>
      <div className="mt-3 flex gap-2.5">
        <Link to={`/clients/${client.id}`} state={{ fromList: true }} className={`${PRIMARY} flex-1`}>To'liq ochish</Link>
        {isAdmin && (
          <Link to={`/clients/${client.id}/edit`} state={{ fromList: true }} aria-label="Tahrirlash" title="Tahrirlash" className={`${SECONDARY} w-11 px-0!`}>
            <Icon icon="solar:pen-bold-duotone" className="h-5 w-5" aria-hidden="true" />
          </Link>
        )}
      </div>
    </aside>
  );
}
