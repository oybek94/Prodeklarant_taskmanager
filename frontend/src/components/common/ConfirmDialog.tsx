import { Icon } from '@iconify/react';
import { ModalOverlay } from './ModalOverlay';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  /** danger — qaytarib bo'lmaydigan amal (qizil), primary — oddiy tasdiq */
  tone?: 'danger' | 'primary';
  loading?: boolean;
  hideCancel?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  className?: string;
}

export function ConfirmDialog({
  open, title, message, confirmLabel = "O'chirish", cancelLabel = 'Bekor qilish', tone = 'danger', loading = false, hideCancel = false, onConfirm, onCancel, className,
}: ConfirmDialogProps) {
  if (!open) return null;
  const danger = tone === 'danger';
  return (
    <ModalOverlay compact role="alertdialog" label={title} dismissible={!loading} onClose={onCancel} className={className}>
      <div className="w-full max-w-sm rounded-xl border border-gray-200 bg-white p-5 shadow-xl">
        <div className="flex items-start gap-3">
          <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${danger ? 'bg-red-50' : 'bg-indigo-50 dark:bg-indigo-500/15'}`}>
            <Icon
              icon={danger ? 'solar:danger-triangle-bold-duotone' : 'solar:question-circle-bold-duotone'}
              className={`h-5 w-5 ${danger ? 'text-red-600' : 'text-indigo-600'}`}
            />
          </div>
          <div className="min-w-0">
            <h3 className="text-base font-semibold text-gray-900">{title}</h3>
            {message && <p className="mt-1 whitespace-pre-line text-sm text-gray-600">{message}</p>}
          </div>
        </div>
        <div className="mt-5 flex justify-end gap-2">
          {/* Fokus "Bekor qilish"da: Enter tasodifan bosilsa hech narsa o'chmaydi */}
          {!hideCancel && (
            <button type="button" autoFocus onClick={onCancel} disabled={loading} className="min-h-10 rounded-lg border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-60">{cancelLabel}</button>
          )}
          <button
            type="button"
            autoFocus={hideCancel}
            onClick={onConfirm}
            disabled={loading}
            className={`min-h-10 rounded-lg px-4 py-2 text-sm font-medium text-white disabled:opacity-60 ${danger ? 'bg-red-600 hover:bg-red-700' : 'bg-indigo-600 hover:bg-indigo-700'}`}
          >
            {loading ? 'Kuting…' : confirmLabel}
          </button>
        </div>
      </div>
    </ModalOverlay>
  );
}
