import { useState, useEffect, useCallback } from 'react';
import type { InvoicesFilters, InvoiceStatusTab } from '../components/invoices/types';

export const useInvoiceFilters = () => {
  const [currentPage, setCurrentPage] = useState<number>(() => {
    const saved = Number(sessionStorage.getItem('invoices_currentPage'));
    return Number.isInteger(saved) && saved > 0 ? saved : 1;
  });

  const [searchQuery, saveSearchQuery] = useState<string>(() => {
    return sessionStorage.getItem('invoices_searchQuery') || '';
  });

  const [filters, saveFilters] = useState<InvoicesFilters>(() => {
    const saved = sessionStorage.getItem('invoices_filters');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        // ignore
      }
    }
    return { branchId: '', clientId: '', startDate: '', endDate: '' };
  });

  const [statusTab, saveStatusTab] = useState<InvoiceStatusTab>(() => {
    const saved = sessionStorage.getItem('invoices_statusTab');
    return saved === 'run' || saved === 'err' || saved === 'done' ? saved : '';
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

  const hasActiveFilters = Boolean(
    searchQuery.trim() ||
    statusTab ||
    filters.branchId ||
    filters.clientId ||
    filters.startDate ||
    filters.endDate
  );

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
  };
};
