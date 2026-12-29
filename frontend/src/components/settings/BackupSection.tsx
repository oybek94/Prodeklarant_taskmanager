import { useRef, useState } from 'react';
import axios from 'axios';
import { Icon } from '@iconify/react';
import apiClient from '../../lib/api';
import { PasswordConfirmDialog } from './PasswordConfirmDialog';
import { confirmAction } from '../../lib/confirmAction';
import { CARD, DANGER_BUTTON, MUTED, PRIMARY } from '../common/ui';

/** responseType: 'blob' so'rovida xato matni ham Blob bo'lib keladi */
const readError = async (e: unknown, fallback: string): Promise<string> => {
  if (!axios.isAxiosError(e)) return e instanceof Error ? e.message : fallback;
  try {
    const data: unknown = e.response?.data instanceof Blob ? JSON.parse(await e.response.data.text()) : e.response?.data;
    const message = (data as { error?: unknown } | undefined)?.error;
    return typeof message === 'string' ? message : fallback;
  } catch {
    return fallback;
  }
};

export default function BackupSection() {
  const fileRef = useRef<HTMLInputElement>(null);
  const [isBackingUp, setIsBackingUp] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);
  // Parol so'ralayotgan amal
  const [pending, setPending] = useState<{ type: 'backup' } | { type: 'restore'; file: File } | null>(null);
  const [error, setError] = useState('');

  const handleBackup = async (password: string) => {
    try {
      setError('');
      setIsBackingUp(true);
      const response = await apiClient.post('/system/backup', { password }, { responseType: 'blob', timeout: 5 * 60 * 1000 });
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `prodeklarant-backup-${new Date().toISOString().slice(0, 10)}.zip`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      setPending(null);
    } catch (e) {
      setError(await readError(e, "Zaxira olishda xatolik yuz berdi. Iltimos qayta urinib ko'ring."));
    } finally {
      setIsBackingUp(false);
    }
  };

  const handleFileSelected = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setError('');
    setPending({ type: 'restore', file });
  };

  const handleRestore = async (file: File, password: string) => {
    try {
      setIsRestoring(true);
      setError('');
      const formData = new FormData();
      formData.append('password', password);
      formData.append('file', file);

      const res = await apiClient.post('/system/restore', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
        // Tiklash bitta tranzaksiyada bir necha daqiqa olishi mumkin (backend: 10 daq)
        timeout: 10 * 60 * 1000,
      });
      // Sahifa yangilanadi, shuning uchun toast emas: xodim natijani o'qib, o'zi davom etadi
      await confirmAction({
        title: "Ma'lumotlar tiklandi",
        message: res.data.message || "Yangi ma'lumotlar ko'rinishi uchun sahifa yangilanadi.",
        confirmLabel: 'Sahifani yangilash',
        tone: 'primary',
        hideCancel: true,
      });
      window.location.reload();
    } catch (e) {
      setError(await readError(e, 'Tiklashda xatolik yuz berdi'));
    } finally {
      setIsRestoring(false);
    }
  };

  const busy = isBackingUp || isRestoring;
  const spinner = <Icon icon="solar:refresh-bold-duotone" className="h-5 w-5 animate-spin" aria-hidden="true" />;

  return (
    <>
      <section aria-labelledby="backup-title" className={CARD}>
        <h2 id="backup-title" className="m-0 text-base font-bold">Zaxira nusxasi</h2>
        <p className={`mb-4 mt-0.5 text-sm ${MUTED}`}>Bazadagi hamma ma'lumot bitta faylda: mijozlar, vazifalar, invoyslar, pul yozuvlari. Yuklangan hujjat fayllari unga kirmaydi.</p>
        <button type="button" disabled={busy} onClick={() => { setError(''); setPending({ type: 'backup' }); }} className={PRIMARY}>
          {isBackingUp ? spinner : <Icon icon="solar:download-bold-duotone" className="h-5 w-5" aria-hidden="true" />}
          {isBackingUp ? 'Tayyorlanmoqda' : 'Zaxirani yuklab olish'}
        </button>
      </section>

      <section aria-labelledby="restore-title" className={CARD}>
        <h2 id="restore-title" className="m-0 text-base font-bold">Zaxiradan tiklash</h2>
        <p className={`mb-4 mt-0.5 text-sm ${MUTED}`}>Bazadagi hozirgi hamma ma'lumot o'chadi va o'rniga fayldagisi yoziladi. Zaxiradan keyin kiritilgani yo'qoladi, shuning uchun avval yangi zaxira oling.</p>
        <input ref={fileRef} type="file" accept=".zip,.json" aria-label="Zaxira fayli" tabIndex={-1} onChange={handleFileSelected} className="hidden" />
        <button type="button" disabled={busy} onClick={() => fileRef.current?.click()} className={DANGER_BUTTON}>
          {isRestoring ? spinner : <Icon icon="solar:upload-bold-duotone" className="h-5 w-5" aria-hidden="true" />}
          {isRestoring ? 'Tiklanmoqda' : 'Zaxira faylini tanlash'}
        </button>
      </section>

      {pending && (
        <PasswordConfirmDialog
          title={pending.type === 'backup' ? 'Zaxirani yuklab olish' : 'Zaxiradan tiklash'}
          message={
            pending.type === 'backup'
              ? "Fayl butun bazani o'z ichiga oladi, uni begonaga bermang. Prodeklarant parolingizni yozing (Google paroli emas)."
              : `DIQQAT! Bazadagi barcha joriy ma'lumotlar O'CHIRILADI va o'rniga «${pending.file.name}» dagi ma'lumotlar yoziladi. Tiklangach hamma xodim qayta kiradi. Prodeklarant parolingizni yozing (Google paroli emas).`
          }
          confirmLabel={pending.type === 'backup' ? 'Yuklab olish' : "O'chirib, tiklash"}
          loading={busy}
          error={error}
          onConfirm={(password) => (pending.type === 'backup' ? handleBackup(password) : handleRestore(pending.file, password))}
          onCancel={() => setPending(null)}
        />
      )}
    </>
  );
}
