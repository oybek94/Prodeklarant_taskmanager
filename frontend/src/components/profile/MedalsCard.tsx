import { useState } from 'react';
import { Icon } from '@iconify/react';
import { DISCONTINUED_MEDALS, formatPeriod, MEDAL_DETAILS, TIER_LABELS, type MedalType, type UserMedal } from '../../types/medals';
import { ResourceBody, ResourceCard } from '../common/ResourceCard';
import { MUTED } from '../common/ui';
import { useResource } from '../common/useResource';
import { money } from './profileText';

const TYPES = Object.keys(MEDAL_DETAILS) as MedalType[];

function MedalDetail({ type, periods }: { type: MedalType; periods: string[] }) {
  const { name, description, condition, tier, cashBonus, xpBonus } = MEDAL_DETAILS[type];
  return (
    <>
      <p className="m-0 font-semibold">{name} <span className={`font-normal ${MUTED}`}>· {TIER_LABELS[tier]}</span></p>
      <p className="m-0 mt-1">{description}</p>
      {DISCONTINUED_MEDALS.includes(type) ? <p className="m-0 mt-1.5">Bu medal endi berilmaydi</p> : (
        <>
          <p className="m-0 mt-1.5">Shart: {condition}</p>
          <p className="m-0 mt-1.5 font-medium tabular-nums">Mukofoti: {money(cashBonus)} va {xpBonus} XP</p>
        </>
      )}
      <p className={`m-0 mt-1.5 text-[13px] ${MUTED}`}>{periods.length > 0 ? `Olingan: ${periods.map(formatPeriod).join(', ')}` : 'Hali olinmagan'}</p>
    </>
  );
}

/** Medal bosilsa, qanday olinishi va mukofoti shu yerda ochiladi (telefonda ham) */
export function MedalsCard({ workerId }: { workerId: number }) {
  const medals = useResource<UserMedal[]>(`/medals/user/${workerId}/medals`);
  const bonus = useResource<{ earnedUzs: number; paidUzs: number; balanceUzs: number }>(`/medals/user/${workerId}/bonus`);
  const [chosen, setChosen] = useState<MedalType | null>(null);

  return (
    <ResourceCard title="Medallar" hint="Bossangiz, qanday olinishi va mukofoti chiqadi" resource={medals}>
      {(list) => {
        const periodsOf = (type: MedalType) => list.filter((medal) => medal.medalType === type).map(({ period }) => period);
        return (
          <div className="flex flex-col gap-4">
            <ul className="m-0 grid list-none grid-cols-4 gap-x-1 gap-y-2 p-0">
              {TYPES.filter((type) => !DISCONTINUED_MEDALS.includes(type) || periodsOf(type).length > 0).map((type) => {
                const { name, image } = MEDAL_DETAILS[type];
                const count = periodsOf(type).length;
                return (
                  <li key={type}>
                    <button
                      type="button"
                      aria-pressed={chosen === type}
                      onClick={() => setChosen(chosen === type ? null : type)}
                      className={`flex h-full w-full flex-col items-center gap-1 rounded-xl border px-0.5 py-2 text-center transition-colors ${chosen === type ? 'border-[#004E98] bg-[#EAF2FA] dark:border-[#8FBFEA] dark:bg-[#1D3A57]' : 'border-transparent hover:bg-[#F4F6F9] dark:hover:bg-gray-700'}`}
                    >
                      <span className={`flex h-14 w-14 items-center justify-center rounded-full border-[3px] ${count > 0 ? 'border-amber-400' : 'border-[#D5D9E0] dark:border-gray-600'}`}>
                        <img src={image} alt="" className={`h-full w-full object-contain p-1 ${count > 0 ? '' : 'opacity-60 grayscale'}`} />
                      </span>
                      <span className="text-xs leading-4 font-medium [overflow-wrap:anywhere]">{name}</span>
                      <span className={`mt-auto text-[11px] leading-4 ${count > 0 ? 'font-semibold' : MUTED}`}>{count > 0 ? `${count} marta` : 'Olinmagan'}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
            <div aria-live="polite" className="text-sm empty:hidden">
              {chosen && <div className="rounded-xl bg-[#F4F6F9] px-3.5 py-3 dark:bg-gray-900"><MedalDetail type={chosen} periods={periodsOf(chosen)} /></div>}
            </div>
            <div className="border-t border-[#E3E6EB] pt-3.5 dark:border-gray-700">
              <ResourceBody title="Medal bonusi" resource={bonus}>
                {({ earnedUzs, paidUzs, balanceUzs }) => (
                  <>
                    <p className="m-0 flex items-baseline justify-between gap-3 text-sm">
                      <span className="flex items-center gap-1.5"><Icon icon="solar:cup-star-bold-duotone" className={`h-4 w-4 ${MUTED}`} aria-hidden="true" />Medal bonusi qoldig'i</span>
                      <span className="shrink-0 font-semibold tabular-nums">{money(balanceUzs)}</span>
                    </p>
                    {earnedUzs > 0 && <p className={`m-0 mt-0.5 text-[13px] tabular-nums ${MUTED}`}>Jami {money(earnedUzs)}, to'langan {money(paidUzs)}. Qolgan haqqa qo'shilmaydi</p>}
                  </>
                )}
              </ResourceBody>
            </div>
          </div>
        );
      }}
    </ResourceCard>
  );
}
