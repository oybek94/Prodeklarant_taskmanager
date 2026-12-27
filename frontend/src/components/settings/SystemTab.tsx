import { useState } from 'react';
import axios from 'axios';
import apiClient from '../../lib/api';
import { Icon } from '@iconify/react';
import { PasswordConfirmDialog } from './PasswordConfirmDialog';
import { confirmAction } from '../../lib/confirmAction';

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

export const SystemTab = () => {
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

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-gray-100 dark:border-slate-700 p-6 sm:p-8">
        <div className="flex items-center gap-4 mb-4">
          <div className="w-12 h-12 bg-red-50 dark:bg-red-500/10 text-red-600 dark:text-red-400 rounded-xl flex items-center justify-center">
            <Icon icon="solar:database-bold-duotone" className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-gray-900 dark:text-white">Ma'lumotlar zaxirasi</h2>
            <p className="text-sm text-gray-500 dark:text-slate-400 mt-1">Dasturdagi barcha ma'lumotlarni zaxira nusxasini ko'chirib olish</p>
          </div>
        </div>

        <div className="bg-orange-50 dark:bg-orange-500/10 border border-orange-100 dark:border-orange-500/20 rounded-xl p-4 mb-6">
          <div className="flex gap-3">
            <Icon icon="solar:danger-triangle-bold-duotone" className="w-5 h-5 text-orange-500 dark:text-orange-400 flex-shrink-0" />
            <p className="text-sm text-orange-800 dark:text-orange-200">
              Zaxira nusxasi (Backup) barcha jadvallardagi ma'lumotlarni o'z ichiga oladi. Dasturda kutilmaganda
              turli jiddiy muammolar bo'lib, ma'lumotlar o'chib ketsa, shu orqali uni qayta tiklasangiz bo'ladi.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-4">
          <button
            onClick={() => { setError(''); setPending({ type: 'backup' }); }}
            disabled={isBackingUp || isRestoring}
            className="flex items-center justify-center gap-2 px-6 py-3 bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white rounded-xl font-medium transition-colors shadow-sm"
          >
            {isBackingUp ? (
              <>
                <Icon icon="solar:refresh-bold-duotone" className="w-5 h-5 animate-spin" />
                Yuklanmoqda...
              </>
            ) : (
              <>
                <Icon icon="solar:download-bold-duotone" className="w-5 h-5" />
                Zaxira faylini yuklab olish
              </>
            )}
          </button>

          <div className="relative">
            <input 
              type="file" 
              accept=".zip,.json" 
              onChange={handleFileSelected}
              disabled={isBackingUp || isRestoring}
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-not-allowed"
            />
            <button
              disabled={isBackingUp || isRestoring}
              className="flex items-center justify-center gap-2 px-6 py-3 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-xl font-medium transition-colors shadow-sm w-full"
            >
              {isRestoring ? (
                <>
                  <Icon icon="solar:refresh-bold-duotone" className="w-5 h-5 animate-spin" />
                  Tiklanmoqda...
                </>
              ) : (
                <>
                  <Icon icon="solar:upload-bold-duotone" className="w-5 h-5" />
                  Zaxiradan tiklash (Restore)
                </>
              )}
            </button>
          </div>
        </div>
      </div>
      {pending && (
        <PasswordConfirmDialog
          title={pending.type === 'backup' ? 'Zaxirani yuklab olish' : 'Zaxiradan tiklash'}
          message={
            pending.type === 'backup'
              ? "Fayl butun bazani o'z ichiga oladi. Davom etish uchun parolingizni kiriting."
              : `DIQQAT! Bazadagi barcha joriy ma'lumotlar O'CHIRILADI va o'rniga «${pending.file.name}» dagi ma'lumotlar yoziladi. Tiklangach hamma xodim qayta kiradi.`
          }
          confirmLabel={pending.type === 'backup' ? 'Yuklab olish' : "O'chirib, tiklash"}
          loading={isBackingUp || isRestoring}
          error={error}
          onConfirm={(password) => (pending.type === 'backup' ? handleBackup(password) : handleRestore(pending.file, password))}
          onCancel={() => setPending(null)}
        />
      )}
    </div>
  );
};
