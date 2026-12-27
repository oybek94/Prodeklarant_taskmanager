import { useEffect, useState } from 'react';
import { setConfirmHandler, type ConfirmRequest } from '../lib/confirmAction';
import { ConfirmDialog } from './common/ConfirmDialog';

interface PendingConfirm extends ConfirmRequest {
  resolve: (confirmed: boolean) => void;
}

/** confirmAction() so'rovlarini ko'rsatadigan yagona oyna (App'da bir marta o'rnatiladi) */
export const ConfirmHost = () => {
  const [pending, setPending] = useState<PendingConfirm | null>(null);

  useEffect(() => {
    setConfirmHandler((request) => new Promise((resolve) => setPending((previous) => {
      previous?.resolve(false);
      return { ...request, resolve };
    })));
    return () => setConfirmHandler(null);
  }, []);

  if (!pending) return null;
  const finish = (confirmed: boolean) => {
    setPending(null);
    pending.resolve(confirmed);
  };
  return (
    <ConfirmDialog
      open
      className="z-[200]"
      title={pending.title}
      message={pending.message}
      confirmLabel={pending.confirmLabel}
      tone={pending.tone}
      hideCancel={pending.hideCancel}
      onConfirm={() => finish(true)}
      onCancel={() => finish(Boolean(pending.hideCancel))}
    />
  );
};
