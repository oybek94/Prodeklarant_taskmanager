import { useEffect, useRef, type ReactNode } from 'react';
import { Icon } from '@iconify/react';
import DateInput from '../DateInput';
import ClientPicker from '../common/ClientPicker';
import { Modal } from '../common/Modal';
import { Field } from '../common/formFields';
import { INPUT, LINK, PRIMARY, SECONDARY } from '../common/ui';
import { EMPTY_FILTERS, activeFilterCount, datesReversed, type Branch, type InvoicesFilters, type ListState } from './types';

interface Props {
  id: string;
  isMobile: boolean;
  filters: InvoicesFilters;
  setFilters: (filters: InvoicesFilters) => void;
  branches: Branch[];
  branchesState: ListState;
  onRetryBranches: () => void;
  /** Xodim faqat o'z filialini ko'radi: «Filial» tanlovi hech narsani o'zgartirmaydi */
  ownBranchOnly: boolean;
  /** Tanlangan mijozning nomi (ro'yxat yuklanguncha) */
  clientName: string | undefined;
  totalCount: number;
  loading: boolean;
  onOpenReport: () => void;
  onClose: () => void;
}

/** Filtrlar: kompyuterda ro'yxat ustida alohida qator (hech narsani yopmaydi), telefonda oyna */
export function InvoicesFilterPanel({
  id, isMobile, filters, setFilters, branches, branchesState, onRetryBranches, ownBranchOnly, clientName, totalCount, loading, onOpenReport, onClose,
}: Props) {
  const firstRef = useRef<HTMLDivElement>(null);
  // Ochgan xodim darrov tanlashga o'tadi; ro'yxati o'zi ochilib ketadigan maydon emas, birinchi maydon
  useEffect(() => { if (!isMobile) firstRef.current?.querySelector<HTMLElement>('select')?.focus({ preventScroll: true }); }, [isMobile]);

  const patch = (change: Partial<InvoicesFilters>) => setFilters({ ...filters, ...change });
  const reversed = datesReversed(filters);
  const clear = activeFilterCount(filters) > 0 && (
    <button type="button" onClick={() => setFilters(EMPTY_FILTERS)} className={SECONDARY}>Filtrni tozalash</button>
  );
  const report = (
    <button type="button" onClick={onOpenReport} disabled={totalCount === 0} className={SECONDARY}>
      <Icon icon="solar:file-download-bold-duotone" className="h-5 w-5" aria-hidden="true" />
      Hisobot ustunlarini tanlash
    </button>
  );

  const fields: ReactNode = (
    <div ref={firstRef} className={`grid gap-3 sm:grid-cols-2 ${ownBranchOnly ? 'lg:grid-cols-3' : 'lg:grid-cols-4'}`}>
      {!ownBranchOnly && (
        <Field
          label="Filial"
          hint={branchesState === 'failed' && <>Filiallar yuklanmadi. <button type="button" onClick={onRetryBranches} aria-label="Qayta urinish: filiallar" className={`font-semibold ${LINK}`}>Qayta urinish</button></>}
        >
          {(ids) => (
            <select {...ids} value={filters.branchId} onChange={(e) => patch({ branchId: e.target.value })} className={INPUT}>
              <option value="">Barcha filiallar</option>
              {branches.map((branch) => <option key={branch.id} value={String(branch.id)}>{branch.name}</option>)}
            </select>
          )}
        </Field>
      )}
      <Field label="Mijoz">
        {(ids) => <ClientPicker {...ids} allLabel="Barcha mijozlar" fallbackName={clientName} value={Number(filters.clientId)} onPick={(client) => patch({ clientId: client.id ? String(client.id) : '' })} />}
      </Field>
      <Field label="Sanadan">
        {(ids) => <DateInput id={ids.id} className={INPUT} value={filters.startDate} onChange={(startDate) => patch({ startDate })} />}
      </Field>
      <Field label="Sanagacha" error={reversed ? "Boshlanish sanasidan oldin bo'lib qoldi" : undefined}>
        {(ids) => <DateInput id={ids.id} errorId={ids['aria-describedby']} className={INPUT} value={filters.endDate} onChange={(endDate) => patch({ endDate })} />}
      </Field>
    </div>
  );

  if (isMobile) {
    return (
      <Modal
        title="Filtrlar"
        icon="solar:filter-bold-duotone"
        onClose={onClose}
        footer={<>
          {clear}
          <button type="button" onClick={onClose} className={PRIMARY}>{loading ? "Natijalarni ko'rish" : `Ko'rish (${totalCount} ta)`}</button>
        </>}
      >
        <div className="flex flex-col gap-4">{fields}{report}</div>
      </Modal>
    );
  }

  return (
    <div id={id} role="group" aria-label="Filtrlar" className="flex flex-col gap-3 border-b border-[#E3E6EB] bg-[#FAFBFC] font-['Onest',system-ui,sans-serif] px-5 py-4 dark:border-gray-700 dark:bg-gray-800/60">
      {fields}
      <div className="flex flex-wrap justify-end gap-2.5">{clear}{report}</div>
    </div>
  );
}
