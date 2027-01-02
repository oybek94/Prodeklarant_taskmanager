import { useState, useEffect, useCallback, useMemo } from 'react';
import { EMPTY_FILTERS, INVOICE_STATUS_LABELS, activeFilterCount, type InvoicesFilters, type InvoiceStatusTab } from '../components/invoices/types';

/** `ownBranchOnly` — xodim faqat o'z filialini ko'radi: filial filtri (eskisi saqlangan bo'lsa ham) qo'llanmaydi */
export const useInvoiceFilters = (ownBranchOnly: boolean) => {
  const [currentPage, setCurrentPage] = useState<number>(() => {
    const saved = Number(sessionStorage.getItem('invoices_currentPage'));
    return Number.isInteger(saved) && saved > 0 ? saved : 1;
  });

  const [searchQuery, saveSearchQuery] = useState<string>(() => {
    return sessionStorage.getItem('invoices_searchQuery') || '';
  });

  const [savedFilters, saveFilters] = useState<InvoicesFilters>(() => {
    const saved = sessionStorage.getItem('invoices_filters');
    if (saved) {
      try {
        return { ...EMPTY_FILTERS, ...JSON.parse(saved) };
      } catch {
        // buzilgan yozuv: filtrsiz ochiladi
      }
    }
    return EMPTY_FILTERS;
  });
  const filters = useMemo(() => (ownBranchOnly ? { ...savedFilters, branchId: '' } : savedFilters), [ownBranchOnly, savedFilters]);

  const [statusTab, saveStatusTab] = useState<InvoiceStatusTab>(() => {
    const saved = sessionStorage.getItem('invoices_statusTab');
    return saved && saved in INVOICE_STATUS_LABELS ? (saved as InvoiceStatusTab) : '';
  });

  const [showFiltersPanel, setShowFiltersPanel] = useState(false);

  useEffect(() => {
    sessionStorage.setItem('invoices_currentPage', currentPage.toString());
  }, [currentPage]);

  useEffect(() => {
    sessionStorage.setItem('invoices_searchQuery', searchQuery);
  }, [searchQuery]);

  useEffect(() => {
    sessionStorage.setItem('invoices_statusTab', statusTab);
  }, [statusTab]);

  useEffect(() => {
    sessionStorage.setItem('invoices_filters', JSON.stringify(filters));
  }, [filters]);

  // Birinchi sahifaga faqat xodim o'zi filtrlaganda qaytiladi. Effektda qilinsa, invoysdan
  // «Orqaga» qaytganda ham ishlab ketib, xodim turgan sahifani yo'qotardi
  const setSearchQuery = useCallback((value: string) => { saveSearchQuery(value); setCurrentPage(1); }, []);
  const setStatusTab = useCallback((value: InvoiceStatusTab) => { saveStatusTab(value); setCurrentPage(1); }, []);
  const setFilters = useCallback((value: InvoicesFilters) => { saveFilters(value); setCurrentPage(1); }, []);
  const clearAll = useCallback(() => { setSearchQuery(''); setStatusTab(''); setFilters(EMPTY_FILTERS); }, [setSearchQuery, setStatusTab, setFilters]);

  const hasActiveFilters = Boolean(searchQuery.trim() || statusTab) || activeFilterCount(filters) > 0;

  return {
    currentPage,
    setCurrentPage,
    searchQuery,
    setSearchQuery,
    filters,
    setFilters,
    statusTab,
    setStatusTab,
    showFiltersPanel,
    setShowFiltersPanel,
    hasActiveFilters,
    clearAll,
  };
};
