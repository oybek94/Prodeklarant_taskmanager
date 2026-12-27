import React from 'react';
import { ModalOverlay } from '../common/ModalOverlay';

interface Worker {
    id: number;
    name: string;
    email: string;
    role: string;
    position?: string;
    salary?: number;
    branch?: { id: number; name: string };
    createdAt?: string;
    phone?: string;
    currentDebt?: number;
    salaryCurrency?: 'USD' | 'UZS';
}

interface WorkerFormModalProps {
    showForm: boolean;
    isMobile: boolean;
    isNewWorkerRoute: boolean;
    editWorkerId: number | null;
    editingWorker: Worker | null;
    form: any;
    setForm: (form: any) => void;
    branches: { id: number; name: string }[];
    handleSubmit: (e: React.FormEvent) => void;
    handleClose: () => void;
}

const WorkerFormModal = React.memo(({
    showForm,
    isMobile,
    isNewWorkerRoute,
    editWorkerId,
    editingWorker,
    form,
    setForm,
    branches,
    handleSubmit,
    handleClose
}: WorkerFormModalProps) => {

    const showWorkerForm = showForm || (isMobile && isNewWorkerRoute);
    if (!showWorkerForm) return null;

    return (
        <ModalOverlay
          onClose={handleClose}
          label={editingWorker ? 'Ishchini tahrirlash' : "Yangi ishchi qo'shish"}
          guardInput
          className={isMobile && (isNewWorkerRoute || editWorkerId) ? 'items-start bg-white backdrop-blur-none' : undefined}
        >
            <div
                className={isMobile && (isNewWorkerRoute || editWorkerId)
                    ? 'bg-white w-full h-full p-6 overflow-y-auto'
                    : 'bg-white rounded-lg shadow-2xl p-6 max-w-lg w-full mx-4'}
                style={isMobile && (isNewWorkerRoute || editWorkerId) ? undefined : { animation: 'modalFadeIn 0.4s cubic-bezier(0.34, 1.56, 0.64, 1)' }}
                onClick={(e) => e.stopPropagation()}
            >
                <div className="flex justify-between items-center mb-6">
                    <h2 className="text-xl font-semibold text-gray-800">
                        {editingWorker ? 'Ishchini tahrirlash' : 'Yangi ishchi qo\'shish'}
                    </h2>
                    <button aria-label="Yopish"
                        onClick={handleClose}
                        className="text-gray-400 hover:text-gray-600 text-2xl font-bold leading-none"
                    >
                        ×
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="space-y-4">
                    <div>
                        <label htmlFor="worker-form-modal-1" className="block text-sm font-medium text-gray-700 mb-1">
                            Ism <span className="text-red-500">*</span>
                        </label>
                        <input id="worker-form-modal-1"
                            type="text"
                            required
                            value={form.name}
                            onChange={(e) => setForm({ ...form, name: e.target.value })}
                            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                            placeholder="Ishchi ismi"
                        />
                    </div>

                    <div>
                        <label htmlFor="worker-form-modal-2" className="block text-sm font-medium text-gray-700 mb-1">
                            Telefon <span className="text-red-500">*</span>
                        </label>
                        <input id="worker-form-modal-2"
                            type="tel"
                            inputMode="tel"
                            required
                            value={form.phone}
                            onChange={(e) => setForm({ ...form, phone: e.target.value })}
                            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                            placeholder="90 123 45 67"
                        />
                        <p className="mt-1 text-xs text-gray-500">
                            Har bir xodimda alohida raqam bo'lishi kerak.
                        </p>
                    </div>

                    <div>
                        <label htmlFor="worker-google-email" className="block text-sm font-medium text-gray-700 mb-1">
                            Google akkaunt pochtasi {!editingWorker && <span className="text-red-500">*</span>}
                        </label>
                        <input
                            id="worker-google-email"
                            type="email"
                            required={!editingWorker}
                            autoComplete="off"
                            value={form.googleEmail}
                            onChange={(e) => setForm({ ...form, googleEmail: e.target.value })}
                            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                            placeholder="xodim@gmail.com"
                        />
                        <p className="mt-1 text-xs text-gray-500">
                            Xodim tizimga faqat shu Google akkaunti bilan kiradi. Bo'sh bo'lsa, kira olmaydi. Gmail yoki boshqa pochta bo'lishi mumkin, aynan to'g'ri yozing.
                        </p>
                    </div>

                    <div>
                        <label htmlFor="worker-form-modal-3" className="block text-sm font-medium text-gray-700 mb-1">
                            Parol {!editingWorker && <span className="text-red-500">*</span>}
                        </label>
                        <input id="worker-form-modal-3"
                            type="password"
                            required={!editingWorker}
                            minLength={8}
                            autoComplete="new-password"
                            value={form.password}
                            onChange={(e) => setForm({ ...form, password: e.target.value })}
                            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                            placeholder={editingWorker ? "O'zgartirmaslik uchun bo'sh qoldiring" : 'Kamida 8 belgi'}
                        />
                        <p className="mt-1 text-xs text-gray-500">
                            {editingWorker
                                ? "Bo'sh qoldirilsa amaldagi parol saqlanadi. Yangi parol kamida 8 belgi."
                                : 'Kamida 8 belgi.'}
                        </p>
                    </div>

                    <div>
                        <label htmlFor="worker-form-modal-4" className="block text-sm font-medium text-gray-700 mb-1">
                            Role <span className="text-red-500">*</span>
                        </label>
                        <select id="worker-form-modal-4"
                            required
                            value={form.role}
                            onChange={(e) => setForm({ ...form, role: e.target.value as 'ADMIN' | 'MANAGER' | 'DEKLARANT' | 'SELLER', branchId: e.target.value === 'MANAGER' ? '' : form.branchId })}
                            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        >
                            <option value="DEKLARANT">DEKLARANT</option>
                            <option value="MANAGER">MANAGER</option>
                            <option value="SELLER">SOTUVCHI (SELLER)</option>
                            <option value="ADMIN">ADMIN</option>
                        </select>
                    </div>

                    {form.role !== 'MANAGER' && (
                        <div>
                            <label htmlFor="worker-form-modal-5" className="block text-sm font-medium text-gray-700 mb-1">
                                Filial <span className="text-red-500">*</span>
                            </label>
                            <select id="worker-form-modal-5"
                                required={form.role !== ('MANAGER' as any)}
                                value={form.branchId}
                                onChange={(e) => setForm({ ...form, branchId: e.target.value })}
                                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                            >
                                <option value="">Filialni tanlang</option>
                                {branches.map((branch) => (
                                    <option key={branch.id} value={branch.id.toString()}>
                                        {branch.name}
                                    </option>
                                ))}
                            </select>
                        </div>
                    )}

                    <div>
                        <label htmlFor="worker-form-modal-6" className="block text-sm font-medium text-gray-700 mb-1">
                            Oylik maosh
                        </label>
                        <input id="worker-form-modal-6"
                            type="number"
                            step="0.01"
                            value={form.salary}
                            onChange={(e) => setForm({ ...form, salary: e.target.value })}
                            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                            placeholder="0.00"
                        />
                    </div>

                    <div className="flex gap-3 pt-4">
                        <button
                            type="button"
                            onClick={handleClose}
                            className="flex-1 px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 transition-colors"
                        >
                            Bekor qilish
                        </button>
                        <button
                            type="submit"
                            className="flex-1 px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors"
                        >
                            Qo'shish
                        </button>
                    </div>
                </form>
            </div>
        </ModalOverlay>
    );
});

export default WorkerFormModal;
