import { Icon } from '@iconify/react';
import { MUTED, SECONDARY } from '../common/ui';

interface Props {
  page: number;
  limit: number;
  total: number;
  onPage: (page: number) => void;
  /** Berilsa — sahifadagi lidlar sonini tanlash ham chiqadi */
  onLimit?: (limit: number) => void;
}

export default function LeadPager({ page, limit, total, onPage, onLimit }: Props) {
  const pageCount = Math.max(1, Math.ceil(total / limit));
  return (
    <nav aria-label="Sahifalar" className="flex flex-wrap items-center justify-between gap-3">
      <span className={`text-[13px] ${MUTED}`}>{Math.min(total, (page - 1) * limit + 1)}–{Math.min(total, page * limit)} / {total}</span>
      <div className="flex items-center gap-1.5">
        {onLimit && (
          <select aria-label="Sahifadagi lidlar soni" value={limit} onChange={(e) => onLimit(Number(e.target.value))} className={`${SECONDARY} px-3`}>
            {[25, 50, 100].map((size) => <option key={size} value={size}>{size} tadan</option>)}
          </select>
        )}
        {pageCount > 1 && (
          <>
            <button type="button" aria-label="Oldingi sahifa" disabled={page === 1} onClick={() => onPage(page - 1)} className={`${SECONDARY} w-11 px-0!`}><Icon icon="solar:alt-arrow-left-bold-duotone" className="w-5 h-5" aria-hidden="true" /></button>
            <select aria-label="Sahifa" value={page} onChange={(e) => onPage(Number(e.target.value))} className={`${SECONDARY} px-3`}>
              {Array.from({ length: pageCount }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1} / {pageCount}</option>)}
            </select>
            <button type="button" aria-label="Keyingi sahifa" disabled={page >= pageCount} onClick={() => onPage(page + 1)} className={`${SECONDARY} w-11 px-0!`}><Icon icon="solar:alt-arrow-right-bold-duotone" className="w-5 h-5" aria-hidden="true" /></button>
          </>
        )}
      </div>
    </nav>
  );
}
