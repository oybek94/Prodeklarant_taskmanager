import { STATUS_LABEL, type AgreementStatus } from './types';

const TONE: Record<AgreementStatus, string> = {
  ACTIVE: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
  DRAFT: 'bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300',
  TERMINATED: 'bg-[#EEF0F4] text-[#5B6472] dark:bg-gray-700 dark:text-gray-300',
};

export default function AgreementStatusBadge({ status }: { status: AgreementStatus }) {
  return <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[13px] font-medium whitespace-nowrap ${TONE[status]}`}>{STATUS_LABEL[status]}</span>;
}
