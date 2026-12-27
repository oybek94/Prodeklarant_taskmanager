import toast from 'react-hot-toast';
import { Icon } from '@iconify/react';
import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Button } from '../common/Button';
import apiClient from '../../lib/api';
import DateInput from '../DateInput';
import { formatMoney } from './taskHelpers';
import type { TaskDetail, TaskError, TaskStage } from './types';
import { apiErrorMessage } from '../../utils/apiErrorMessage';
import { confirmAction } from '../../lib/confirmAction';
import { ModalOverlay } from '../common/ModalOverlay';

export interface ErrorForm {
  workerId: string;
  stageName: string;
  amount: string;
  comment: string;
  date: string;
}

interface ErrorModalProps {
  show: boolean;
  selectedTask: TaskDetail | null;
  workers: { id: number; name: string; role: string }[];
  user: { id: number; role: string } | null | undefined;
  errorForm: ErrorForm;
  setErrorForm: React.Dispatch<React.SetStateAction<ErrorForm>>;
  editingErrorId: number | null;
  setEditingErrorId: (id: number | null) => void;
  onClose: () => void;
  onSuccess?: () => void;
  setSelectedTask: (task: TaskDetail | null) => void;
}

const STAGES = ['Invoys', 'Zayavka', 'TIR-SMR', 'ST', 'Fito', 'Deklaratsiya', 'Tekshirish', 'Topshirish', 'Pochta'];

const canEditError = (error: TaskError, userId?: number, userRole?: string): boolean => {
  if (!userId) return false;
  if (userRole === 'ADMIN') return true;
  const createdAt = new Date(error.createdAt).getTime();
  const twoDaysMs = 2 * 24 * 60 * 60 * 1000;
  return error.createdById === userId && Date.now() - createdAt <= twoDaysMs;
};

const ErrorModal: React.FC<ErrorModalProps> = ({
  show, selectedTask, workers, user, errorForm, setErrorForm,
  editingErrorId, setEditingErrorId, onClose, onSuccess, setSelectedTask,
}) => {
  const [ratingErrorId, setRatingErrorId] = React.useState<number | null>(null);
  const [ratingValue, setRatingValue] = React.useState<number>(10);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTask) return;
    const amountValue = errorForm.amount.trim();
    if (!/^\d{1,15}$/.test(amountValue)) {
      toast.error("Summa faqat raqam bo'lishi va 15 xonagacha bo'lishi kerak");
      return;
    }
    try {
      if (editingErrorId) {
        await apiClient.patch(`/tasks/${selectedTask.id}/errors/${editingErrorId}`, {
          workerId: errorForm.workerId === 'CUSTOMER' ? null : parseInt(errorForm.workerId),
          stageName: errorForm.stageName,
          amount: parseFloat(amountValue),
          comment: errorForm.comment,
          date: new Date(errorForm.date),
        });
      } else {
        await apiClient.post(`/tasks/${selectedTask.id}/errors`, {
          taskTitle: selectedTask.title,
          workerId: errorForm.workerId === 'CUSTOMER' ? null : parseInt(errorForm.workerId),
          stageName: errorForm.stageName,
          amount: parseFloat(amountValue),
          comment: errorForm.comment,
          date: new Date(errorForm.date),
        });
      }
      onClose();
      setEditingErrorId(null);
      setErrorForm({ workerId: '', stageName: '', amount: '', comment: '', date: new Date().toISOString().split('T')[0] });
      const response = await apiClient.get(`/tasks/${selectedTask.id}`);
      setSelectedTask(response.data);
      onSuccess?.();
      toast.success("Xato muvaffaqiyatli qo'shildi");
    } catch (error: any) {
      toast.error(apiErrorMessage(error, "Xato saqlanmadi"));
    }
  };

  const handleRateError = async (errorId: number) => {
    if (!selectedTask) return;
    if (ratingValue < 0 || ratingValue > 10) {
      toast.error("Baho 0 va 10 oralig'ida bo'lishi kerak");
      return;
    }
    try {
      await apiClient.put(`/tasks/${selectedTask.id}/errors/${errorId}/rate`, { rating: ratingValue });
      toast.success("Xato baholandi va xodim mukofotlandi!");
      setRatingErrorId(null);
      const response = await apiClient.get(`/tasks/${selectedTask.id}`);
      setSelectedTask(response.data);
      onSuccess?.();
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Baholashda xatolik yuz berdi'));
    }
  };

  return (
    <AnimatePresence>
      {show && selectedTask && (
    <ModalOverlay onClose={onClose} label="Xatolar" guardInput className="z-[110]">
      <motion.div
        className="flex max-h-[90vh] w-full max-w-2xl mx-4 flex-col overflow-hidden rounded-lg bg-white shadow-2xl"
        initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 16 }} transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 items-center justify-between border-b border-gray-200 px-6 py-4">
          <h2 className="text-xl font-semibold text-gray-800">Xatolar</h2>
          <button aria-label="Yopish" onClick={() => { setEditingErrorId(null); onClose(); }} className="text-gray-400 hover:text-gray-600 text-2xl font-bold">×</button>
        </div>

        {/* Faqat shu qism aylanadi: xatolar ko'paysa ham pastdagi tugmalar ekranda qoladi */}
        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4">
        {/* Mavjud xatolar ro'yxati */}
        {selectedTask.errors && selectedTask.errors.length > 0 ? (
          <div className="mb-4 space-y-2">
            {selectedTask.errors.map((error) => {
              const workerName = error.workerId === null 
                ? "Mijoz talabi bo'yicha" 
                : workers.find((w) => w.id === error.workerId)?.name || `#${error.workerId}`;
              return (
                <div key={error.id} className="p-3 border rounded-lg bg-gray-50 flex items-start justify-between">
                  <div>
                    <div className="text-sm font-medium text-gray-800">
                      {error.stageName} — {formatMoney(Number(error.amount), 'UZS')}
                    </div>
                    <div className="text-xs text-gray-500 mt-1">
                      Xato qildi: {workerName} • Sana: {new Date(error.date).toLocaleDateString('uz-UZ')}
                    </div>
                    {error.comment && <div className="text-xs text-gray-600 mt-2">{error.comment}</div>}
                    
                    {error.adminRating ? (
                      <div className="mt-2 text-[11px] font-bold text-yellow-600 flex items-center gap-1.5 bg-yellow-50 w-fit px-2 py-0.5 rounded border border-yellow-100">
                        <Icon icon="solar:star-bold" className="inline h-3.5 w-3.5 text-yellow-500" /> {error.adminRating} Yulduz. • Mukofot: {Number(error.bountyRewardUzs).toLocaleString('uz-UZ')} UZS va {error.bountyXp} XP 
                      </div>
                    ) : user?.role === 'ADMIN' && error.workerId !== null ? (
                      <div className="mt-2 pt-2 border-t border-gray-200">
                        {ratingErrorId === error.id ? (
                          <div className="flex items-center gap-2 mt-1">
                            <span className="text-[11px] text-gray-500 font-bold uppercase">Baho:</span>
                            <input type="number" min="0" max="10" value={ratingValue} onChange={(e) => setRatingValue(Number(e.target.value))} className="w-14 px-2 py-1 text-xs border rounded focus:ring-1 focus:ring-yellow-400 focus:outline-none" />
                            <button onClick={() => handleRateError(error.id)} className="px-2 py-1 bg-indigo-600 text-white text-xs rounded hover:bg-indigo-700 shadow-sm font-medium">Saqlash</button>
                            <button onClick={() => setRatingErrorId(null)} className="text-gray-400 hover:text-gray-600 text-xs font-medium">Bekor</button>
                          </div>
                        ) : (
                          <button onClick={() => { setRatingErrorId(error.id); setRatingValue(10); }} className="text-[11px] text-yellow-600 hover:text-yellow-700 font-bold border border-yellow-400 bg-yellow-50 hover:bg-yellow-100 px-2 py-1 rounded transition flex items-center gap-1.5">
                            <Icon icon="solar:star-bold" className="inline h-3.5 w-3.5" /> Baholash (Bounty Hunter)
                          </button>
                        )}
                      </div>
                    ) : null}
                  </div>
                  {canEditError(error, user?.id, user?.role) && (
                    <div className="ml-4 flex gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingErrorId(error.id);
                          setErrorForm({
                            workerId: error.workerId === null ? 'CUSTOMER' : error.workerId.toString(),
                            stageName: error.stageName,
                            amount: String(error.amount),
                            comment: error.comment || '',
                            date: new Date(error.date).toISOString().split('T')[0],
                          });
                        }}
                        className="rounded-md p-1.5 text-blue-600 hover:bg-blue-50 hover:text-blue-800"
                        title="Tahrirlash"
                        aria-label="Xatoni tahrirlash"
                      >
                        <Icon icon="solar:pen-linear" className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          if (!selectedTask) return;
                          if (!(await confirmAction({ title: "Xato yozuvi o'chirilsinmi?", message: "Uni qayta tiklab bo'lmaydi.", confirmLabel: "O'chirish" }))) return;
                          try {
                            await apiClient.delete(`/tasks/${selectedTask.id}/errors/${error.id}`);
                            const response = await apiClient.get(`/tasks/${selectedTask.id}`);
                            setSelectedTask(response.data);
                            onSuccess?.();
                          } catch (err: any) {
                            toast.error(apiErrorMessage(err, "Xato o'chirilmadi"));
                          }
                        }}
                        className="rounded-md p-1.5 text-red-600 hover:bg-red-50 hover:text-red-800"
                        title="O'chirish"
                        aria-label="Xatoni o'chirish"
                      >
                        <Icon icon="solar:trash-bin-trash-linear" className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="mb-4 text-sm text-gray-500">Xatolar yo'q</div>
        )}

        {/* Yangi xato qo'shish formi */}
        <form id="error-modal-form" onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="error-modal-1" className="block text-sm font-medium text-gray-700 mb-1">Vazifa nomi</label>
            <input id="error-modal-1" type="text" value={selectedTask.title} disabled className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-gray-50 text-gray-600" />
          </div>
          <div>
            <label htmlFor="error-modal-2" className="block text-sm font-medium text-gray-700 mb-1">Ishchi <span className="text-red-500">*</span></label>
            <select id="error-modal-2" required value={errorForm.workerId} onChange={(e) => setErrorForm({ ...errorForm, workerId: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500">
              <option value="">Ishchini tanlang</option>
              <option value="CUSTOMER">Mijoz talabi bo'yicha</option>
              {workers.map((w) => <option key={w.id} value={w.id.toString()}>{w.name}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="error-modal-3" className="block text-sm font-medium text-gray-700 mb-1">Bosqich <span className="text-red-500">*</span></label>
            <select id="error-modal-3" required value={errorForm.stageName} onChange={(e) => setErrorForm({ ...errorForm, stageName: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500">
              <option value="">Bosqichni tanlang</option>
              {STAGES.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="error-modal-4" className="block text-sm font-medium text-gray-700 mb-1">Summa (UZS) <span className="text-red-500">*</span></label>
            <input id="error-modal-4" type="text" inputMode="numeric" required value={errorForm.amount}
              onChange={(e) => { const v = e.target.value; if (v === '' || /^\d{0,15}$/.test(v)) setErrorForm({ ...errorForm, amount: v }); }}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500"
              placeholder="0" />
          </div>
          <div>
            <label htmlFor="error-modal-5" className="block text-sm font-medium text-gray-700 mb-1">Tavsif</label>
            <textarea id="error-modal-5" value={errorForm.comment} onChange={(e) => setErrorForm({ ...errorForm, comment: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500"
              rows={3} placeholder="Xato haqida batafsil ma'lumot" />
          </div>
          <div>
            <label htmlFor="error-modal-6" className="block text-sm font-medium text-gray-700 mb-1">Sana <span className="text-red-500">*</span></label>
            <DateInput id="error-modal-6" required value={errorForm.date} onChange={(value) => setErrorForm({ ...errorForm, date: value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500" />
          </div>
        </form>
        </div>

        <div className="flex shrink-0 gap-3 border-t border-gray-200 px-6 py-4">
          <Button type="button" onClick={() => onClose()} variant="secondary" className="flex-1">
            Bekor qilish
          </Button>
          <Button type="submit" form="error-modal-form" variant="primary" className="flex-1">
            Saqlash
          </Button>
        </div>
      </motion.div>
    </ModalOverlay>
      )}
    </AnimatePresence>
  );
};

export default ErrorModal;
