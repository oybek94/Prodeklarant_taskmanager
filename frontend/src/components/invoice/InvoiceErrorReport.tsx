import { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import apiClient from '../../lib/api';
import { apiErrorMessage } from '../../utils/apiErrorMessage';
import ErrorModal, { type ErrorForm } from '../tasks/ErrorModal';
import type { TaskDetail } from '../tasks/types';

interface InvoiceErrorReportProps {
  taskId: number;
  user: { id: number; role: string } | null | undefined;
  open: boolean;
  onClose: () => void;
  /** Xatolik yozildi: vazifaning yangi holati (invoys shu yerda, sahifadan chiqmasdan ochiladi) */
  onTaskChange: (task: TaskDetail) => void;
}

type Worker = { id: number; name: string; role: string };

const emptyForm = (): ErrorForm => ({ workerId: '', stageName: '', amount: '', comment: '', date: new Date().toISOString().split('T')[0] });

/** Qulflangan invoysda xatolik yozish: Jarayonlar oynasidagi "Xatolar" shu sahifaning o'zida ochiladi */
export function InvoiceErrorReport({ taskId, user, open, onClose, onTaskChange }: InvoiceErrorReportProps) {
  const [task, setTask] = useState<TaskDetail | null>(null);
  const [workers, setWorkers] = useState<Worker[]>([]);
  const [form, setForm] = useState<ErrorForm>(emptyForm);
  const [editingErrorId, setEditingErrorId] = useState<number | null>(null);
  const isAdmin = user?.role === 'ADMIN';

  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; });

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setTask(null); // oyna yangi ma'lumot kelgach ochiladi
    void (async () => {
      try {
        const [taskResponse, workersResponse] = await Promise.all([
          apiClient.get<TaskDetail>(`/tasks/${taskId}`),
          apiClient.get<Worker[]>(isAdmin ? '/users' : '/workers?forDropdown=true'),
        ]);
        if (cancelled) return;
        setForm(emptyForm());
        setEditingErrorId(null);
        setWorkers(Array.isArray(workersResponse.data) ? workersResponse.data : []);
        setTask(taskResponse.data);
      } catch (error) {
        if (cancelled) return;
        toast.error(apiErrorMessage(error, "Xatolik oynasi ochilmadi. Qayta urinib ko'ring."));
        close.current();
      }
    })();
    return () => { cancelled = true; };
  }, [open, taskId, isAdmin]);

  return (
    <ErrorModal
      show={open}
      selectedTask={task}
      workers={workers}
      user={user}
      errorForm={form}
      setErrorForm={setForm}
      editingErrorId={editingErrorId}
      setEditingErrorId={setEditingErrorId}
      onClose={onClose}
      setSelectedTask={(next) => {
        setTask(next);
        if (next) onTaskChange(next);
      }}
    />
  );
}
