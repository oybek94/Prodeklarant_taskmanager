import { useCallback, useEffect, useRef } from 'react';
import { useBlocker, type BlockerFunction } from 'react-router-dom';
import { confirmAction } from '../lib/confirmAction';

/**
 * Saqlanmagan yozuv bo'lsa, sahifadan chiqishdan oldin so'raydi (havola, "Keyingi", brauzerning orqaga tugmasi).
 * Qaytgan funksiya chaqirilsa, keyingi o'tish so'ralmaydi — yozuv hozirgina saqlangan bo'lsa.
 */
export function useLeaveGuard(dirty: boolean, title: string): () => void {
  const allowed = useRef(false);
  const shouldBlock = useCallback<BlockerFunction>(
    ({ currentLocation, nextLocation, historyAction }) =>
      dirty && !allowed.current &&
      // REPLACE — dasturning o'z yo'naltirishi; /login — sessiya tugagan, saqlab bo'lmaydi
      historyAction !== 'REPLACE' &&
      nextLocation.pathname !== '/login' &&
      nextLocation.pathname !== currentLocation.pathname,
    [dirty],
  );
  const blocker = useBlocker(shouldBlock);

  useEffect(() => {
    if (blocker.state !== 'blocked') return;
    void confirmAction({ title, message: "Chiqib ketsangiz, u yo'qoladi.", confirmLabel: 'Saqlamay chiqish' })
      .then((leave) => (leave ? blocker.proceed() : blocker.reset()));
  }, [blocker, title]);

  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => { event.preventDefault(); };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [dirty]);

  return useCallback(() => { allowed.current = true; }, []);
}
