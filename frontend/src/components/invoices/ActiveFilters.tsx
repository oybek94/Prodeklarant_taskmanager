import { Icon } from '@iconify/react';
import { formatDateOnly } from '../../utils/dateFormatting';
import { LINK } from '../common/ui';
import { EMPTY_FILTERS, type InvoicesFilters } from './types';

interface Props {
  isMobile: boolean;
  filters: InvoicesFilters;
  setFilters: (filters: InvoicesFilters) => void;
  branchName: string | undefined;
  clientName: string | undefined;
}

const dateText = ({ startDate, endDate }: InvoicesFilters): string =>
  startDate && endDate ? `${formatDateOnly(startDate)} – ${formatDateOnly(endDate)}`
    : startDate ? `${formatDateOnly(startDate)} dan` : `${formatDateOnly(endDate)} gacha`;

/** Yoqilgan filtrlar: nima bo'yicha saralangani ko'rinib turadi, bittalab olib tashlanadi */
export function ActiveFilters({ isMobile, filters, setFilters, branchName, clientName }: Props) {
  const chips: { text: string; off: Partial<InvoicesFilters> }[] = [
    ...(filters.branchId ? [{ text: `Filial: ${branchName ?? 'tanlangan'}`, off: { branchId: '' } }] : []),
    ...(filters.clientId ? [{ text: `Mijoz: ${clientName ?? 'tanlangan'}`, off: { clientId: '' } }] : []),
    ...(filters.startDate || filters.endDate ? [{ text: `Sana: ${dateText(filters)}`, off: { startDate: '', endDate: '' } }] : []),
  ];
  if (chips.length === 0) return null;

  return (
    <div role="group" aria-label="Yoqilgan filtrlar" className={`flex flex-wrap items-center gap-2 font-['Onest',system-ui,sans-serif] ${isMobile ? 'mb-3.5' : 'border-b border-[#E3E6EB] px-5 py-2.5 dark:border-gray-700'}`}>
      {chips.map(({ text, off }) => (
        <button
          key={text}
          type="button"
          onClick={() => setFilters({ ...filters, ...off })}
          aria-label={`Olib tashlash: ${text}`}
          title="Filtrni olib tashlash"
          className="flex min-h-9 max-w-full items-center gap-1.5 rounded-full bg-[#E6EEF7] py-1 pr-2 pl-3.5 text-left text-[13px] font-semibold text-[#004E98] transition-colors hover:bg-[#D6E4F2] dark:bg-[#004E98]/30 dark:text-[#A9CEF5] dark:hover:bg-[#004E98]/50 max-sm:min-h-11"
        >
          <span className="min-w-0 truncate">{text}</span>
          <Icon icon="solar:close-circle-bold-duotone" className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
        </button>
      ))}
      {chips.length > 1 && (
        <button type="button" onClick={() => setFilters(EMPTY_FILTERS)} className={`min-h-9 px-2 text-[13px] font-semibold max-sm:min-h-11 ${LINK}`}>Hammasini tozalash</button>
      )}
    </div>
  );
}
