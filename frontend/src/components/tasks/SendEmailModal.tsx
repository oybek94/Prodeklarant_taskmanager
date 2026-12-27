import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import type { TaskDetail, TaskStage } from './types';
import { ModalOverlay } from '../common/ModalOverlay';

interface SendEmailForm {
  subject: string;
  body: string;
  recipients: string;
  cc: string;
  bcc: string;
}

interface SendEmailModalProps {
  show: boolean;
  selectedTask: TaskDetail | null;
  sendEmailForm: SendEmailForm;
  setSendEmailForm: React.Dispatch<React.SetStateAction<SendEmailForm>>;
  sendingEmail: boolean;
  sendEmailError: string | null;
  setSendEmailError: (err: string | null) => void;
  taskDocuments: { id: number; name?: string }[];
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
}

const SendEmailModal: React.FC<SendEmailModalProps> = ({
  show, selectedTask, sendEmailForm, setSendEmailForm,
  sendingEmail, sendEmailError, setSendEmailError,
  taskDocuments, onClose, onSubmit,
}) => {
  const formRef = React.useRef<HTMLFormElement>(null);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      if (!sendingEmail && formRef.current) {
        formRef.current.requestSubmit();
      }
    }
  };

  return (
    <AnimatePresence>
      {show && selectedTask && (
    <ModalOverlay
      onClose={() => { onClose(); setSendEmailError(null); }}
      label="Hujjatlarni elektron pochta orqali yuborish"
      guardInput dismissible={!sendingEmail}
      className="z-[110]"
    >
      <motion.div
        className="bg-white dark:bg-slate-900 rounded-lg shadow-2xl p-6 max-w-lg w-full mx-4 max-h-[90vh] overflow-y-auto custom-scrollbar"
        initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 16 }} transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
      >
        <h3 className="text-lg font-semibold text-gray-800 dark:text-gray-100 mb-4">
          Hujjatlarni elektron pochta orqali yuborish
        </h3>
        <form ref={formRef} onSubmit={onSubmit} onKeyDown={handleKeyDown} className="space-y-4">
          {/* Subject */}
          <div>
            <label htmlFor="send-email-modal-1" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
              Mavzu <span className="text-red-500">*</span>
            </label>
            <input id="send-email-modal-1"
              type="text"
              value={sendEmailForm.subject}
              onChange={(e) => setSendEmailForm((f) => ({ ...f, subject: e.target.value }))}
              required
              className="w-full px-3 py-2 border border-gray-300 dark:border-slate-700 dark:bg-slate-800 dark:text-gray-200 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none text-sm"
              placeholder="Email mavzusi"
            />
          </div>
          {/* Body */}
          <div>
            <label htmlFor="send-email-modal-2" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
              Xabar (ixtiyoriy)
            </label>
            <textarea id="send-email-modal-2"
              value={sendEmailForm.body}
              onChange={(e) => setSendEmailForm((f) => ({ ...f, body: e.target.value }))}
              rows={3}
              className="w-full px-3 py-2 border border-gray-300 dark:border-slate-700 dark:bg-slate-800 dark:text-gray-200 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none text-sm resize-none"
              placeholder="Xabar matni"
            />
          </div>
          {/* Recipients */}
          <div>
            <label htmlFor="send-email-modal-3" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
              Qabul qiluvchilar <span className="text-red-500">*</span>
            </label>
            <input id="send-email-modal-3"
              type="text"
              value={sendEmailForm.recipients}
              onChange={(e) => setSendEmailForm((f) => ({ ...f, recipients: e.target.value }))}
              required
              className="w-full px-3 py-2 border border-gray-300 dark:border-slate-700 dark:bg-slate-800 dark:text-gray-200 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none text-sm"
              placeholder="email1@example.com, email2@example.com"
            />
          </div>
          {/* CC */}
          <div>
            <label htmlFor="send-email-modal-4" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
              Nusxa (CC) (ixtiyoriy)
            </label>
            <input id="send-email-modal-4"
              type="text"
              value={sendEmailForm.cc}
              onChange={(e) => setSendEmailForm((f) => ({ ...f, cc: e.target.value }))}
              className="w-full px-3 py-2 border border-gray-300 dark:border-slate-700 dark:bg-slate-800 dark:text-gray-200 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none text-sm"
              placeholder="cc@example.com"
            />
          </div>
          {/* Attached documents */}
          <div>
            <div id="send-email-modal-g5" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
              Ilova qilinadigan fayllar
            </div>
            <ul role="group" aria-labelledby="send-email-modal-g5" className="mt-1 px-3 py-2 border border-gray-200 dark:border-slate-700 rounded-lg bg-gray-50 dark:bg-slate-800/50 text-sm text-gray-700 dark:text-gray-300 list-disc list-inside">
              {taskDocuments.length > 0 ? (
                taskDocuments.map((doc) => (
                  <li key={doc.id}>{doc.name || `Hujjat #${doc.id}`}</li>
                ))
              ) : (
                <li className="list-none text-gray-500 dark:text-gray-400">Hujjatlar yo&apos;q</li>
              )}
            </ul>
          </div>
          {/* Error */}
          {sendEmailError && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
              {sendEmailError}
            </div>
          )}
          {/* Buttons */}
          <div className="flex gap-3 pt-2">
            <button
              type="submit"
              disabled={sendingEmail}
              className="flex-1 px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors font-medium disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {sendingEmail ? 'Yuborilmoqda...' : 'Yuborish (Ctrl+Enter)'}
            </button>
            <button
              type="button"
              onClick={() => { onClose(); setSendEmailError(null); }}
              disabled={sendingEmail}
              className="flex-1 px-4 py-2 bg-gray-200 dark:bg-slate-800 text-gray-700 dark:text-gray-300 rounded-lg hover:bg-gray-300 dark:hover:bg-slate-700 transition-colors font-medium disabled:opacity-50"
            >
              Bekor qilish
            </button>
          </div>
        </form>
      </motion.div>
    </ModalOverlay>
      )}
    </AnimatePresence>
  );
};

export default SendEmailModal;
