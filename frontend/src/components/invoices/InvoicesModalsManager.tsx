import React, { useCallback } from 'react';
import TaskProcessModal from '../tasks/TaskProcessModal';
import ClientWindow from '../clients/ClientWindow';
import ContractEditor from '../clients/ContractEditor';
import { CreateInvoiceModal } from './CreateInvoiceModal';
import type { Invoice, Client, Contract, Branch, CreateTaskForm } from './types';
import { ConfirmDialog } from '../common/ConfirmDialog';

interface InvoicesModalsManagerProps {
  canEdit: boolean;
  showCreateModal: boolean;
  setShowCreateModal: (val: boolean) => void;
  duplicateInvoiceId: number | null;
  setDuplicateInvoiceId: (val: number | null) => void;
  selectedClientId: string;
  setSelectedClientId: (val: string) => void;
  selectedContractId: string;
  setSelectedContractId: (val: string) => void;
  clients: Client[];
  contracts: Contract[];
  loadingContracts: boolean;
  branches: Branch[];
  createTaskForm: CreateTaskForm;
  setCreateTaskForm: React.Dispatch<React.SetStateAction<CreateTaskForm>>;
  creatingTask: boolean;
  handleCreateInvoice: () => void;
  setContracts: (val: Contract[]) => void;
  
  showDeleteConfirmModal: boolean;
  setShowDeleteConfirmModal: (val: boolean) => void;
  invoiceToDelete: Invoice | null;
  setInvoiceToDelete: (val: Invoice | null) => void;
  deletingInvoiceId: number | null;
  handleDeleteInvoice: () => Promise<void>;

  showTaskModalId: number | null;
  setShowTaskModalId: (val: number | null) => void;

  showClientModalId: number | null;
  setShowClientModalId: (val: number | null) => void;
  showContractModalId: number | null;
  setShowContractModalId: (val: number | null) => void;
  /** Mijoz yoki shartnoma o'zgardi: ro'yxatdagi nomlar yangilanadi */
  onSaved: () => void;
}

export const InvoicesModalsManager: React.FC<InvoicesModalsManagerProps> = ({
  canEdit,
  showCreateModal,
  setShowCreateModal,
  duplicateInvoiceId,
  setDuplicateInvoiceId,
  selectedClientId,
  setSelectedClientId,
  selectedContractId,
  setSelectedContractId,
  clients,
  contracts,
  loadingContracts,
  branches,
  createTaskForm,
  setCreateTaskForm,
  creatingTask,
  handleCreateInvoice,
  setContracts,
  showDeleteConfirmModal,
  setShowDeleteConfirmModal,
  invoiceToDelete,
  setInvoiceToDelete,
  deletingInvoiceId,
  handleDeleteInvoice,
  showTaskModalId,
  setShowTaskModalId,
  showClientModalId,
  setShowClientModalId,
  showContractModalId,
  setShowContractModalId,
  onSaved,
}) => {
  const closeCreateModal = useCallback(() => {
    setShowCreateModal(false);
    setDuplicateInvoiceId(null);
    setSelectedClientId('');
    setSelectedContractId('');
    setContracts([]);
    setCreateTaskForm({ branchId: '', hasPsr: false, driverPhone: '', comments: '' });
  }, [setShowCreateModal, setDuplicateInvoiceId, setSelectedClientId, setSelectedContractId, setContracts, setCreateTaskForm]);

  return (
    <>
      {/* Yangi invoys yaratish oynasi (yangi invoys yoki dublikat) */}
      <CreateInvoiceModal
        open={canEdit && showCreateModal}
        isDuplicate={duplicateInvoiceId !== null}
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
        onSubmit={handleCreateInvoice}
        onClose={closeCreateModal}
        onOpenClientProfile={setShowClientModalId}
      />

      <ConfirmDialog
        open={showDeleteConfirmModal && invoiceToDelete !== null}
        title={`Invoys №${invoiceToDelete?.invoiceNumber ?? ''} o'chirilsinmi?`}
        message="Uni qayta tiklab bo'lmaydi."
        loading={deletingInvoiceId !== null}
        onConfirm={() => { void handleDeleteInvoice(); }}
        onCancel={() => { setShowDeleteConfirmModal(false); setInvoiceToDelete(null); }}
      />

      {showTaskModalId && (
        <TaskProcessModal taskId={showTaskModalId} onClose={() => setShowTaskModalId(null)} />
      )}

      {showClientModalId && !showContractModalId && (
        <ClientWindow key={showClientModalId} clientId={showClientModalId} onClose={() => setShowClientModalId(null)} onChanged={onSaved} />
      )}

      {/* Shartnoma bosilgan: mijoz oynasisiz, to'g'ridan-to'g'ri o'zi ochiladi */}
      {showClientModalId && showContractModalId && (
        <ContractEditor
          key={showContractModalId}
          clientId={showClientModalId}
          contractId={showContractModalId}
          onClose={() => { setShowClientModalId(null); setShowContractModalId(null); }}
          onSaved={onSaved}
        />
      )}
    </>
  );
};
