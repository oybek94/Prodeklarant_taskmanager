import { useState } from 'react';
import { ResourceCard } from '../common/ResourceCard';
import { MUTED, SECONDARY } from '../common/ui';
import { useResource } from '../common/useResource';
import { BonusDetailWindow } from './BonusDetailWindow';
import { dateText, joined, money } from './profileText';

interface ClientBonus { id: number; taskTitle?: string; clientName?: string; bonusUzs: number; createdAt: string }
interface ClientBonuses { totalBonusUzs: number; paidBonusUzs: number; balanceBonusUzs: number; bonuses: ClientBonus[] }

const STEP = 10;

/** Biriktirilgan mijozlardan tushgan bonus. Bonusi yo'q xodimda karta chiqmaydi, lekin yuklash xatosi ko'rinadi */
export function BonusCard({ workerId }: { workerId: number }) {
  const resource = useResource<ClientBonuses>(`/workers/${workerId}/client-bonuses`);
  const [shown, setShown] = useState(STEP);
  const [openId, setOpenId] = useState<number | null>(null);
  const { data, status } = resource;
  if (status !== 'error' && (!data || (data.bonuses.length === 0 && data.paidBonusUzs === 0))) return null;

  return (
    <>
      <ResourceCard title="Mijoz bonusi" hint="Biriktirilgan mijozlardan. Qolgan haqqa qo'shilmaydi, alohida to'lanadi" resource={resource}>
        {({ totalBonusUzs, paidBonusUzs, balanceBonusUzs, bonuses }) => (
          <>
            <p className="m-0 text-xl leading-7 font-bold tracking-tight tabular-nums">{money(balanceBonusUzs)} <span className={`text-sm font-normal tracking-normal ${MUTED}`}>qoldi</span></p>
            <p className={`m-0 text-[13px] tabular-nums ${MUTED}`}>Jami {money(totalBonusUzs)}, to'langan {money(paidBonusUzs)}</p>
            <ul className="m-0 mt-3 list-none border-t border-[#E3E6EB] p-0 dark:border-gray-700">
              {bonuses.slice(0, shown).map((bonus) => (
                <li key={bonus.id} className="border-b border-[#E3E6EB] last:border-b-0 dark:border-gray-700">
                  <button type="button" onClick={() => setOpenId(bonus.id)} className="-mx-2 w-[calc(100%+16px)] rounded-lg px-2 py-2.5 text-left text-sm transition-colors hover:bg-[#F4F6F9] dark:hover:bg-gray-700">
                    <span className="flex items-baseline justify-between gap-4">
                      <span className="min-w-0 font-medium [overflow-wrap:anywhere]">{bonus.clientName || 'Mijoz'}</span>
                      <span className="shrink-0 font-semibold tabular-nums">{money(bonus.bonusUzs)}</span>
                    </span>
                    <span className={`mt-0.5 block text-[13px] ${MUTED}`}>{joined(bonus.taskTitle, dateText(bonus.createdAt))}<span className="sr-only">. Hisob-kitobini ko'rish</span></span>
                  </button>
                </li>
              ))}
            </ul>
            {bonuses.length > shown && (
              <button type="button" onClick={() => setShown(shown + STEP)} className={`${SECONDARY} mt-3 w-full`}>Yana {Math.min(STEP, bonuses.length - shown)} ta ko'rsatish (jami {bonuses.length} ta)</button>
            )}
          </>
        )}
      </ResourceCard>
      {openId !== null && <BonusDetailWindow workerId={workerId} bonusId={openId} onClose={() => setOpenId(null)} />}
    </>
  );
}
