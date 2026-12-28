import { Icon } from '@iconify/react';
import { Link } from 'react-router-dom';
import { DANGER, MUTED } from '../common/ui';
import { amountText, counterpartyOf, dayKey, dayTitle, formatSom, paymentText, recordName, signedAmount, timeOf, typeLabel } from './format';
import type { Totals, Transaction } from './types';

interface Props {
  items: Transaction[];
  /** Kun jami serverdan: kun ikki sahifaga bo'linsa ham to'liq */
  days: Record<string, Totals>;
  canEdit: (t: Transaction) => boolean;
  canDelete: (t: Transaction) => boolean;
  /** O'chirilayotgan yozuv */
  deletingId: number | null;
  onDelete: (t: Transaction) => void;
}
interface MobileProps extends Props {
  /** Xodim o'z olgan pullarini ko'radi: ism va ayirish belgisi takrorlanmaydi */
  own: boolean;
}

const CELL = 'px-4 py-2.5 align-top';
const HEAD = 'px-4 py-3 text-left font-semibold';
const TEXT = 'text-[#151A22] dark:text-gray-100';
/** Faqat kirim ajratiladi: oddiy chiqim xato emas, qizil bo'lmaydi */
const INCOME = 'text-emerald-700 dark:text-emerald-400';
const amountTone = (t: Transaction) => (t.type === 'INCOME' ? INCOME : TEXT);
const BUTTON = 'flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-colors hover:bg-[#E9EDF2] disabled:opacity-50 dark:hover:bg-gray-600';
const editPath = (t: Transaction) => ({ to: `/transactions/${t.id}/edit`, state: { fromList: true } });

const byDay = (items: Transaction[]): [string, Transaction[]][] => {
  const groups = new Map<string, Transaction[]>();
  for (const t of items) groups.set(dayKey(t.date), [...(groups.get(dayKey(t.date)) ?? []), t]);
  return [...groups];
};

function DayTotals({ totals, own }: { totals?: Totals; own?: boolean }) {
  if (!totals) return null;
  const spent = totals.expense + totals.salary;
  return (
    <span className="flex flex-wrap justify-end gap-x-3 tabular-nums">
      {totals.income > 0 && <span className={`whitespace-nowrap ${INCOME}`}>+{formatSom(totals.income)}</span>}
      {spent > 0 && <span className={`whitespace-nowrap ${TEXT}`}>{own ? '' : '−'}{formatSom(spent)}</span>}
    </span>
  );
}

function DeleteButton({ record, deletingId, onDelete }: Pick<Props, 'deletingId' | 'onDelete'> & { record: Transaction }) {
  return (
    <button type="button" title="O'chirish" aria-label={`O'chirish: ${recordName(record)}`} disabled={deletingId === record.id} onClick={() => onDelete(record)} className={`${BUTTON} ${DANGER}`}>
      <Icon icon="solar:trash-bin-trash-bold-duotone" className="h-5 w-5" aria-hidden="true" />
    </button>
  );
}

/** Keng ekran: kassa daftari — har kun o'z sarlavhasi va jami bilan */
export function TransactionTable({ items, days, canEdit, canDelete, deletingId, onDelete }: Props) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[840px] table-fixed border-collapse text-sm leading-5">
        <colgroup><col className="w-[25%]" /><col className="w-[13%]" /><col /><col className="w-[17%]" /><col className="w-[17%]" /><col className="w-[104px]" /></colgroup>
        <thead className={`border-b border-[#E3E6EB] text-xs dark:border-gray-700 ${MUTED}`}>
          <tr>
            {['Kim yoki nima', 'Turi', 'Izoh', "To'lov"].map((label) => <th key={label} scope="col" className={HEAD}>{label}</th>)}
            <th scope="col" className={`${HEAD} text-right!`}>Summa, so'm</th>
            <th scope="col" className={HEAD}><span className="sr-only">Amallar</span></th>
          </tr>
        </thead>
        {byDay(items).map(([day, records]) => (
          <tbody key={day} className="divide-y divide-[#E3E6EB] border-b border-[#E3E6EB] last:border-b-0 dark:divide-gray-700 dark:border-gray-700">
            <tr className="bg-[#F4F6F9] text-[13px] font-semibold dark:bg-gray-900">
              <th scope="rowgroup" colSpan={3} className={`px-4 py-2 text-left font-semibold ${TEXT}`}>{dayTitle(day)}</th>
              <td colSpan={2} className="px-4 py-2 text-right"><DayTotals totals={days[day]} /></td>
              <td />
            </tr>
            {records.map((t) => {
              const time = timeOf(t.date);
              return (
                <tr key={t.id} className="transition-colors hover:bg-[#F8F9FB] dark:hover:bg-gray-700">
                  <td className={`${CELL} font-semibold [overflow-wrap:anywhere]`}>{counterpartyOf(t)}</td>
                  <td className={CELL}>{typeLabel(t)}{time && <div className={`text-[13px] tabular-nums ${MUTED}`}>{time}</div>}</td>
                  <td className={`${CELL} [overflow-wrap:anywhere] whitespace-pre-line ${MUTED}`}>{t.comment}</td>
                  <td className={`${CELL} ${MUTED}`}>{paymentText(t)}</td>
                  <td className={`${CELL} text-right font-semibold whitespace-nowrap tabular-nums ${amountTone(t)}`}>{signedAmount(t)}</td>
                  <td className="py-0 pr-2 pl-0 align-top">
                    <div className="flex justify-end">
                      {canEdit(t) && (
                        <Link {...editPath(t)} title="Tahrirlash" aria-label={`Tahrirlash: ${recordName(t)}`} className={`${BUTTON} ${MUTED}`}>
                          <Icon icon="solar:pen-bold-duotone" className="h-5 w-5" aria-hidden="true" />
                        </Link>
                      )}
                      {canDelete(t) && <DeleteButton record={t} deletingId={deletingId} onDelete={onDelete} />}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        ))}
      </table>
    </div>
  );
}

/** Tor ekran: yozuvning o'zi bosilsa tahrirlash ochiladi */
export function TransactionMobileList({ items, days, canEdit, canDelete, deletingId, onDelete, own }: MobileProps) {
  const removable = items.some(canDelete);
  return (
    <div className="flex flex-col gap-4">
      {byDay(items).map(([day, records]) => (
        <section key={day}>
          <div className="mb-1.5 flex items-baseline justify-between gap-3 px-1 text-[13px] font-semibold">
            <h2 className={`m-0 shrink-0 text-[13px] font-semibold ${MUTED}`}>{dayTitle(day)}</h2>
            <DayTotals totals={days[day]} own={own} />
          </div>
          <ul className="m-0 list-none divide-y divide-[#E3E6EB] overflow-hidden rounded-2xl border border-[#E3E6EB] bg-white p-0 dark:divide-gray-700 dark:border-gray-700 dark:bg-gray-800">
            {records.map((t) => {
              const body = (
                <>
                  <span className="flex items-baseline justify-between gap-3">
                    <span className="min-w-0 text-base leading-[21px] font-bold [overflow-wrap:anywhere]">{own ? typeLabel(t) : counterpartyOf(t)}</span>
                    <span className={`shrink-0 text-base font-semibold tabular-nums ${amountTone(t)}`}>{own ? amountText(t) : signedAmount(t)}</span>
                  </span>
                  <span className={`mt-0.5 block text-[13px] leading-[18px] ${MUTED}`}>{[!own && typeLabel(t), paymentText(t), timeOf(t.date)].filter(Boolean).join(' · ')}</span>
                  {t.comment && <span className={`mt-1 block text-sm leading-5 whitespace-pre-line [overflow-wrap:anywhere] ${TEXT}`}>{t.comment}</span>}
                </>
              );
              const area = `block min-w-0 flex-1 py-3 pl-3.5 ${removable ? 'pr-1' : 'pr-3.5'} ${TEXT}`;
              return (
                <li key={t.id} className="flex items-start">
                  {canEdit(t)
                    ? <Link {...editPath(t)} className={`${area} active:bg-[#F8F9FB] dark:active:bg-gray-700/50`}><span className="sr-only">Tahrirlash: </span>{body}</Link>
                    : <div className={area}>{body}</div>}
                  {removable && (canDelete(t) ? <div className="pr-1"><DeleteButton record={t} deletingId={deletingId} onDelete={onDelete} /></div> : <span className="w-12 shrink-0" />)}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
