import { useState } from 'react';
import { ResourceCard } from '../common/ResourceCard';
import { DANGER, MUTED, SECONDARY } from '../common/ui';
import { useResource } from '../common/useResource';
import { RecordsWindow } from './RecordsWindow';
import { dateText, givenText, joined, money, rangeText, type Balance } from './profileText';

/** Sahifaning asosiy javobi: qancha qoldi va u nimadan chiqdi. Doim mavsum boshidan, tanlangan davrga bog'liq emas */
export function BalanceCard({ workerId, isAdminWorker }: { workerId: number; isAdminWorker: boolean }) {
  const resource = useResource<Balance>(`/workers/${workerId}/balance`);
  const [open, setOpen] = useState(false);
  const count = resource.data?.payments.length ?? 0;

  return (
    <>
      <ResourceCard
        title="Qolgan haq"
        hint={resource.data ? `Mavsum boshidan: ${rangeText(resource.data.since)}` : 'Mavsum boshidan'}
        resource={resource}
        action={count > 0 && <button type="button" onClick={() => setOpen(true)} className={SECONDARY}>To'lovlar tarixi <span className={`font-normal ${MUTED}`}>{count}</span></button>}
      >
        {({ earned, paid, fines, left, currency }) => {
          const parts = [
            { label: 'Ishlangan', sign: '', value: earned, tone: '' },
            { label: "To'langan", sign: '−', value: paid, tone: '' },
            { label: 'Jarima', sign: '−', value: fines, tone: fines > 0 ? DANGER : '' },
          ];
          return (
            <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-4">
              <div>
                <p className="m-0 text-[34px] leading-10 font-bold tracking-tight tabular-nums">{money(Math.abs(left), currency)}</p>
                {left < 0 && <p className="m-0 mt-1 text-sm font-medium">Ortiqcha to'langan: berilgan pul ishlanganidan ko'p</p>}
                {left === 0 && <p className={`m-0 mt-1 text-sm ${MUTED}`}>{isAdminWorker && earned === 0 ? 'Admin bajargan ish uchun ish haqi hisoblanmaydi' : "Hammasi to'langan"}</p>}
              </div>
              <dl className="m-0 flex flex-wrap gap-x-7 gap-y-3 max-sm:w-full max-sm:flex-col max-sm:gap-y-1.5">
                {parts.map(({ label, sign, value, tone }) => (
                  <div key={label} className="max-sm:flex max-sm:justify-between max-sm:gap-4">
                    <dt className={`text-[13px] ${MUTED}`}>{label}</dt>
                    <dd className={`m-0 text-base font-semibold tabular-nums ${tone}`}>{value !== 0 && sign}{money(value, currency)}</dd>
                  </div>
                ))}
              </dl>
            </div>
          );
        }}
      </ResourceCard>
      {open && (
        <RecordsWindow
          title="To'lovlar tarixi: mavsum boshidan"
          icon="solar:wallet-money-bold-duotone"
          resource={{ ...resource, data: resource.data?.payments }}
          toItem={(p) => ({ key: p.id, title: p.comment || "Ish haqi", meta: joined(dateText(p.date), givenText(p)), amount: money(p.amount, resource.data!.currency) })}
          total={() => `jami ${money(resource.data!.paid, resource.data!.currency)}`}
          empty="Mavsum boshidan to'lov bo'lmagan."
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}
