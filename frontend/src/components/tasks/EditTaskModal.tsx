import React, { useEffect, useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import { Icon } from '@iconify/react';
import apiClient from '../../lib/api';
import type { TaskDetail } from './types';
import { Button } from '../common/Button';
import { Modal } from '../common/Modal';

export interface EditForm {
  title: string;
  clientId: string;
  branchId: string;
  comments: string;
  hasPsr: boolean;
  afterHoursPayer: 'CLIENT' | 'COMPANY';
  driverPhone: string;
  contractId: string;
}

/** Tahrirlash formasi vazifa ma'lumotidan */
export function taskToEditForm(task: TaskDetail): EditForm {
  return {
    title: task.title,
    clientId: task.client.id.toString(),
    branchId: task.branch.id.toString(),
    comments: task.comments || '',
    hasPsr: task.hasPsr || false,
    afterHoursPayer: task.afterHoursPayer || 'CLIENT',
    driverPhone: task.driverPhone || '',
    contractId: task.invoice?.contractId ? String(task.invoice.contractId) : '',
  };
}

interface Client { id: number; name: string }
interface Branch { id: number; name: string; isActive?: boolean }
interface ContractOption { id: number; contractNumber: string; contractDate: string; sellerName?: string | null }

interface EditTaskModalProps {
  show: boolean;
  editForm: EditForm;
  setEditForm: React.Dispatch<React.SetStateAction<EditForm>>;
  clients: Client[];
  branches: Branch[];
  hasInvoice: boolean;
  /** Vazifaning saqlangan mijozi — mijoz almashtirilsa shartnoma majburiy */
  initialClientId: string;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
}

const EditTaskModal: React.FC<EditTaskModalProps> = ({
  show, editForm, setEditForm, clients, branches, hasInvoice, initialClientId,
  onClose, onSubmit,
}) => {
  const [contracts, setContracts] = useState<ContractOption[]>([]);
  const [contractsLoading, setContractsLoading] = useState(false);

  // Shartnomalar tanlangan mijoz bo'yicha (shartnoma invoysga bog'lanadi)
  useEffect(() => {
    if (!show || !hasInvoice || !editForm.clientId) {
      setContracts([]);
      return;
    }
    let cancelled = false;
    setContractsLoading(true);
    apiClient.get<ContractOption[]>(`/contracts/client/${editForm.clientId}`, { params: { selectList: true } })
      .then((res) => { if (!cancelled) setContracts(Array.isArray(res.data) ? res.data : []); })
      .catch(() => { if (!cancelled) setContracts([]); })
      .finally(() => { if (!cancelled) setContractsLoading(false); });
    return () => { cancelled = true; };
  }, [show, hasInvoice, editForm.clientId]);

  // Invoys eski mijoz shartnomasida qolmasligi uchun
  const contractRequired = hasInvoice && editForm.clientId !== initialClientId;

  const formatContractDate = (value: string) => {
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('ru-RU');
  };

  const selectStyle = "w-full px-3 py-2 pr-10 border-2 border-gray-300 dark:border-slate-600 rounded-lg focus:ring-0 focus:border-indigo-500 transition-colors outline-none appearance-none bg-white dark:bg-slate-800 dark:text-white bg-[url('data:image/svg+xml;charset=UTF-8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%2212%22%20height%3D%2212%22%20viewBox%3D%220%200%2012%2012%22%3E%3Cpath%20fill%3D%22%23666%22%20d%3D%22M6%209L1%204h10z%22%2F%3E%3C%2Fsvg%3E')] bg-no-repeat bg-[right_0.5rem_center] bg-[length:12px_12px] text-sm";
  const inputStyle = "w-full px-3 py-2 border-2 border-gray-300 dark:border-slate-600 rounded-lg focus:ring-0 focus:border-indigo-500 transition-colors outline-none text-sm bg-white dark:bg-slate-800 dark:text-white dark:placeholder-gray-500";
  const btnActive = "bg-indigo-600 text-white border-indigo-600";
  const btnInactive = "bg-white dark:bg-slate-800 text-gray-700 dark:text-gray-300 border-gray-300 dark:border-slate-600 hover:border-indigo-500";

  return (
    <AnimatePresence>
      {show && (
    <Modal
      title="Vazifani tahrirlash"
      className="z-[110]"
      guardInput
      onClose={onClose}
      footer={
        <>
          <Button type="button" variant="secondary" onClick={onClose}>Bekor qilish</Button>
          <Button type="submit" form="edit-task-form">Saqlash</Button>
        </>
      }
    >
        <form id="edit-task-form" onSubmit={onSubmit}>
          <div className="space-y-3">
            {/* 1. Task name */}
            <div>
              <label htmlFor="edit-task-modal-1" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1 flex items-center gap-2">
                <Icon icon="solar:document-text-bold-duotone" className="w-4 h-4 text-blue-600" />
                Vazifa nomi <span className="text-red-500">*</span>
              </label>
              <input id="edit-task-modal-1" type="text" value={editForm.title} onChange={(e) => setEditForm({ ...editForm, title: e.target.value })}
                required className={inputStyle} placeholder="Vazifa nomini kiriting" />
            </div>

            {/* 2. Mijoz */}
            <div>
              <label htmlFor="edit-task-modal-2" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1 flex items-center gap-2">
                <Icon icon="solar:user-bold-duotone" className="w-4 h-4 text-blue-600" />
                Mijoz <span className="text-red-500">*</span>
              </label>
              <select id="edit-task-modal-2" value={editForm.clientId} onChange={(e) => setEditForm({ ...editForm, clientId: e.target.value, contractId: '' })}
                required className={selectStyle}>
                <option value="">Tanlang...</option>
                {Array.isArray(clients) && clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>

            {/* Shartnoma (invoysga bog'lanadi) */}
            <div>
              <label htmlFor="edit-task-modal-3" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1 flex items-center gap-2">
                <Icon icon="solar:document-add-bold-duotone" className="w-4 h-4 text-blue-600" />
                Shartnoma {contractRequired && <span className="text-red-500">*</span>}
              </label>
              {hasInvoice ? (
                <select id="edit-task-modal-3" value={editForm.contractId} onChange={(e) => setEditForm({ ...editForm, contractId: e.target.value })}
                  required={contractRequired} disabled={contractsLoading || !editForm.clientId} className={`${selectStyle} disabled:opacity-60`}>
                  <option value="" disabled>
                    {contractsLoading ? 'Yuklanmoqda...' : contracts.length ? 'Tanlang...' : "Mijozda shartnoma yo'q"}
                  </option>
                  {contracts.map((c) => (
                    <option key={c.id} value={c.id}>
                      № {c.contractNumber}{c.contractDate ? ` от ${formatContractDate(c.contractDate)}` : ''}{c.sellerName ? ` — ${c.sellerName}` : ''}
                    </option>
                  ))}
                </select>
              ) : null}
              {hasInvoice && contractRequired && !contractsLoading && contracts.length === 0 && (
                <div className="text-xs text-red-600 dark:text-red-400 mt-1">Yangi mijozda shartnoma yo'q — avval mijozga shartnoma qo'shing</div>
              )}
              {!hasInvoice && (
                <div className="text-sm text-gray-500 dark:text-gray-400 py-2">Invoys hali yaratilmagan — shartnoma invoysda tanlanadi</div>
              )}
            </div>

            {/* 3. Filial */}
            <div>
              <div id="edit-task-modal-g4" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1 flex items-center gap-2">
                <Icon icon="solar:buildings-2-bold-duotone" className="w-4 h-4 text-blue-600" />
                Filial <span className="text-red-500">*</span>
              </div>
              <div role="group" aria-labelledby="edit-task-modal-g4" className="flex flex-wrap gap-2">
                {Array.isArray(branches) && branches.length > 0 ? branches
                  .filter((branch) => branch.isActive !== false || branch.id.toString() === editForm.branchId)
                  .map((branch) => (
                  <button key={branch.id} type="button"
                    onClick={() => setEditForm({ ...editForm, branchId: branch.id.toString() })}
                    className={`flex-1 min-w-0 px-3 py-2 border-2 rounded-lg font-medium transition-colors text-sm ${editForm.branchId === branch.id.toString() ? btnActive : btnInactive}`}>
                    {branch.name}
                  </button>
                )) : <div className="text-sm text-gray-500 dark:text-gray-400 py-2">Filiallar yuklanmoqda...</div>}
              </div>
            </div>

            {/* 4. PSR */}
            <div>
              <div id="edit-task-modal-g5" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1 flex items-center gap-2">
                <Icon icon="solar:document-text-bold-duotone" className="w-4 h-4 text-blue-600" />
                PSR <span className="text-red-500">*</span>
              </div>
              <div role="group" aria-labelledby="edit-task-modal-g5" className="flex gap-2">
                <button type="button" onClick={() => setEditForm({ ...editForm, hasPsr: true })}
                  className={`flex-1 px-3 py-2 border-2 rounded-lg font-medium transition-colors text-sm ${editForm.hasPsr ? btnActive : btnInactive}`}>
                  Bor
                </button>
                <button type="button" onClick={() => setEditForm({ ...editForm, hasPsr: false })}
                  className={`flex-1 px-3 py-2 border-2 rounded-lg font-medium transition-colors text-sm ${!editForm.hasPsr ? btnActive : btnInactive}`}>
                  Yo'q
                </button>
              </div>
            </div>

            {/* 5. Driver Phone */}
            <div>
              <label htmlFor="edit-task-modal-6" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1 flex items-center gap-2">
                <Icon icon="solar:phone-bold-duotone" className="w-4 h-4 text-blue-600" />
                Haydovchi tel raqami
              </label>
              <input id="edit-task-modal-6" type="tel" value={editForm.driverPhone} onChange={(e) => setEditForm({ ...editForm, driverPhone: e.target.value })}
                className={inputStyle} placeholder="+998" />
            </div>

            {/* 6. Comments */}
            <div>
              <label htmlFor="edit-task-modal-7" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1 flex items-center gap-2">
                <Icon icon="solar:chat-square-bold-duotone" className="w-4 h-4 text-blue-600" />
                Izohlar
              </label>
              <textarea id="edit-task-modal-7" value={editForm.comments} onChange={(e) => setEditForm({ ...editForm, comments: e.target.value })}
                className="w-full px-3 py-2 border-2 border-gray-300 dark:border-slate-600 rounded-lg focus:ring-0 focus:border-indigo-500 transition-colors outline-none text-sm resize-none bg-white dark:bg-slate-800 dark:text-white dark:placeholder-gray-500"
                rows={4} placeholder="Vazifa haqida qo'shimcha ma'lumotlar" />
            </div>
          </div>
        </form>
    </Modal>
      )}
    </AnimatePresence>
  );
};

export default EditTaskModal;
