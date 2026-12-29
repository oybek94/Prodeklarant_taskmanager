import type { ReactNode } from 'react';
import { Icon } from '@iconify/react';
import { Modal } from '../common/Modal';
import { ResourceBody } from '../common/ResourceCard';
import { DANGER, MUTED } from '../common/ui';
import { useResource } from '../common/useResource';
import { dateText, joined, money } from './profileText';

type ContractPaymentType = 'CASH_ALL_INCLUSIVE' | 'TRANSFER_ONLY' | 'CASH_ONLY' | 'MIXED';
type ExcludedReason = 'ASSIGNED_USER' | 'ADMIN' | 'NO_UZS' | null;

interface WorkerFeeLine {
  kpiLogId: number;
  userId: number;
  userName: string | null;
  stageName: string;
  amount: number;
  currency: string | null;
  amountUzs: number | null;
  excludedReason: ExcludedReason;
}

interface BonusBreakdown {
  contractPaymentType: ContractPaymentType;
  deal: { amount: number | null; currency: string | null; exchangeRate: number | null; amountUzs: number };
  tax: { ratePercent: number; baseUzs: number; amountUzs: number };
  certifier: {
    configCreatedAt: string | null;
    st1Uzs: number;
    fitoUzs: number;
    aktUzs: number;
    fumigationUzs: number;
    amountUzs: number;
  };
  otherWorkers: { amountUzs: number; lines: WorkerFeeLine[] };
  profitBeforeClampUzs: number;
  profitUzs: number;
  bonusSharePercent: number;
  bonusUzs: number;
}

interface BonusDetail {
  id: number;
  taskId: number;
  taskTitle?: string;
  clientName?: string;
  createdAt: string;
  stored: {
    dealAmountUzs: number;
    taxUzs: number;
    certifierFeeUzs: number;
    otherWorkersFeeUzs: number;
    profitUzs: number;
    bonusUzs: number;
  };
  breakdown: BonusBreakdown | null;
}

const CONTRACT_LABELS: Record<ContractPaymentType, string> = {
  CASH_ALL_INCLUSIVE: 'Naqt (hammasi ichida)',
  TRANSFER_ONLY: "Xizmat haqi — 100% perechisleniya",
  CASH_ONLY: "Xizmat haqi — 100% naqt",
  MIXED: 'Xizmat haqi — aralash (naqt + perechisleniya)',
};

const EXCLUDED_LABELS: Record<Exclude<ExcludedReason, null>, string> = {
  ASSIGNED_USER: 'Biriktirilgan xodimning o‘zi — ayirilmaydi',
  ADMIN: 'Admin — ayirilmaydi',
  NO_UZS: "So'mga o'girib bo'lmadi (kurs yo'q)",
};

const fmt = (n: number) => money(Math.round(n)).replace(/ so'm$/, '');
const fmtRate = (n: number) => new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(n).replace(/,/g, ' ');
const fmtDate = (s: string) => dateText(s).slice(0, 10);

function Step({ n, title, sign, amount, children }: {
  n: number; title: string; sign: '+' | '−' | '='; amount: number; children?: ReactNode;
}) {
  return (
    <div className="rounded-xl border border-[#E3E6EB] p-4 text-[#151A22] dark:border-gray-700 dark:text-gray-100">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#F4F6F9] text-xs font-bold dark:bg-gray-700">{n}</span>
          <span className="text-sm font-semibold">{title}</span>
        </div>
        <span className={`text-sm font-bold whitespace-nowrap tabular-nums ${sign === '−' ? DANGER : ''}`}>{sign === '+' ? '' : `${sign} `}{fmt(amount)} so'm</span>
      </div>
      {children && <div className={`mt-3 space-y-1 text-[13px] sm:pl-8 [&_p]:m-0 ${MUTED}`}>{children}</div>}
    </div>
  );
}

function Row({ label, value }: { label: ReactNode; value: ReactNode }) {
  return (
    <div className="flex justify-between gap-3 tabular-nums">
      <span className="min-w-0">{label}</span>
      <span className="text-right">{value}</span>
    </div>
  );
}

/** Bonus qanday hisoblanganini bosqichma-bosqich ko'rsatadi */
export function BonusDetailWindow({ workerId, bonusId, onClose }: { workerId: number | string; bonusId: number; onClose: () => void }) {
  const resource = useResource<BonusDetail>(`/workers/${workerId}/client-bonuses/${bonusId}`);
  const { data, status } = resource;
  return (
    <Modal
      title="Bonus qanday hisoblandi"
      subtitle={data && status === 'ready' ? joined(data.clientName, data.taskTitle, fmtDate(data.createdAt)) : undefined}
      icon="solar:calculator-bold-duotone"
      size="lg"
      onClose={onClose}
    >
      <ResourceBody title="Bonus qanday hisoblandi" resource={resource}>{(detail) => <BonusSteps data={detail} />}</ResourceBody>
    </Modal>
  );
}

function BonusSteps({ data: { breakdown: b, stored: s } }: { data: BonusDetail }) {
  const mismatch = b !== null && Math.abs(b.bonusUzs - s.bonusUzs) >= 1;
  return (
    <div className="space-y-3">
          {mismatch && (
            <div className="flex gap-2 rounded-xl border border-amber-200 bg-amber-50 dark:border-amber-800 dark:bg-amber-900/20 p-3 text-sm text-amber-800 dark:text-amber-300">
              <Icon icon="solar:danger-triangle-bold-duotone" className="w-5 h-5 shrink-0" />
              <span>
                Vazifa yakunlangandan keyin ma'lumot (stavka yoki xodimlar haqi) o'zgargan. Yozilgan bonus:{' '}
                <b>{fmt(s.bonusUzs)} so'm</b>, quyidagi joriy ma'lumot bo'yicha: <b>{fmt(b.bonusUzs)} so'm</b>.
              </span>
            </div>
          )}

          {!b ? (
            <>
              <p className="m-0 text-sm">
                Batafsil qatorlarni qayta tiklab bo'lmadi (mijozdan xodim biriktirilishi yoki shartnoma turi o'zgargan). Yozilgan summalar:
              </p>
              <Step n={1} title="Shartnoma summasi" sign="+" amount={s.dealAmountUzs} />
              <Step n={2} title="Soliq" sign="−" amount={s.taxUzs} />
              <Step n={3} title="Sertifikatchi xarajatlari" sign="−" amount={s.certifierFeeUzs} />
              <Step n={4} title="Boshqa xodimlar haqi" sign="−" amount={s.otherWorkersFeeUzs} />
              <Step n={5} title="Sof foyda" sign="=" amount={s.profitUzs} />
              <Step n={6} title="Bonus" sign="=" amount={s.bonusUzs} />
            </>
          ) : (
            <>
              <Step n={1} title="Shartnoma summasi" sign="+" amount={b.deal.amountUzs}>
                <Row label="Shartnoma turi" value={CONTRACT_LABELS[b.contractPaymentType]} />
                {b.deal.amount != null && b.deal.currency && b.deal.currency !== 'UZS' && (
                  <Row
                    label="Hisob"
                    value={`${fmtRate(b.deal.amount)} ${b.deal.currency}${b.deal.exchangeRate ? ` × ${fmtRate(b.deal.exchangeRate)}` : ''}`}
                  />
                )}
              </Step>

              <Step n={2} title={`Soliq (${fmtRate(b.tax.ratePercent)}%)`} sign="−" amount={b.tax.amountUzs}>
                {b.contractPaymentType === 'CASH_ONLY' ? (
                  <p>100% naqt shartnomada soliq olinmaydi.</p>
                ) : (
                  <Row
                    label={b.contractPaymentType === 'MIXED' ? 'Perechisleniya qismi × stavka' : 'Shartnoma summasi × stavka'}
                    value={`${fmt(b.tax.baseUzs)} × ${fmtRate(b.tax.ratePercent)}%`}
                  />
                )}
              </Step>

              <Step n={3} title="Sertifikatchi xarajatlari" sign="−" amount={b.certifier.amountUzs}>
                <Row label="ST-1" value={`${fmt(b.certifier.st1Uzs)} so'm`} />
                <Row label="FITO" value={`${fmt(b.certifier.fitoUzs)} so'm`} />
                <Row label="AKT" value={`${fmt(b.certifier.aktUzs)} so'm`} />
                <Row label="Fumigatsiya" value={`${fmt(b.certifier.fumigationUzs)} so'm`} />
                <p className="pt-1">
                  {b.certifier.configCreatedAt
                    ? `Filial stavkalari, ${fmtDate(b.certifier.configCreatedAt)} dagi sozlama`
                    : "Filial uchun sertifikatchi stavkalari sozlanmagan"}
                </p>
              </Step>

              <Step n={4} title="Boshqa xodimlar haqi" sign="−" amount={b.otherWorkers.amountUzs}>
                {b.otherWorkers.lines.length === 0 ? (
                  <p>Bu vazifa bo'yicha xodimlar haqi yozilmagan.</p>
                ) : (
                  b.otherWorkers.lines.map((l) => (
                    <Row
                      key={l.kpiLogId}
                      label={
                        <span>
                          {l.userName || `#${l.userId}`} · {l.stageName}
                          {l.excludedReason && <span className="block text-xs">{EXCLUDED_LABELS[l.excludedReason]}</span>}
                        </span>
                      }
                      value={
                        <span className={l.excludedReason ? 'line-through' : ''}>
                          {l.currency && l.currency !== 'UZS' ? `${fmtRate(l.amount)} ${l.currency} → ` : ''}
                          {l.amountUzs != null ? `${fmt(l.amountUzs)} so'm` : '—'}
                        </span>
                      }
                    />
                  ))
                )}
              </Step>

              <Step n={5} title="Sof foyda" sign="=" amount={b.profitUzs}>
                <Row
                  label="1 − 2 − 3 − 4"
                  value={`${fmt(b.deal.amountUzs)} − ${fmt(b.tax.amountUzs)} − ${fmt(b.certifier.amountUzs)} − ${fmt(b.otherWorkers.amountUzs)}`}
                />
                {b.profitBeforeClampUzs < 0 && (
                  <p className="text-amber-700 dark:text-amber-400">
                    Natija manfiy ({fmt(b.profitBeforeClampUzs)} so'm) — foyda 0 deb olinadi.
                  </p>
                )}
              </Step>

              <div className="rounded-xl border-2 border-emerald-200 dark:border-emerald-800 bg-emerald-50/60 dark:bg-emerald-900/20 p-4 flex items-center justify-between gap-3">
                <div>
                  <div className="font-bold text-gray-800 dark:text-gray-100">Bonus</div>
                  <div className="text-sm text-gray-500 dark:text-gray-400">
                    Sof foydaning {fmtRate(b.bonusSharePercent)}%: {fmt(b.profitUzs)} × {fmtRate(b.bonusSharePercent)}%
                  </div>
                </div>
                <span className="text-xl font-bold text-emerald-600 dark:text-emerald-400 whitespace-nowrap">{fmt(b.bonusUzs)} so'm</span>
              </div>
            </>
          )}
    </div>
  );
}
