import type { ReactNode } from 'react';
import { Icon } from '@iconify/react';
import { formatAmount } from '../../utils/currencyFormatting';
import { formatDateOnly } from '../../utils/dateFormatting';
import { CARD, LINK, MUTED, PRIMARY } from '../common/ui';
import { dialNumber } from '../leads/leadCall';
import { DEBT_TONE, debtState } from './clientMoney';
import OverCreditBadge from './OverCreditBadge';
import { SERVICE_PAYMENTS, type ClientDetail } from './clientTypes';

interface ClientOverviewProps {
  client: ClientDetail;
  /** Summalar faqat adminga; berilmasa pul bo'limi umuman chiqmaydi */
  onPay?: () => void;
}

const Empty = () => <span className={`font-normal ${MUTED}`}>Kiritilmagan</span>;
/** Mijoz kartasining "Umumiy" bo'limi: hisob, ma'lumotlar, nasiya, ishlar taqsimoti */
export default function ClientOverview({ client, onPay }: ClientOverviewProps) {
  const branches = Object.entries(client.stats.tasksByBranch).sort((a, b) => b[1] - a[1]);
  return (
    <div className="flex flex-col gap-4">
      {onPay && <Balance client={client} onPay={onPay} />}

      <section className={CARD}>
        <h3 className="m-0 mb-1 text-[15px] font-bold">Ma'lumotlar</h3>
        <dl className="m-0 grid gap-x-8 sm:grid-cols-2">
          <Row label="Telefon">
            {client.phone ? <a href={`tel:${dialNumber(client.phone)}`} target="_top" rel="noopener noreferrer" className={`inline-flex min-h-7 items-center hover:underline ${LINK}`}>{client.phone}</a> : <Empty />}
          </Row>
          <Row label="STIR">{client.inn || <Empty />}</Row>
          <Row label="Mas'ul xodim">{client.assignedUser?.name ?? 'Admin'}</Row>
          {onPay && (
            <>
              <Row label="Bir ish narxi">{Number(client.dealAmount) > 0 ? formatAmount(Number(client.dealAmount), client.balanceCurrency) : <Empty />}</Row>
              <Row label="Xizmat haqi">{SERVICE_PAYMENTS.find(({ value }) => value === client.contractPaymentType)?.label ?? <Empty />}</Row>
            </>
          )}
          <Row label="Ish vaqtidan tashqari to'lov">{client.defaultAfterHoursPayer === 'COMPANY' ? "Kompaniya to'laydi" : "Mijoz to'laydi"}</Row>
        </dl>
      </section>

      {onPay && client.creditType && <Credit client={client} />}

      {branches.length > 1 && (
        <section className={CARD}>
          <h3 className="m-0 mb-3 text-[15px] font-bold">Ishlar filiallar bo'yicha</h3>
          <ul className="m-0 flex list-none flex-col gap-3 p-0">
            {branches.map(([branch, count]) => (
              <li key={branch}>
                <div className="mb-1 flex justify-between gap-3 text-sm">
                  <span>{branch === 'Unknown' ? 'Filialsiz' : branch}</span>
                  <span className="font-semibold tabular-nums">{count} ta</span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-gray-100 dark:bg-gray-700" aria-hidden="true">
                  <div className="h-full rounded-full bg-[#004E98] dark:bg-[#8FBFEA]" style={{ width: `${(count / client.stats.totalTasks) * 100}%` }} />
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-[#E3E6EB] py-2.5 text-sm dark:border-gray-700">
      <dt className={MUTED}>{label}</dt>
      <dd className="m-0 min-w-0 text-right font-semibold tabular-nums [overflow-wrap:anywhere]">{children}</dd>
    </div>
  );
}

/** Hisoblangan + eski qarz − to'langan = qarz: hamma qo'shiluvchi ko'rinadi, hisobni qo'lda tekshirsa bo'ladi */
function Balance({ client, onPay }: { client: ClientDetail; onPay: () => void }) {
  const { stats, balanceCurrency } = client;
  const money = (value: number) => formatAmount(value, balanceCurrency);
  const debt = debtState(stats.balance);
  const charged = stats.totalDealAmount + stats.initialDebt;
  // Pastga yaxlitlanadi: qarz qolgan bo'lsa "100%" chiqmaydi
  const paidPercent = charged > 0 ? Math.min(debt.kind === 'debt' ? 99 : 100, Math.floor((stats.totalIncome / charged) * 100)) : 0;
  return (
    <section className={CARD}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className={`text-sm ${MUTED}`}>{debt.kind === 'none' ? 'Hisob' : debt.label}</div>
          <div className={`text-[26px] leading-8 font-bold tracking-tight tabular-nums ${DEBT_TONE[debt.kind]}`}>{debt.kind === 'none' ? debt.label : money(debt.amount)}</div>
        </div>
        <button type="button" onClick={onPay} className={PRIMARY}>
          <Icon icon="solar:wallet-money-bold-duotone" className="h-5 w-5" aria-hidden="true" />
          To'lov qabul qilish
        </button>
      </div>
      <dl className="m-0 mt-4 grid gap-x-8 border-t border-[#E3E6EB] sm:grid-cols-2 dark:border-gray-700">
        <Row label={`Jami hisoblangan, ${stats.totalTasks} ta ish${stats.tasksWithPsr ? ` (${stats.tasksWithPsr} tasi PSR bilan)` : ''}`}>{money(stats.totalDealAmount)}</Row>
        {stats.initialDebt !== 0 && <Row label="Eski qarz">{money(stats.initialDebt)}</Row>}
        <Row label={charged > 0 ? `To'langan, ${paidPercent}%` : "To'langan"}>{money(stats.totalIncome)}</Row>
      </dl>
    </section>
  );
}

function Credit({ client }: { client: ClientDetail }) {
  const limit = Number(client.creditLimit);
  return (
    <section className={CARD}>
      <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
        <h3 className="m-0 text-[15px] font-bold">Nasiya</h3>
        {client.stats.overCredit && <OverCreditBadge />}
      </div>
      <dl className="m-0 grid gap-x-8 sm:grid-cols-2">
        {/* Limit formada dollarda kiritiladi, mijoz hisobi so'mda bo'lsa ham */}
        <Row label="Limit">{client.creditType === 'TASK_COUNT' ? `${limit} ta ish` : formatAmount(limit, 'USD')}</Row>
        {client.creditStartDate && <Row label="Boshlangan">{formatDateOnly(client.creditStartDate)}</Row>}
      </dl>
    </section>
  );
}
