import { Icon } from '@iconify/react';
import toast from 'react-hot-toast';
import { Link, useNavigate } from 'react-router-dom';
import { DANGER, MUTED } from '../../components/common/ui';
import { formatDateOnly } from '../../utils/dateFormatting';
import AgreementStatusBadge from './AgreementStatusBadge';
import { limitText, tariffText } from './agreementView';
import { PAYMENT_MODEL_LABEL, type AgreementSummary } from './types';

interface Props {
  items: AgreementSummary[];
  bhmUzs: number;
  /** PDF tayyorlanayotgan shartnoma */
  pdfId: number | null;
  onPdf: (agreement: AgreementSummary) => void;
  onDelete: (agreement: AgreementSummary) => void;
}

const CELL = 'px-4 py-3 align-top';
const HEAD = 'px-4 py-3 text-left font-semibold';
const NAME = '[overflow-wrap:anywhere]';
/** Tugatilgan shartnoma ko'zga tashlanmaydi */
const tone = (a: AgreementSummary) => (a.status === 'TERMINATED' ? MUTED : 'text-[#151A22] dark:text-gray-100');

/** Keng ekran jadvali */
export function AgreementTable({ items, bhmUzs, ...actions }: Props) {
  const navigate = useNavigate();
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[840px] table-fixed border-collapse text-sm leading-5">
        <colgroup><col /><col className="w-[15%]" /><col className="w-[20%]" /><col className="w-[16%]" /><col className="w-[13%]" /><col className="w-[104px]" /></colgroup>
        <thead className={`border-b border-[#E3E6EB] text-xs dark:border-gray-700 ${MUTED}`}>
          <tr>
            {['Korxona', 'Raqam va sana', "To'lov", 'BYuD narxi', 'Holati'].map((label) => <th key={label} scope="col" className={HEAD}>{label}</th>)}
            <th scope="col" className={HEAD}><span className="sr-only">Amallar</span></th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#E3E6EB] dark:divide-gray-700">
          {items.map((a) => {
            const tariff = tariffText(a, bhmUzs);
            const limit = limitText(a);
            return (
              <tr
                key={a.id}
                onClick={(e) => { if (!(e.target as HTMLElement).closest('a, button')) navigate(`/shartnomalar/${a.id}`); }}
                className={`group/row cursor-pointer transition-colors hover:bg-[#F4F6F9] dark:hover:bg-gray-700 ${tone(a)}`}
              >
                <td className={CELL}>
                  <Link to={`/shartnomalar/${a.id}`} className={`font-semibold hover:underline ${NAME} ${tone(a)}`}>{a.customerName}</Link>
                  {a.customerInn && <div className={`text-[13px] ${MUTED}`}>STIR <CopyValue label="STIR" value={a.customerInn} className="ml-0!" /></div>}
                </td>
                <td className={CELL}>
                  <CopyValue label="Shartnoma raqami" value={a.agreementNumber} />
                  <div className={`text-[13px] tabular-nums ${MUTED}`}>{formatDateOnly(a.agreementDate)}</div>
                </td>
                <td className={CELL}>
                  {PAYMENT_MODEL_LABEL[a.paymentModel]}
                  {limit && <div className={`text-[13px] tabular-nums ${MUTED}`}>{limit}</div>}
                </td>
                <td className={`${CELL} tabular-nums`}>
                  {tariff.main}
                  {tariff.note && <div className={`text-[13px] ${MUTED}`}>{tariff.note}</div>}
                </td>
                <td className={CELL}><AgreementStatusBadge status={a.status} /></td>
                <td className="px-2 py-2 align-top"><RowActions agreement={a} {...actions} /></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** Tor ekran: bosilsa shartnoma ochiladi, yonida PDF */
export function AgreementMobileList({ items, bhmUzs, ...actions }: Props) {
  return (
    <ul className="m-0 list-none divide-y divide-[#E3E6EB] overflow-hidden rounded-2xl border border-[#E3E6EB] bg-white p-0 dark:divide-gray-700 dark:border-gray-700 dark:bg-gray-800">
      {items.map((a) => (
        <li key={a.id} className="flex items-start">
          <Link to={`/shartnomalar/${a.id}`} className={`min-w-0 flex-1 py-3.5 pr-2 pl-3.5 active:bg-[#F8F9FB] dark:active:bg-gray-700/50 ${tone(a)}`}>
            <span className={`block text-base leading-[21px] font-bold ${NAME}`}>{a.customerName}</span>
            <span className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[15px] tabular-nums">
              № {a.agreementNumber}
              <AgreementStatusBadge status={a.status} />
            </span>
            <span className={`mt-1 block text-[13px] leading-[18px] tabular-nums ${MUTED}`}>
              {[formatDateOnly(a.agreementDate), PAYMENT_MODEL_LABEL[a.paymentModel], tariffText(a, bhmUzs).main].join(' · ')}
            </span>
          </Link>
          <div className="py-2 pr-1.5"><RowActions agreement={a} {...actions} /></div>
        </li>
      ))}
    </ul>
  );
}

function RowActions({ agreement, pdfId, onPdf, onDelete }: Omit<Props, 'items' | 'bhmUzs'> & { agreement: AgreementSummary }) {
  const busy = pdfId === agreement.id;
  const button = 'flex h-11 w-11 items-center justify-center rounded-xl transition-colors hover:bg-[#E9EDF2] disabled:opacity-60 dark:hover:bg-gray-600';
  const pdfLabel = `№ ${agreement.agreementNumber}: PDF yuklab olish`;
  const deleteLabel = `№ ${agreement.agreementNumber}: qoralamani o'chirish`;
  return (
    <div className="flex max-lg:flex-col">
      <button type="button" title={pdfLabel} aria-label={pdfLabel} disabled={pdfId !== null} onClick={() => onPdf(agreement)} className={`${button} ${MUTED}`}>
        <Icon icon={busy ? 'solar:refresh-bold-duotone' : 'solar:file-download-bold-duotone'} className={`h-5 w-5 ${busy ? 'animate-spin' : ''}`} aria-hidden="true" />
      </button>
      {/* Tuzilgan shartnoma o'chirilmaydi, tugatiladi */}
      {agreement.status === 'DRAFT' && (
        <button type="button" title={deleteLabel} aria-label={deleteLabel} onClick={() => onDelete(agreement)} className={`${button} ${DANGER}`}>
          <Icon icon="solar:trash-bin-trash-bold-duotone" className="h-5 w-5" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

/** Bosilsa nusxa olinadigan qiymat; belgisi faqat qator ustiga kelganda chiqadi */
function CopyValue({ label, value, className = '' }: { label: string; value: string; className?: string }) {
  const copy = () => {
    navigator.clipboard.writeText(value)
      .then(() => toast.success(`${label} nusxalandi`))
      .catch(() => toast.error("Nusxa olib bo'lmadi"));
  };
  return (
    <button type="button" title="Nusxa olish" aria-label={`${label} ${value}: nusxa olish`} onClick={copy} className={`-mx-1 inline-flex max-w-full items-center gap-1 rounded-md px-1 text-left tabular-nums hover:underline ${className}`}>
      <span className={`min-w-0 ${NAME}`}>{value}</span>
      <Icon icon="solar:copy-bold-duotone" className={`h-4 w-4 shrink-0 can-hover:opacity-0 group-hover/row:opacity-100 group-focus-within/row:opacity-100 ${MUTED}`} aria-hidden="true" />
    </button>
  );
}
