import { useState, type ReactNode } from 'react';
import { Icon } from '@iconify/react';
import { DANGER, ICON_BUTTON, LINK, MUTED } from '../common/ui';

export interface PriceRecord {
  id: number;
  /** Tugma nomida va o'chirish savolida: "412 000 so'm" */
  name: string;
  value: ReactNode;
  since: string;
  note?: string | null;
  state: 'planned' | 'current' | 'past';
}

const ALWAYS_PAST = 1;

/** Narxning yo'li: rejadagi, amaldagi va oldingisi doim ko'rinadi, qolgani so'ralganda */
export function PriceTimeline({ records, onDelete }: { records: PriceRecord[]; onDelete: (record: PriceRecord) => void }) {
  const [open, setOpen] = useState(false);
  const past = records.filter(({ state }) => state === 'past');
  const hidden = past.slice(ALWAYS_PAST);
  const shown = open ? records : records.filter((record) => !hidden.includes(record));
  return (
    <>
      <ol className="m-0 flex list-none flex-col gap-1 p-0">
        {shown.map((record) => {
          const current = record.state === 'current';
          return (
            <li key={record.id} className={`flex items-start gap-3 rounded-xl py-2 pl-3 pr-1 ${current ? 'bg-[#EAF2FA] dark:bg-[#1D3A57]' : ''}`}>
              <div className="min-w-0 flex-1 py-1">
                <div className={`tabular-nums ${current ? 'text-2xl font-bold leading-8' : 'text-sm font-semibold'}`}>{record.value}</div>
                <p className={`m-0 mt-0.5 break-words text-[13px] ${current ? 'text-[#3D4654] dark:text-gray-200' : MUTED}`}>
                  <span className="font-semibold">{{ planned: 'Rejada', current: 'Amalda', past: 'Oldin' }[record.state]}</span>, {record.since}{record.note && ` · ${record.note}`}
                </p>
              </div>
              <button type="button" title="O'chirish" aria-label={`O'chirish: ${record.name}, ${record.since}`} onClick={() => onDelete(record)} className={`${ICON_BUTTON} ${DANGER}`}>
                <Icon icon="solar:trash-bin-trash-bold-duotone" className="h-5 w-5" aria-hidden="true" />
              </button>
            </li>
          );
        })}
      </ol>
      {hidden.length > 0 && (
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className={`h-11 px-3 text-sm font-semibold ${LINK}`}>
          {open ? 'Tarixni yopish' : `Butun tarix (yana ${hidden.length} ta)`}
        </button>
      )}
    </>
  );
}
