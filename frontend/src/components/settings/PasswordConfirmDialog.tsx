import { useState } from 'react';
import { Icon } from '@iconify/react';

interface PasswordConfirmDialogProps {
  title: string;
  message: string;
  confirmLabel: string;
  loading: boolean;
  error: string;
  onConfirm: (password: string) => void;
  onCancel: () => void;
}

/** O'ta muhim amaldan oldin xodim parolini qayta so'raydi */
export const PasswordConfirmDialog = ({ title, message, confirmLabel, loading, error, onConfirm, onCancel }: PasswordConfirmDialogProps) => {
  const [password, setPassword] = useState('');

  return (
    <div className="overlay-dialog fixed inset-0 z-[100] flex items-center justify-center bg-black/40 p-4">
      <form
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onSubmit={(e) => { e.preventDefault(); onConfirm(password); }}
        onKeyDown={(e) => { if (e.key === 'Escape' && !loading) onCancel(); }}
        className="w-full max-w-sm rounded-xl border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-5 shadow-xl"
      >
        <div className="flex items-start gap-3">
          <Icon icon="solar:lock-password-bold-duotone" className="h-6 w-6 shrink-0 text-red-600 dark:text-red-400" />
          <div>
            <h3 className="text-base font-semibold text-gray-900 dark:text-white">{title}</h3>
            <p className="mt-1 text-sm text-gray-600 dark:text-slate-400">{message}</p>
          </div>
        </div>
        <input
          type="password"
          autoFocus
          autoComplete="current-password"
          aria-label="Parolingiz"
          placeholder="Parolingiz"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          disabled={loading}
          className="mt-4 w-full rounded-lg border border-gray-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-gray-900 dark:text-white"
        />
        {error && <p role="alert" className="mt-2 text-sm text-red-600 dark:text-red-400">{error}</p>}
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={onCancel} disabled={loading} className="rounded-lg border border-gray-200 dark:border-slate-600 px-4 py-2 text-sm font-medium text-gray-700 dark:text-slate-300 disabled:opacity-60">
            Bekor qilish
          </button>
          <button type="submit" disabled={loading || !password} className="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-60">
            {loading ? 'Kuting…' : confirmLabel}
          </button>
        </div>
      </form>
    </div>
  );
};
