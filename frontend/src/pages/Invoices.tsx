import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import apiClient from '../lib/api';
import { useAuth } from '../contexts/AuthContext';
import { useSocket } from '../contexts/SocketContext';
import { useIsMobile } from '../utils/useIsMobile';

import { useInvoiceData } from '../hooks/useInvoiceData';
import { useInvoiceFilters } from '../hooks/useInvoiceFilters';
import { useInvoiceSocket } from '../hooks/useInvoiceSocket';
import { useInvoiceReport, INVOICE_REPORT_COLUMNS, type InvoiceReportColumnKey } from '../hooks/useInvoiceReport';

import { InvoicesHeader } from '../components/invoices/InvoicesHeader';
import { InvoicesStats } from '../components/invoices/InvoicesStats';
import { InvoicesToolbar } from '../components/invoices/InvoicesToolbar';
import { InvoicesFilterPanel } from '../components/invoices/InvoicesFilterPanel';
import { InvoicesModalsManager } from '../components/invoices/InvoicesModalsManager';
import { InvoicesView } from '../components/invoices/InvoicesView';
import type { Invoice } from '../components/invoices/types';
import toast from 'react-hot-toast';
import { apiErrorMessage } from '../utils/apiErrorMessage';

const canEditInvoices = (role: string | undefined) => role === 'ADMIN' || role === 'MANAGER' || role === 'DEKLARANT';

const Invoices = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const canEdit = canEditInvoices(user?.role);
  const isMobile = useIsMobile();
  const socket = useSocket();

  // Custom hooks
  const {
    invoices,
    stats,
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
  } = useInvoiceData();

  const {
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
    hasActiveFilters
  } = useInvoiceFilters();

  const { exportInvoiceReport, reportLoading } = useInvoiceReport(filters, statusTab, searchQuery, branches, clients);
  const exportFullReport = () => {
    exportInvoiceReport(Object.fromEntries(Object.keys(INVOICE_REPORT_COLUMNS).map((k) => [k, true])) as Record<InvoiceReportColumnKey, boolean>);
  };

  // Initialize data
  useEffect(() => {
    loadClients();
    loadBranches();
  }, [loadClients, loadBranches]);

  // Load invoices with debounce
  const loadInvoicesDebounced = useCallback((isBackground = false) => {
    loadInvoices(currentPage, 20, searchQuery, filters, statusTab, isBackground);
  }, [currentPage, searchQuery, filters, statusTab, loadInvoices]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadInvoicesDebounced();
    }, 400);
    return () => clearTimeout(timer);
  }, [loadInvoicesDebounced]);

  // Saqlangan sahifa endi yo'q bo'lsa (invoyslar kamaygan) oxirgisiga. Har yuklashdan keyin tekshiriladi:
  // sahifalar soni o'zgarmagan bo'lishi ham mumkin
  useEffect(() => {
    if (!hasLoadedRef.current) return;
    setCurrentPage((prev) => Math.min(prev, Math.max(1, totalPagesServer)));
  }, [invoices, totalPagesServer, setCurrentPage, hasLoadedRef]);

  // Socket
  useInvoiceSocket(socket, (isBg) => loadInvoicesDebounced(isBg));

  // Local state for Modals
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [duplicateInvoiceId, setDuplicateInvoiceId] = useState<number | null>(null);
  const [duplicatingInvoiceId, setDuplicatingInvoiceId] = useState<number | null>(null);
  const [selectedClientId, setSelectedClientId] = useState<string>('');
  const [selectedContractId, setSelectedContractId] = useState<string>('');
  const [createTaskForm, setCreateTaskForm] = useState({
    branchId: '',
    hasPsr: false,
    driverPhone: '',
    comments: '',
  });
  const [creatingTask, setCreatingTask] = useState(false);

  const [showDeleteConfirmModal, setShowDeleteConfirmModal] = useState(false);
  const [invoiceToDelete, setInvoiceToDelete] = useState<Invoice | null>(null);
  const [deletingInvoiceId, setDeletingInvoiceId] = useState<number | null>(null);

  const [showTaskModalId, setShowTaskModalId] = useState<number | null>(null);
  const [showClientModalId, setShowClientModalId] = useState<number | null>(null);
  const [showContractModalId, setShowContractModalId] = useState<number | null>(null);

  const filtersPanelRef = useRef<HTMLDivElement>(null as any);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (showFiltersPanel && filtersPanelRef.current && !filtersPanelRef.current.contains(event.target as Node)) {
        setShowFiltersPanel(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [showFiltersPanel]);

  // ?task=123 — bildirishnoma/havoladan Jarayonlar oynasini ochish
  const taskIdFromQuery = new URLSearchParams(location.search).get('task');
  useEffect(() => {
    if (!taskIdFromQuery) return;
    const id = Number(taskIdFromQuery);
    if (Number.isInteger(id) && id > 0) setShowTaskModalId(id);
    navigate('/invoices', { replace: true });
  }, [taskIdFromQuery, navigate]);

  // Load contracts when client is selected
  useEffect(() => {
    if (selectedClientId) {
      loadContracts(Number(selectedClientId));
    } else {
      setContracts([]);
      setSelectedContractId('');
    }
  }, [selectedClientId, loadContracts, setContracts]);

  // Handlers
  const handleCreateInvoice = async () => {
    if (!selectedClientId) return void toast.error('Iltimos, mijozni tanlang');
    if (!selectedContractId) return void toast.error('Iltimos, shartnomani tanlang');
    if (!createTaskForm.branchId) return void toast.error('Iltimos, filialni tanlang');

    try {
      setCreatingTask(true);
      const contractResponse = await apiClient.get(`/contracts/${selectedContractId}`);
      const contract = contractResponse.data;

      const taskComments = createTaskForm.comments.trim();

      setShowCreateModal(false);
      setCreateTaskForm({ branchId: '', hasPsr: false, driverPhone: '', comments: '' });
      
      navigate(`/invoices/client/${selectedClientId}/contract/${selectedContractId}`, {
        state: {
          newInvoiceTaskForm: {
            branchId: createTaskForm.branchId,
            branchRegionText: branches.find((b) => String(b.id) === createTaskForm.branchId)?.regionText?.trim() || undefined,
            hasPsr: createTaskForm.hasPsr,
            driverPhone: createTaskForm.driverPhone.trim() || undefined,
            comments: taskComments || undefined,
            contractNumber: contract.contractNumber,
          },
          ...(duplicateInvoiceId ? { duplicateInvoiceId } : {}),
        },
      });
      setDuplicateInvoiceId(null);
    } catch (error: any) {
      console.error('Error loading contract:', error);
      toast.error(apiErrorMessage(error, "Shartnoma ma'lumotlari yuklanmadi"));
    } finally {
      setCreatingTask(false);
    }
  };

  const handleDuplicateInvoice = async (invoice: Invoice) => {
    try {
      setDuplicatingInvoiceId(invoice.id);
      const fullRes = await apiClient.get(`/invoices/${invoice.id}`);
      const full = fullRes.data as { clientId: number; contractId?: number; contractNumber?: string; };
      setSelectedClientId(String(full.clientId));
      setSelectedContractId(full.contractId ? String(full.contractId) : '');
      setCreateTaskForm({ branchId: '', hasPsr: false, driverPhone: '', comments: '' });
      setDuplicateInvoiceId(invoice.id);
      setShowCreateModal(true);
    } catch (err: unknown) {
      toast.error(apiErrorMessage(err, "Invoys ma'lumotlari yuklanmadi"));
    } finally {
      setDuplicatingInvoiceId(null);
    }
  };

  const handleDeleteInvoice = async () => {
    if (!invoiceToDelete) return;
    setDeletingInvoiceId(invoiceToDelete.id);
    try {
      await apiClient.delete(`/invoices/${invoiceToDelete.id}`);
      loadInvoicesDebounced();
      setShowDeleteConfirmModal(false);
      setInvoiceToDelete(null);
    } catch (err: unknown) {
      const e = err as { response?: { data?: { error?: string } } };
      toast.error(apiErrorMessage(e, "Invoys o'chirilmadi"));
    } finally {
      setDeletingInvoiceId(null);
    }
  };

  const PAGE_SIZE = 20;
  const startItem = totalCount === 0 ? 0 : (currentPage - 1) * PAGE_SIZE + 1;
  const endItem = Math.min(currentPage * PAGE_SIZE, totalCount);

  return (
    <div className="flex-1 flex flex-col sm:min-h-0 sm:overflow-y-auto bg-transparent px-2 sm:px-0 sm:pr-1">
      <InvoicesHeader
        canEdit={canEdit}
        isMobile={isMobile}
        onReport={exportFullReport}
        reportLoading={reportLoading}
        onOpenCreateModal={() => {
          setDuplicateInvoiceId(null);
          setShowCreateModal(true);
        }}
      />

      {!isMobile && <InvoicesStats stats={stats} />}

      <InvoicesModalsManager
        canEdit={canEdit}
        showCreateModal={showCreateModal}
        setShowCreateModal={setShowCreateModal}
        duplicateInvoiceId={duplicateInvoiceId}
        setDuplicateInvoiceId={setDuplicateInvoiceId}
        selectedClientId={selectedClientId}
        setSelectedClientId={setSelectedClientId}
        selectedContractId={selectedContractId}
        setSelectedContractId={setSelectedContractId}
        clients={clients}
        contracts={contracts}
        loadingContracts={loadingContracts}
        branches={branches}
        createTaskForm={createTaskForm}
        setCreateTaskForm={setCreateTaskForm}
        creatingTask={creatingTask}
        handleCreateInvoice={handleCreateInvoice}
        setContracts={setContracts}
        showDeleteConfirmModal={showDeleteConfirmModal}
        setShowDeleteConfirmModal={setShowDeleteConfirmModal}
        invoiceToDelete={invoiceToDelete}
        setInvoiceToDelete={setInvoiceToDelete}
        deletingInvoiceId={deletingInvoiceId}
        handleDeleteInvoice={handleDeleteInvoice}
        showTaskModalId={showTaskModalId}
        setShowTaskModalId={setShowTaskModalId}
        showClientModalId={showClientModalId}
        setShowClientModalId={setShowClientModalId}
        showContractModalId={showContractModalId}
        setShowContractModalId={setShowContractModalId}
        onSaved={() => loadInvoicesDebounced(true)}
      />

      <div className={isMobile ? '' : 'bg-white dark:bg-gray-800 border border-[#E3E6EB] dark:border-gray-700 rounded-2xl'}>
        <div className="relative">
          <InvoicesToolbar
            isMobile={isMobile}
            searchQuery={searchQuery}
            setSearchQuery={setSearchQuery}
            statusTab={statusTab}
            setStatusTab={setStatusTab}
            stats={stats}
            filters={filters}
            showFiltersPanel={showFiltersPanel}
            setShowFiltersPanel={setShowFiltersPanel}
          />
          <InvoicesFilterPanel
            isMobile={isMobile}
            filtersPanelRef={filtersPanelRef}
            showFiltersPanel={showFiltersPanel}
            setShowFiltersPanel={setShowFiltersPanel}
            filters={filters}
            setFilters={setFilters}
            setCurrentPage={setCurrentPage}
            branches={branches}
            clients={clients}
            totalCount={totalCount}
            onGenerateReport={exportInvoiceReport}
            reportLoading={reportLoading}
          />
        </div>
        <InvoicesView
          invoices={invoices}
          loading={loading}
          loadError={loadError}
          onRetry={() => loadInvoicesDebounced()}
          totalCount={totalCount}
          hasActiveFilters={hasActiveFilters}
          isMobile={isMobile}
          canEdit={canEdit}
          duplicatingInvoiceId={duplicatingInvoiceId}
          handleDuplicateInvoice={handleDuplicateInvoice}
          setShowTaskModalId={setShowTaskModalId}
          setShowClientModalId={setShowClientModalId}
          setShowContractModalId={setShowContractModalId}
          setInvoiceToDelete={setInvoiceToDelete}
          setShowDeleteConfirmModal={setShowDeleteConfirmModal}
          currentPage={currentPage}
          totalPagesServer={totalPagesServer}
          startItem={startItem}
          endItem={endItem}
          setCurrentPage={setCurrentPage}
        />
      </div>
    </div>
  );
};

export default Invoices;
