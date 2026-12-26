import { Icon } from '@iconify/react';
import { callLabel } from './leadCall';

export interface LeadRow {
  id: number;
  companyName: string;
  contactPerson: string | null;
  phone: string | null;
  region: string | null;
  district: string | null;
  nextCallAt: string | null;
  stageLabel: string;
  /** Ishi tugagan lidda qo'ng'iroq sanasi ko'rsatilmaydi */
  finished: boolean;
  note: string | null;
  shipments: number | null;
}

interface Props {
  rows: LeadRow[];
  /** null — tanlash rejimi o'chiq */
  selected: number[] | null;
  onSelect: (id: number, checked: boolean) => void;
  onOpen: (id: number) => void;
  dial: (phone: string) => string;
}

const MUTED = 'text-[#5B6472] dark:text-gray-400';

export default function LeadMobileList({ rows, selected, onSelect, onOpen, dial }: Props) {
  const now = new Date();
  return (
    <ul className="rounded-2xl border border-[#E3E6EB] dark:border-gray-700 bg-white dark:bg-gray-800 divide-y divide-[#E3E6EB] dark:divide-gray-700 overflow-hidden">
      {rows.map((lead) => {
        const call = lead.nextCallAt && !lead.finished ? callLabel(lead.nextCallAt, now) : null;
        const who = [lead.contactPerson, lead.district || lead.region].filter(Boolean).join(', ');
        return (
          <li key={lead.id} className="flex items-center">
            {selected && (
              <label className="self-stretch w-12 shrink-0 flex items-center justify-center">
                <input type="checkbox" aria-label={`Tanlash: ${lead.companyName}`} checked={selected.includes(lead.id)} onChange={(e) => onSelect(lead.id, e.target.checked)} className="w-5 h-5 accent-[#004E98]" />
              </label>
            )}
            <button type="button" onClick={() => onOpen(lead.id)} className={`flex-1 min-w-0 py-3.5 pr-3 text-left active:bg-[#F8F9FB] dark:active:bg-gray-700/50 ${selected ? '' : 'pl-3.5'}`}>
              <span className="block text-base leading-[21px] font-bold [overflow-wrap:anywhere]">{lead.companyName}</span>
              {who && <span className={`block mt-0.5 text-sm leading-[19px] ${MUTED}`}>{who}</span>}
              {lead.note && <span className="block mt-1.5 text-sm leading-[19px] line-clamp-2 [overflow-wrap:anywhere]">{lead.note}</span>}
              <span className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[13px] leading-[18px]">
                {call && <span className={`font-bold ${call.late ? 'text-[#B42318] dark:text-red-400' : 'text-[#004E98] dark:text-[#A9CEF5]'}`}>{call.text}</span>}
                <span className={MUTED}>{lead.stageLabel}</span>
                {lead.shipments !== null && <span className={MUTED}>{lead.shipments} ta yuk</span>}
              </span>
            </button>
            {lead.phone && (
              <a
                href={`tel:${dial(lead.phone)}`}
                target="_top"
                rel="noopener noreferrer"
                aria-label={`Qo'ng'iroq qilish: ${lead.companyName}, ${lead.phone}`}
                className={`w-[52px] h-[52px] mr-3.5 shrink-0 rounded-2xl inline-flex items-center justify-center text-[#FFFFFF] ${call?.late ? 'bg-[#B42318]' : 'bg-[#004E98] dark:bg-[#1D6DBB]'}`}
              >
                <Icon icon="solar:phone-bold-duotone" className="w-6 h-6" />
              </a>
            )}
          </li>
        );
      })}
    </ul>
  );
}
