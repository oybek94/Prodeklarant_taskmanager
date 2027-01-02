import React, { useCallback } from 'react';
import TaskProcessModal from '../tasks/TaskProcessModal';
import ClientWindow from '../clients/ClientWindow';
import ContractEditor from '../clients/ContractEditor';
import { CreateInvoiceModal } from './CreateInvoiceModal';
import type { Invoice, Client, Contract, Branch, CopySource, CreateTaskForm, InvoiceLists } from './types';
import { formatAmount } from '../../utils/currencyFormatting';
import { formatDateOnly } from '../../utils/dateFormatting';
import { ConfirmDialog } from '../common/ConfirmDialog';

interface InvoicesModalsManagerProps {
  canEdit: boolean;
  showCreateModal: boolean;
  setShowCreateModal: (val: boolean) => void;
  copySource: CopySource | null;
  setCopySource: (val: CopySource | null) => void;
  selectedClientId: string;
  setSelectedClientId: (val: string) => void;
  selectedContractId: string;
  setSelectedContractId: (val: string) => void;
  clients: Client[];
  contracts: Contract[];
  lists: InvoiceLists;
  onRetryList: (list: keyof InvoiceLists) => void;
  branches: Branch[];
  createTaskForm: CreateTaskForm;
  setCreateTaskForm: React.Dispatch<React.SetStateAction<CreateTaskForm>>;
  creatingTask: boolean;
  handleCreateInvoice: () => void;
  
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

/** O'chirishdan oldin to'g'ri invoys ekanini tekshirish uchun: mijoz, sana, summa */
const describeInvoice = ({ client, date, totalAmount, contract, currency }: Invoice): string =>
  `${client?.name ?? ''}\n${formatDateOnly(date)} · ${formatAmount(totalAmount || 0, contract?.contractCurrency || currency)}`.trim();

export const InvoicesModalsManager: React.FC<InvoicesModalsManagerProps> = ({
  canEdit,
  showCreateModal,
  setShowCreateModal,
  copySource,
  setCopySource,
  selectedClientId,
  setSelectedClientId,
  selectedContractId,
  setSelectedContractId,
  clients,
  contracts,
  lists,
  onRetryList,
  branches,
  createTaskForm,
  setCreateTaskForm,
  creatingTask,
  handleCreateInvoice,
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
    setCopySource(null);
    setSelectedClientId('');
    setSelectedContractId('');
    setCreateTaskForm({ branchId: '', hasPsr: false, driverPhone: '', comments: '' });
  }, [setShowCreateModal, setCopySource, setSelectedClientId, setSelectedContractId, setCreateTaskForm]);

  return (
    <>
      {/* Yangi invoys yaratish oynasi (yangi invoys yoki dublikat) */}
      <CreateInvoiceModal
        open={canEdit && showCreateModal}
        copySource={copySource}
        selectedClientId={selectedClientId}
        setSelectedClientId={setSelectedClientId}
        selectedContractId={selectedContractId}
        setSelectedContractId={setSelectedContractId}
        clients={clients}
        contracts={contracts}
        lists={lists}
        onRetryList={onRetryList}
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
        message={invoiceToDelete ? `${describeInvoice(invoiceToDelete)}\n\nUnga bog'langan jarayon ham, yuklangan hujjatlari ham birga o'chadi. Qayta tiklab bo'lmaydi.` : undefined}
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
