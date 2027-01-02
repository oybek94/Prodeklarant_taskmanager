import { useState, useCallback, useRef } from 'react';
import apiClient from '../lib/api';
import { apiErrorMessage } from '../utils/apiErrorMessage';
import type { Invoice, Client, Branch, Contract, InvoicesFilters, InvoiceStatusTab, InvoiceStats } from '../components/invoices/types';

export const useInvoiceData = () => {
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [clients, setClients] = useState<Client[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  
  const [contracts, setContracts] = useState<Contract[]>([]);
  const [loadingContracts, setLoadingContracts] = useState(false);
  
  const [stats, setStats] = useState<InvoiceStats | null>(null);
  const [totalCount, setTotalCount] = useState(0);
  const [totalPagesServer, setTotalPagesServer] = useState(1);
  const [loadError, setLoadError] = useState<string | null>(null);
  const hasLoadedRef = useRef(false);
  // Faqat oxirgi so'rovning javobi olinadi: kech kelgan eskisi yangi tab yoki sahifani bosib ketmasin
  const latestRequest = useRef(0);
  /** Ekrandagi qatorlar qaysi so'rovniki */
  const shownQuery = useRef<string | null>(null);

  const loadInvoices = useCallback(async (
    currentPage: number,
    PAGE_SIZE: number,
    searchQuery: string,
    filters: InvoicesFilters,
    statusTab: InvoiceStatusTab,
    isBackground = false
  ) => {
    const params = new URLSearchParams({
      page: currentPage.toString(),
      limit: PAGE_SIZE.toString(),
    });
    if (searchQuery.trim()) params.append('search', searchQuery.trim());
    if (statusTab) params.append('status', statusTab);
    if (filters.branchId) params.append('branchId', filters.branchId);
    if (filters.clientId) params.append('clientId', filters.clientId);
    if (filters.startDate) params.append('startDate', filters.startDate);
    if (filters.endDate) params.append('endDate', filters.endDate);
    const query = params.toString();
    const request = ++latestRequest.current;

    try {
      if (!isBackground) setLoading(true);
      const response = await apiClient.get(`/invoices?${query}`);
      if (request !== latestRequest.current) return;

      if (response.data && response.data.pagination) {
        setInvoices(response.data.invoices);
        setStats(response.data.stats ?? null);
        setTotalCount(response.data.pagination.total);
        setTotalPagesServer(response.data.pagination.totalPages);
      } else if (Array.isArray(response.data)) {
        setInvoices(response.data);
        setTotalCount(response.data.length);
        setTotalPagesServer(Math.max(1, Math.ceil(response.data.length / PAGE_SIZE)));
      } else {
        setInvoices([]);
        setTotalCount(0);
        setTotalPagesServer(1);
      }
      hasLoadedRef.current = true;
      shownQuery.current = query;
      setLoadError(null);
    } catch (error) {
      if (request !== latestRequest.current) return;
      console.error('Error loading invoices:', error);
      // Shu so'rovning eski javobi ekranda turgan bo'lsa qoladi; boshqa tab yoki sahifaniki bo'lsa olinadi.
      // Jami son va sahifalar o'zgarmaydi: qayta urinish o'sha sahifani ochadi
      if (shownQuery.current !== query) {
        setInvoices([]);
        shownQuery.current = null;
      }
      setLoadError(apiErrorMessage(error, 'Serverdan javob kelmadi'));
    } finally {
      if (request === latestRequest.current) setLoading(false);
    }
  }, []);

  const loadClients = useCallback(async () => {
    try {
      const response = await apiClient.get('/clients?selectList=true');
      if (Array.isArray(response.data)) {
        setClients(response.data);
      }
    } catch (error) {
      console.error('Error loading clients:', error);
      setClients([]);
    }
  }, []);

  const loadBranches = useCallback(async () => {
    try {
      const response = await apiClient.get('/branches');
      if (Array.isArray(response.data)) {
        setBranches(response.data);
      }
    } catch (error) {
      console.error('Error loading branches:', error);
      setBranches([]);
    }
  }, []);

  const loadContracts = useCallback(async (clientId: number) => {
    try {
      setLoadingContracts(true);
      const response = await apiClient.get(`/contracts/client/${clientId}?selectList=true`);
      if (Array.isArray(response.data)) {
        setContracts(response.data);
      } else {
        setContracts([]);
      }
    } catch (error) {
      console.error('Error loading contracts:', error);
      setContracts([]);
    } finally {
      setLoadingContracts(false);
    }
  }, []);

  return {
    invoices,
    stats,
    setInvoices,
    loading,
    loadError,
    clients,
    branches,
    contracts,
    setContracts,
    loadingContracts,
    totalCount,
    totalPagesServer,
    hasLoadedRef,
    loadInvoices,
    loadClients,
    loadBranches,
    loadContracts,
  };
};
