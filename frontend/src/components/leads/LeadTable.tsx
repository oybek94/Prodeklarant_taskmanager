import type { ReactNode } from 'react';
import { Icon } from '@iconify/react';
import { Link, useNavigate } from 'react-router-dom';
import { dialNumber, formatDateTime, nextCall } from './leadCall';
import { stageOf, type Lead, type LeadStage } from './leadStages';
import { DANGER, LINK, MUTED } from '../common/ui';

export type SortField = '' | 'companyName' | 'region' | 'estimatedExportVolume' | 'stage' | 'nextCallAt';
export interface LeadSort { sortField: SortField; sortOrder: 'asc' | 'desc' }

interface Props extends LeadSort {
  leads: Lead[];
  selected: number[];
  onSelect: (ids: number[]) => void;
  onSort: (sort: LeadSort) => void;
  /** "Mijoz" bosqichida: nechta yuk bergani */
  showShipments: boolean;
}

const CELL = 'px-2.5 py-3 align-top';
// Tor ekranda jadval yonga surilganda ham firma nomi joyida qoladi
const PINNED = 'sticky z-10 bg-white dark:bg-gray-800 transition-colors group-hover:bg-[#F4F6F9] dark:group-hover:bg-gray-700';
// Chiziq soya bilan: yopishgan katakning border'i jadval surilganda joyida qolib ketadi
const PINNED_EDGE = 'max-xl:shadow-[1px_0_0_#E3E6EB] dark:max-xl:shadow-[1px_0_0_#444444]';
const Empty = () => <span className={MUTED}>—</span>;

function StageBadge({ stage }: { stage: LeadStage }) {
  const { label, icon, tone } = stageOf(stage);
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-0.5 text-xs font-semibold ${tone}`}>
      <Icon icon={icon} className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      {label}
    </span>
  );
}

export default function LeadTable({ leads, selected, onSelect, sortField, sortOrder, onSort, showShipments }: Props) {
  const navigate = useNavigate();
  const now = new Date();
  const allSelected = leads.length > 0 && selected.length === leads.length;

  const sortable = (field: SortField, label: string, className = '') => {
    const active = sortField === field;
    return (
      <th scope="col" aria-sort={active ? (sortOrder === 'asc' ? 'ascending' : 'descending') : undefined} className={`p-0 text-left font-semibold ${className}`}>
        <button
          type="button"
          onClick={() => onSort({ sortField: field, sortOrder: active && sortOrder === 'asc' ? 'desc' : 'asc' })}
          className={`group/sort flex w-full items-center gap-1 px-2.5 py-3 text-left font-semibold transition-colors hover:text-[#151A22] dark:hover:text-white ${active ? LINK : ''}`}
        >
          {label}
          <Icon
            icon={!active ? 'solar:sort-vertical-bold-duotone' : sortOrder === 'asc' ? 'solar:alt-arrow-up-bold-duotone' : 'solar:alt-arrow-down-bold-duotone'}
            className={`h-3.5 w-3.5 shrink-0 ${active ? '' : 'can-hover:opacity-0 group-hover/sort:opacity-100 group-focus-visible/sort:opacity-100'}`}
            aria-hidden="true"
          />
        </button>
      </th>
    );
  };
  const plain = (label: string) => <th scope="col" className="px-2.5 py-3 text-left font-semibold">{label}</th>;

  const twoLines = (main: ReactNode, second?: ReactNode) => (
    <>
      <span className="block [overflow-wrap:anywhere]">{main || <Empty />}</span>
      {second && <span className={`mt-0.5 line-clamp-2 text-[13px] leading-[18px] [overflow-wrap:anywhere] ${MUTED}`}>{second}</span>}
    </>
  );

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[940px] table-fixed border-collapse text-sm leading-5">
        <colgroup>
          <col className="w-11" />
          <col className="w-[20%]" />
          <col className="w-[14%]" />
          <col className="w-[11%]" />
          <col className="w-[13%]" />
          <col className="w-[14%]" />
          <col className="w-[12%]" />
          <col className="w-[16%]" />
          {showShipments && <col className="w-[7%]" />}
        </colgroup>
        <thead className={`border-b border-[#E3E6EB] text-xs dark:border-gray-700 ${MUTED}`}>
          <tr>
            <th scope="col" className={`left-0 p-0 ${PINNED}`}>
              <label className="flex h-11 cursor-pointer items-center justify-center">
                <input
                  type="checkbox"
                  aria-label="Sahifadagi barcha lidlarni tanlash"
                  ref={(el) => { if (el) el.indeterminate = selected.length > 0 && !allSelected; }}
                  checked={allSelected}
                  onChange={(e) => onSelect(e.target.checked ? leads.map((lead) => lead.id) : [])}
                  className="h-4 w-4 cursor-pointer accent-[#004E98]"
                />
              </label>
            </th>
            {sortable('companyName', 'Firma', `left-11 ${PINNED} ${PINNED_EDGE}`)}
            {plain('Telefon')}
            {sortable('region', 'Manzil')}
            {sortable('estimatedExportVolume', 'Eksport hajmi')}
            {sortable('stage', 'Holat')}
            {sortable('nextCallAt', "Keyingi qo'ng'iroq")}
            {plain('Oxirgi izoh')}
            {showShipments && <th scope="col" className="px-2.5 py-3 text-right font-semibold">Yuklar</th>}
          </tr>
        </thead>
        <tbody className="divide-y divide-[#E3E6EB] dark:divide-gray-700">
          {leads.map((lead) => {
            const call = nextCall(lead, now);
            const last = lead.activities[0];
            const volume = Number(lead.estimatedExportVolume);
            const isSelected = selected.includes(lead.id);
            return (
              <tr
                key={lead.id}
                onClick={(e) => {
                  if (!(e.target as HTMLElement).closest('label, a')) navigate(`/leads/${lead.id}`);
                }}
                className="group cursor-pointer transition-colors hover:bg-[#F4F6F9] dark:hover:bg-gray-700"
              >
                <td className={`left-0 p-0 align-top ${PINNED}`}>
                  <label className="flex h-11 cursor-pointer items-center justify-center">
                    <input
                      type="checkbox"
                      aria-label={`Tanlash: ${lead.companyName}`}
                      checked={isSelected}
                      onChange={() => onSelect(isSelected ? selected.filter((id) => id !== lead.id) : [...selected, lead.id])}
                      className="h-4 w-4 cursor-pointer accent-[#004E98]"
                    />
                  </label>
                </td>
                <td className={`left-11 ${CELL} ${PINNED} ${PINNED_EDGE}`}>
                  {twoLines(<Link to={`/leads/${lead.id}`} className="font-semibold text-[#151A22] hover:underline dark:text-gray-100">{lead.companyName}</Link>, lead.contactPerson)}
                </td>
                <td className={CELL}>
                  {twoLines(lead.phone && (
                    <a href={`tel:${dialNumber(lead.phone)}`} target="_top" rel="noopener noreferrer" aria-label={`Qo'ng'iroq qilish: ${lead.companyName}, ${lead.phone}`} className={`font-semibold hover:underline ${LINK}`}>
                      {lead.phone}
                    </a>
                  ))}
                </td>
                <td className={CELL}>{twoLines(lead.region, lead.district)}</td>
                <td className={CELL}>
                  {twoLines(
                    lead.estimatedExportVolume && (Number.isNaN(volume) ? lead.estimatedExportVolume : Math.round(volume).toLocaleString('ru-RU')),
                    [lead.exportedCountries, lead.partners].filter(Boolean).join(' · '),
                  )}
                </td>
                <td className={CELL}>
                  <StageBadge stage={lead.stage} />
                  {lead.assignedTo && <span className={`mt-1 block text-[13px] leading-[18px] ${MUTED}`}>{lead.assignedTo.name}</span>}
                </td>
                <td className={CELL}>
                  {call && lead.nextCallAt
                    ? twoLines(<span className={call.late ? `font-semibold ${DANGER}` : ''}>{call.text}</span>, call.text.endsWith('kechikdi') && formatDateTime(lead.nextCallAt))
                    : <Empty />}
                </td>
                <td className={CELL}>
                  {last ? (
                    <>
                      <span className="line-clamp-2 text-[13px] leading-[18px] [overflow-wrap:anywhere]" title={last.note ?? undefined}>{last.note || 'Izohsiz'}</span>
                      <span className={`mt-0.5 block text-xs ${MUTED}`}>{formatDateTime(last.createdAt)}</span>
                    </>
                  ) : <Empty />}
                </td>
                {showShipments && <td className={`${CELL} text-right font-semibold tabular-nums`}>{lead.invoicesCount ?? 0}</td>}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
