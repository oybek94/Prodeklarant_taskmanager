import { useEffect, useState } from 'react';
import { setPasswordPromptHandler } from '../lib/passwordPrompt';
import { PasswordConfirmDialog } from './settings/PasswordConfirmDialog';

interface PendingPrompt {
  error: string;
  resolve: (password: string | null) => void;
}

/** Server parolni qayta so'raganda ochiladigan yagona oyna (App'da bir marta o'rnatiladi) */
export const PasswordPromptHost = () => {
  const [pending, setPending] = useState<PendingPrompt | null>(null);

  useEffect(() => {
    setPasswordPromptHandler((error) => new Promise((resolve) => setPending({ error, resolve })));
    return () => setPasswordPromptHandler(null);
  }, []);

  if (!pending) return null;
  const finish = (password: string | null) => {
    setPending(null);
    pending.resolve(password);
  };
  return (
    <PasswordConfirmDialog
      title="Parolingizni tasdiqlang"
      message="Bu amal kirish huquqlariga ta'sir qiladi. Davom etish uchun O'Z parolingizni kiriting."
      confirmLabel="Tasdiqlash"
      loading={false}
      error={pending.error}
      onConfirm={finish}
      onCancel={() => finish(null)}
    />
  );
};
