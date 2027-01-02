import { useState, useCallback, useRef } from 'react';
import apiClient from '../lib/api';
import { apiErrorMessage } from '../utils/apiErrorMessage';
import type { Invoice, Client, Branch, Contract, InvoicesFilters, InvoiceStatusTab, InvoiceStats, InvoiceLists } from '../components/invoices/types';

export const useInvoiceData = () => {
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [clients, setClients] = useState<Client[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  
  const [contracts, setContracts] = useState<Contract[]>([]);
  const [lists, setLists] = useState<InvoiceLists>({ clients: 'loading', branches: 'loading', contracts: 'loading' });
  const latestContracts = useRef(0);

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
    setLists((prev) => ({ ...prev, clients: 'loading' }));
    try {
      const { data } = await apiClient.get<Client[]>('/clients?selectList=true');
      setClients(Array.isArray(data) ? data : []);
      setLists((prev) => ({ ...prev, clients: 'ready' }));
    } catch (error) {
      console.error('Error loading clients:', error);
      setLists((prev) => ({ ...prev, clients: 'failed' }));
    }
  }, []);

  const loadBranches = useCallback(async () => {
    setLists((prev) => ({ ...prev, branches: 'loading' }));
    try {
      const { data } = await apiClient.get<Branch[]>('/branches');
      setBranches(Array.isArray(data) ? data : []);
      setLists((prev) => ({ ...prev, branches: 'ready' }));
    } catch (error) {
      console.error('Error loading branches:', error);
      setLists((prev) => ({ ...prev, branches: 'failed' }));
    }
  }, []);

  /** null — mijoz tanlanmagan, ro'yxat kutilyapti. Oldingi mijozning kech kelgan javobi olinmaydi */
  const loadContracts = useCallback(async (clientId: number | null) => {
    const request = ++latestContracts.current;
    setContracts([]);
    setLists((prev) => ({ ...prev, contracts: 'loading' }));
    if (clientId === null) return;
    try {
      const { data } = await apiClient.get<Contract[]>(`/contracts/client/${clientId}?selectList=true`);
      if (request !== latestContracts.current) return;
      setContracts(Array.isArray(data) ? data : []);
      setLists((prev) => ({ ...prev, contracts: 'ready' }));
    } catch (error) {
      if (request !== latestContracts.current) return;
      console.error('Error loading contracts:', error);
      setLists((prev) => ({ ...prev, contracts: 'failed' }));
    }
  }, []);

  return {
    invoices,
    stats,
    loading,
    loadError,
    clients,
    branches,
    contracts,
    lists,
    totalCount,
    totalPagesServer,
    hasLoadedRef,
    loadInvoices,
    loadClients,
    loadBranches,
    loadContracts,
  };
};
