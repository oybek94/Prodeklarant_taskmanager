import { Icon } from '@iconify/react';
import { dialNumber, nextCall } from './leadCall';
import { stageOf, type Lead } from './leadStages';
import { DANGER, LINK, MUTED } from '../common/ui';

interface Props {
  leads: Lead[];
  /** null — tanlash rejimi o'chiq */
  selected: number[] | null;
  onSelect: (id: number, checked: boolean) => void;
  onOpen: (id: number) => void;
}

export default function LeadMobileList({ leads, selected, onSelect, onOpen }: Props) {
  const now = new Date();
  return (
    <ul className="m-0 list-none p-0 rounded-2xl border border-[#E3E6EB] dark:border-gray-700 bg-white dark:bg-gray-800 divide-y divide-[#E3E6EB] dark:divide-gray-700 overflow-hidden">
      {leads.map((lead) => {
        const call = nextCall(lead, now);
        const who = [lead.contactPerson, lead.district || lead.region].filter(Boolean).join(', ');
        const note = lead.activities[0]?.note;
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
              {note && <span className="block mt-1.5 text-sm leading-[19px] line-clamp-2 [overflow-wrap:anywhere]">{note}</span>}
              <span className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[13px] leading-[18px]">
                {call && <span className={`font-bold ${call.late ? DANGER : LINK}`}>{call.text}</span>}
                <span className={MUTED}>{stageOf(lead.stage).label}</span>
                {lead.stage === 'CLOSED_WON' && lead.invoicesCount !== undefined && <span className={MUTED}>{lead.invoicesCount} ta yuk</span>}
                {lead.assignedTo && <span className={MUTED}>{lead.assignedTo.name}</span>}
              </span>
            </button>
            {lead.phone && (
              <a
                href={`tel:${dialNumber(lead.phone)}`}
                target="_top"
                rel="noopener noreferrer"
                aria-label={`Qo'ng'iroq qilish: ${lead.companyName}, ${lead.phone}`}
                className={`w-[52px] h-[52px] mr-3.5 shrink-0 rounded-2xl inline-flex items-center justify-center text-[#FFFFFF] ${call?.late ? 'bg-[#B42318]' : 'bg-[#004E98] dark:bg-[#1D6DBB]'}`}
              >
                <Icon icon="solar:phone-bold-duotone" className="w-6 h-6" aria-hidden="true" />
              </a>
            )}
          </li>
        );
      })}
    </ul>
  );
}
