import { useState, useEffect, useId, useRef, useCallback, type KeyboardEvent } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import apiClient from '../lib/api';
import { useAuth } from '../contexts/AuthContext';
import { useSocket } from '../contexts/SocketContext';
import { useIsMobile } from '../utils/useIsMobile';

import { useInvoiceData } from '../hooks/useInvoiceData';
import { useInvoiceFilters } from '../hooks/useInvoiceFilters';
import { useInvoiceSocket } from '../hooks/useInvoiceSocket';
import { useInvoiceReport, ALL_REPORT_COLUMNS } from '../hooks/useInvoiceReport';

import { InvoicesHeader } from '../components/invoices/InvoicesHeader';
import { InvoicesToolbar } from '../components/invoices/InvoicesToolbar';
import { InvoicesFilterPanel } from '../components/invoices/InvoicesFilterPanel';
import { ActiveFilters } from '../components/invoices/ActiveFilters';
import { InvoiceReportModal } from '../components/invoices/InvoiceReportModal';
import { InvoicesModalsManager } from '../components/invoices/InvoicesModalsManager';
import { InvoicesView } from '../components/invoices/InvoicesView';
import { datesReversed, type CopySource, type Invoice, type InvoiceLists } from '../components/invoices/types';
import toast from 'react-hot-toast';
import { apiErrorMessage } from '../utils/apiErrorMessage';

const canEditInvoices = (role: string | undefined) => role === 'ADMIN' || role === 'MANAGER' || role === 'DEKLARANT';

const Invoices = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const canEdit = canEditInvoices(user?.role);
  // Serverdagi qoida bilan bir xil (routes/invoices.ts): bunday xodimga faqat o'z filiali qaytadi
  const ownBranchOnly = user?.role !== 'ADMIN' && user?.role !== 'MANAGER' && user?.branchId != null;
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
    lists,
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
    hasActiveFilters,
    clearAll,
  } = useInvoiceFilters(ownBranchOnly);

  const { exportInvoiceReport, reportLoading } = useInvoiceReport(filters, statusTab, searchQuery, branches, clients);
  const [showReportModal, setShowReportModal] = useState(false);
  const branchName = branches.find(({ id }) => String(id) === filters.branchId)?.name;
  const clientName = clients.find(({ id }) => String(id) === filters.clientId)?.name;

  // Initialize data
  useEffect(() => {
    loadClients();
    loadBranches();
  }, [loadClients, loadBranches]);

  const loadInvoicesDebounced = useCallback((isBackground = false) => {
    loadInvoices(currentPage, 20, searchQuery, filters, statusTab, isBackground);
  }, [currentPage, searchQuery, filters, statusTab, loadInvoices]);

  // Kutish faqat yozilayotgan qidiruvda: sahifa, tab va filtr bosilishi bilan yuklanadi
  const loadedSearch = useRef(searchQuery);
  useEffect(() => {
    const typing = searchQuery !== '' && searchQuery !== loadedSearch.current;
    const timer = setTimeout(() => {
      loadedSearch.current = searchQuery;
      loadInvoicesDebounced();
    }, typing ? 400 : 0);
    return () => clearTimeout(timer);
  }, [loadInvoicesDebounced, searchQuery]);

  const listRef = useRef<HTMLDivElement>(null);
  const goToPage = (page: number) => {
    setCurrentPage(page);
    listRef.current?.scrollIntoView({ block: 'start' });
  };

  // Saqlangan sahifa endi yo'q bo'lsa (invoyslar kamaygan) oxirgisiga. Har yuklashdan keyin tekshiriladi:
  // sahifalar soni o'zgarmagan bo'lishi ham mumkin
  useEffect(() => {
    if (!hasLoadedRef.current) return;
    setCurrentPage((prev) => Math.min(prev, Math.max(1, totalPagesServer)));
  }, [invoices, totalPagesServer, setCurrentPage, hasLoadedRef]);

  // Socket
  useInvoiceSocket({ socket, userId: user?.id, invoices, refresh: () => loadInvoicesDebounced(true) });

  // Local state for Modals
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [copySource, setCopySource] = useState<CopySource | null>(null);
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

  const panelId = useId();
  const filterBarRef = useRef<HTMLDivElement>(null);
  /** Kompyuterda filtrlar qatori; telefondagi oyna Esc ni o'zi ushlaydi */
  const closePanelOnEscape = (event: KeyboardEvent) => {
    if (event.key !== 'Escape' || isMobile || !showFiltersPanel) return;
    setShowFiltersPanel(false);
    filterBarRef.current?.querySelector<HTMLElement>('[aria-expanded="true"][aria-controls]')?.focus();
  };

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
    void loadContracts(selectedClientId ? Number(selectedClientId) : null);
    if (!selectedClientId) setSelectedContractId('');
  }, [selectedClientId, loadContracts]);

  const retryList = (list: keyof InvoiceLists) => {
    if (list === 'clients') void loadClients();
    else if (list === 'branches') void loadBranches();
    else if (selectedClientId) void loadContracts(Number(selectedClientId));
  };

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
          ...(copySource ? { duplicateInvoiceId: copySource.id } : {}),
        },
      });
      setCopySource(null);
    } catch (error) {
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
      setCopySource({ id: invoice.id, invoiceNumber: invoice.invoiceNumber });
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
      toast.success(`Invoys №${invoiceToDelete.invoiceNumber} o'chirildi`);
      loadInvoicesDebounced();
      setShowDeleteConfirmModal(false);
      setInvoiceToDelete(null);
    } catch (err: unknown) {
      toast.error(apiErrorMessage(err, "Invoys o'chirilmadi"));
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
        stats={stats}
        onReport={() => { void exportInvoiceReport(ALL_REPORT_COLUMNS); }}
        reportLoading={reportLoading}
        onOpenCreateModal={() => {
          setCopySource(null);
          setShowCreateModal(true);
        }}
      />

      <InvoicesModalsManager
        canEdit={canEdit}
        showCreateModal={showCreateModal}
        setShowCreateModal={setShowCreateModal}
        copySource={copySource}
        setCopySource={setCopySource}
        selectedClientId={selectedClientId}
        setSelectedClientId={setSelectedClientId}
        selectedContractId={selectedContractId}
        setSelectedContractId={setSelectedContractId}
        clients={clients}
        contracts={contracts}
        lists={lists}
        onRetryList={retryList}
        branches={branches}
        createTaskForm={createTaskForm}
        setCreateTaskForm={setCreateTaskForm}
        creatingTask={creatingTask}
        handleCreateInvoice={handleCreateInvoice}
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

      {showReportModal && (
        <InvoiceReportModal totalCount={totalCount} loading={reportLoading} onDownload={exportInvoiceReport} onClose={() => setShowReportModal(false)} />
      )}

      <div ref={listRef} className={isMobile ? '' : 'bg-white dark:bg-gray-800 border border-[#E3E6EB] dark:border-gray-700 rounded-2xl'}>
        <div ref={filterBarRef} onKeyDown={closePanelOnEscape}>
          <InvoicesToolbar
            isMobile={isMobile}
            searchQuery={searchQuery}
            setSearchQuery={setSearchQuery}
            statusTab={statusTab}
            setStatusTab={setStatusTab}
            stats={stats}
            filters={filters}
            panelId={panelId}
            showFiltersPanel={showFiltersPanel}
            setShowFiltersPanel={setShowFiltersPanel}
          />
          {showFiltersPanel && (
            <InvoicesFilterPanel
              id={panelId}
              isMobile={isMobile}
              filters={filters}
              setFilters={setFilters}
              branches={branches}
              branchesState={lists.branches}
              onRetryBranches={() => { void loadBranches(); }}
              ownBranchOnly={ownBranchOnly}
              clientName={clientName}
              totalCount={totalCount}
              loading={loading}
              onOpenReport={() => {
                if (isMobile) setShowFiltersPanel(false);
                setShowReportModal(true);
              }}
              onClose={() => setShowFiltersPanel(false)}
            />
          )}
          {(isMobile || !showFiltersPanel) && (
            <ActiveFilters isMobile={isMobile} filters={filters} setFilters={setFilters} branchName={branchName} clientName={clientName} />
          )}
        </div>
        <InvoicesView
          invoices={invoices}
          loading={loading}
          loadError={loadError}
          onRetry={() => loadInvoicesDebounced()}
          totalCount={totalCount}
          hasActiveFilters={hasActiveFilters}
          datesReversed={datesReversed(filters)}
          onClearFilters={clearAll}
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
          onPage={goToPage}
        />
      </div>
    </div>
  );
};

export default Invoices;
