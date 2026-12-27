import { useCallback, useEffect, useState } from 'react';
import { useBlocker, type BlockerFunction } from 'react-router-dom';
import { Icon } from '@iconify/react';
import { ModalOverlay } from '../common/ModalOverlay';

interface LeaveInvoiceGuardProps {
  /** Saqlanmagan o'zgarish bormi */
  dirty: boolean;
  /** Saqlaydi; maydon to'ldirilmagani yoki xato sababli saqlanmasa — false */
  onSave: () => Promise<boolean>;
}

/**
 * Saqlanmagan invoysdan chiqishda so'raydi: "Bekor qilish", orqaga (brauzerniki ham), yon menyu,
 * bildirishnoma — hammasi shu yerdan o'tadi. Oynani yopish va yangilashda brauzerning o'zi so'raydi.
 */
export function LeaveInvoiceGuard({ dirty, onSave }: LeaveInvoiceGuardProps) {
  const [saving, setSaving] = useState(false);

  const shouldBlock = useCallback<BlockerFunction>(
    ({ currentLocation, nextLocation, historyAction }) =>
      dirty &&
      // REPLACE — dasturning o'z yo'naltirishi; /login — sessiya tugagan, saqlab bo'lmaydi
      historyAction !== 'REPLACE' &&
      nextLocation.pathname !== '/login' &&
      nextLocation.pathname !== currentLocation.pathname,
    [dirty],
  );
  const blocker = useBlocker(shouldBlock);

  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => { event.preventDefault(); };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [dirty]);

  if (blocker.state !== 'blocked') return null;

  const saveAndLeave = async () => {
    setSaving(true);
    const saved = await onSave();
    setSaving(false);
    if (saved) blocker.proceed();
    else blocker.reset();
  };

  return (
    <ModalOverlay compact role="alertdialog" label="Invoysda saqlanmagan o'zgarishlar bor" dismissible={!saving} onClose={() => blocker.reset()} className="z-[120]">
      <div className="w-full max-w-lg rounded-xl border border-gray-200 bg-white p-5 shadow-xl">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-50">
            <Icon icon="solar:danger-triangle-bold-duotone" className="h-5 w-5 text-amber-600" />
          </div>
          <div className="min-w-0">
            <h3 className="text-base font-semibold text-gray-900">Invoysda saqlanmagan o&apos;zgarishlar bor</h3>
            <p className="mt-1 text-sm text-gray-600">Saqlamay chiqsangiz, oxirgi saqlashdan keyingi o&apos;zgarishlar yo&apos;qoladi.</p>
          </div>
        </div>
        <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-end">
          <button type="button" autoFocus onClick={() => blocker.reset()} disabled={saving} className="min-h-10 rounded-lg border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-60">
            Qolish
          </button>
          <button type="button" onClick={() => blocker.proceed()} disabled={saving} className="min-h-10 rounded-lg border border-gray-200 px-4 py-2 text-sm font-medium text-red-600 hover:bg-red-50 disabled:opacity-60">
            Saqlamay chiqish
          </button>
          <button type="button" onClick={() => void saveAndLeave()} disabled={saving} className="min-h-10 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60">
            {saving ? 'Saqlanmoqda…' : 'Saqlash va chiqish'}
          </button>
        </div>
      </div>
    </ModalOverlay>
  );
}
