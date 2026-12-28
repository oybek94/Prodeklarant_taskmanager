import { Icon } from '@iconify/react';
import { formatAmount } from '../../utils/currencyFormatting';
import { formatDateOnly } from '../../utils/dateFormatting';
import { MUTED, PRIMARY } from '../common/ui';
import type { ClientPayment } from './clientTypes';

interface ClientTransactionsTabProps {
  transactions: ClientPayment[];
  onAdd: () => void;
}

export default function ClientTransactionsTab({ transactions, onAdd }: ClientTransactionsTabProps) {
  // Eski to'lovlar dollarda bo'lishi mumkin: har valyuta alohida jamlanadi, bir-biriga qo'shilmaydi
  const totals = new Map<string, number>();
  for (const { amount, currency } of transactions) totals.set(currency, (totals.get(currency) ?? 0) + Number(amount));

  const addButton = (
    <button type="button" onClick={onAdd} className={PRIMARY}>
      <Icon icon="solar:wallet-money-bold-duotone" className="h-5 w-5" aria-hidden="true" />
      To'lov qabul qilish
    </button>
  );

  if (transactions.length === 0) {
    return (
      <div className="flex flex-col items-center gap-1.5 px-4 py-14 text-center">
        <Icon icon="solar:wallet-money-bold-duotone" className={`h-10 w-10 ${MUTED}`} aria-hidden="true" />
        <p className="m-0 text-[15px] font-semibold">Hali to'lov yo'q</p>
        <p className={`m-0 mb-3 text-sm ${MUTED}`}>Mijozdan kelgan to'lovlar shu yerda ko'rinadi.</p>
        {addButton}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="m-0 text-sm">
          <span className={MUTED}>{transactions.length} ta to'lov, jami </span>
          <span className="font-bold tabular-nums">{[...totals].map(([currency, sum]) => formatAmount(sum, currency)).join(' va ')}</span>
        </p>
        {addButton}
      </div>
      <ul className="m-0 list-none divide-y divide-[#E3E6EB] overflow-hidden rounded-2xl border border-[#E3E6EB] bg-white p-0 dark:divide-gray-700 dark:border-gray-700 dark:bg-gray-800">
        {transactions.map((payment) => (
          <li key={payment.id} className="px-4 py-3">
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-sm font-semibold tabular-nums">{formatAmount(Number(payment.amount), payment.currency)}</span>
              <span className={`shrink-0 text-[13px] tabular-nums ${MUTED}`}>{formatDateOnly(payment.date)}</span>
            </div>
            {payment.comment && <p className={`m-0 mt-0.5 text-[13px] [overflow-wrap:anywhere] ${MUTED}`}>{payment.comment}</p>}
          </li>
        ))}
      </ul>
    </div>
  );
}
