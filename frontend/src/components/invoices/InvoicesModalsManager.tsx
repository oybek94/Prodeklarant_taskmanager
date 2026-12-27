import React, { useCallback } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import TaskProcessModal from '../tasks/TaskProcessModal';
import Clients from '../../pages/Clients';
import { CreateInvoiceModal } from './CreateInvoiceModal';
import type { Invoice, Client, Contract, Branch, CreateTaskForm } from './types';
import { ModalOverlay } from '../common/ModalOverlay';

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
  setShowContractModalId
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

      {/* Invoice o'chirish tasdiq modali */}
      <AnimatePresence>
        {showDeleteConfirmModal && invoiceToDelete && (
          <ModalOverlay
            onClose={() => { setShowDeleteConfirmModal(false); setInvoiceToDelete(null); }}
            label="Invoysni o'chirish"
            compact role="alertdialog" dismissible={deletingInvoiceId === null}
          >
            <motion.div
              className="bg-white rounded-xl shadow-2xl p-6 max-w-md w-full mx-4"
              initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 16 }} transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              onClick={(e) => e.stopPropagation()}
            >
              <h2 className="text-lg font-semibold text-gray-800 mb-2">Invoysni o&apos;chirish</h2>
              <p className="text-gray-600 mb-6">
                Invoice №<strong>{invoiceToDelete.invoiceNumber}</strong> o&apos;chirilsinmi? Bu amalni qaytarib bo&apos;lmaydi.
              </p>
              <div className="flex gap-3 justify-end">
                <button
                  type="button"
                  onClick={() => { setShowDeleteConfirmModal(false); setInvoiceToDelete(null); }}
                  className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50"
                >
                  Bekor qilish
                </button>
                <button
                  type="button"
                  onClick={handleDeleteInvoice}
                  disabled={deletingInvoiceId !== null}
                  className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {deletingInvoiceId === invoiceToDelete.id ? 'O\'chirilmoqda...' : 'Ha, o\'chirish'}
                </button>
              </div>
            </motion.div>
          </ModalOverlay>
        )}
      </AnimatePresence>

      {showTaskModalId && (
        <TaskProcessModal taskId={showTaskModalId} onClose={() => setShowTaskModalId(null)} />
      )}

      {showClientModalId && (
        <Clients isModalMode={true} modalClientId={showClientModalId} modalContractId={showContractModalId || undefined} onCloseModal={() => {
          setShowClientModalId(null);
          setShowContractModalId(null);
        }} />
      )}
    </>
  );
};
