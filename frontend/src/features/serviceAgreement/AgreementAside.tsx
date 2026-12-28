import type { ReactNode } from 'react';
import { Icon } from '@iconify/react';
import { CARD, DANGER, LINK, MUTED } from '../../components/common/ui';
import { formatAmount } from '../../utils/currencyFormatting';
import { formatDateOnly } from '../../utils/dateFormatting';
import { EXECUTOR_ROWS, missingExecutor } from './agreementForm';
import { PAYMENT_MODEL_LABEL, type ServiceAgreement } from './types';

interface Props {
  form: ServiceAgreement;
  /** Sozlamalardagi rekvizitlar so'rovi yiqildi: "to'ldirilmagan" emas, "yuklanmagan" */
  settingsFailed: boolean;
  onRetrySettings: () => void;
  /** Saqlash, PDF va tugatish tugmalari */
  children: ReactNode;
}

const CAUTION = 'text-amber-800 dark:text-amber-300';

export default function AgreementAside({ form, settingsFailed, onRetrySettings, children }: Props) {
  const missing = missingExecutor(form);
  const price = form.pricingMode === 'FIXED'
    ? Number(form.mainTariffUzs) > 0 ? formatAmount(Number(form.mainTariffUzs), 'UZS') : '—'
    : Number(form.mainTariffBhm) > 0 ? `${Number(form.mainTariffBhm)} BHM` : '—';

  return (
    <aside className="flex flex-col gap-4 lg:sticky lg:top-4">
      <div className={`${CARD} flex flex-col gap-4`}>
        <dl className="m-0 flex flex-col gap-2.5 text-sm">
          {[
            ['Mijoz', form.customerName || '—'],
            ['Sana', form.agreementDate ? formatDateOnly(form.agreementDate) : '—'],
            ["To'lov", PAYMENT_MODEL_LABEL[form.paymentModel]],
            ['BYuD narxi', price],
          ].map(([label, value]) => (
            <div key={label} className="flex justify-between gap-3">
              <dt className={`shrink-0 ${MUTED}`}>{label}</dt>
              <dd className="m-0 min-w-0 text-right font-semibold [overflow-wrap:anywhere] tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
        {children}
      </div>

      {/* Bajaruvchi ustuni qo'lda tahrirlanmaydi: manba Sozlamalar bo'limi */}
      <details open={missing.length > 0 || undefined} className={`${CARD} group p-0!`}>
        <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-2 rounded-2xl px-4 text-sm font-semibold [&::-webkit-details-marker]:hidden">
          Bajaruvchi rekvizitlari
          <span className={`inline-flex items-center gap-1 text-[13px] font-medium ${missing.length > 0 ? CAUTION : 'text-emerald-700 dark:text-emerald-400'}`}>
            {missing.length > 0 ? `${missing.length} tasi yo'q` : "To'liq"}
            <Icon icon="solar:alt-arrow-down-bold-duotone" className={`h-5 w-5 transition-transform group-open:rotate-180 ${MUTED}`} aria-hidden="true" />
          </span>
        </summary>
        <div className="flex flex-col gap-3 px-4 pb-4">
          {missing.length > 0 && (settingsFailed ? (
            <div role="alert" className={`text-[13px] ${DANGER}`}>
              Rekvizitlarni Sozlamalardan yuklab bo'lmadi.
              <button type="button" onClick={onRetrySettings} className={`block h-11 text-sm font-semibold ${LINK}`}>Qayta urinish</button>
            </div>
          ) : (
            <p className={`m-0 text-[13px] ${CAUTION}`}>Yo'q qatorlar shartnomada chiziqcha bo'lib chiqadi. Sozlamalardagi umumiy ma'lumotlarda to'ldirib, sahifani yangilang.</p>
          ))}
          <dl className="m-0 flex flex-col gap-1.5 text-[13px]">
            {EXECUTOR_ROWS.map(([label, key]) => (
              <div key={key} className="flex gap-2">
                <dt className={`w-24 shrink-0 ${MUTED}`}>{label}</dt>
                <dd className={`m-0 min-w-0 [overflow-wrap:anywhere] ${form[key]?.trim() ? '' : DANGER}`}>{form[key]?.trim() || "yo'q"}</dd>
              </div>
            ))}
          </dl>
        </div>
      </details>
    </aside>
  );
}
