import { useEffect, useState } from 'react';
import { Icon } from '@iconify/react';
import toast from 'react-hot-toast';
import axios from 'axios';
import apiClient from '../../lib/api';
import { CopyIconButton } from '../CopyIconButton';

const formatExpiry = (iso: string): string =>
  new Date(iso).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

/** Vazifa hujjatlari uchun 24 soatlik loginsiz link */
export default function ShareLinkCard({ taskId, documentCount }: { taskId: number; documentCount: number }) {
  const [link, setLink] = useState<{ url: string; expiresAt: string; count: number } | null>(null);
  const [busy, setBusy] = useState(false);

  // Boshqa vazifa ochilsa yoki hujjatlar o'zgarsa eski link ko'rsatilmaydi: unda yangi hujjat yo'q
  useEffect(() => setLink(null), [taskId, documentCount]);

  const create = async () => {
    setBusy(true);
    try {
      const { data } = await apiClient.post<{ path: string; expiresAt: string; count: number }>(`/tasks/${taskId}/share-link`);
      setLink({ url: `${window.location.origin}${data.path}`, expiresAt: data.expiresAt, count: data.count });
    } catch (error) {
      const message: unknown = axios.isAxiosError(error) ? error.response?.data?.error : null;
      toast.error(typeof message === 'string' ? message : "Link yaratib bo'lmadi");
    } finally {
      setBusy(false);
    }
  };

  if (!link) {
    return (
      <button
        type="button"
        disabled={busy}
        onClick={() => void create()}
        className="self-start h-11 sm:h-9 px-3.5 rounded-xl sm:rounded-lg text-[13px] font-semibold flex items-center gap-2 text-[#3730a3] dark:text-indigo-300 bg-[#eef0ff] dark:bg-indigo-500/20 hover:bg-[#e0e4ff] dark:hover:bg-indigo-500/30 disabled:opacity-60 transition-colors"
      >
        <Icon icon="solar:link-bold-duotone" className="w-4 h-4" />
        {busy ? 'Yaratilmoqda...' : 'Vaqtinchalik link (1 kun)'}
      </button>
    );
  }
  return (
    <div className="rounded-xl border border-[#d9defa] dark:border-indigo-500/30 bg-[#f7f8ff] dark:bg-indigo-500/10 p-3 flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <input
          readOnly
          aria-label="Vaqtinchalik link"
          value={link.url}
          onFocus={(e) => e.target.select()}
          className="flex-1 min-w-0 h-10 px-3 rounded-lg border border-gray-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-[13px]"
        />
        <CopyIconButton textToCopy={link.url} toastMessage="Link nusxalandi" className="h-10 w-10" />
        <a
          href={`https://t.me/share/url?url=${encodeURIComponent(link.url)}`}
          target="_blank"
          rel="noopener noreferrer"
          title="Telegram orqali yuborish"
          aria-label="Telegram orqali yuborish"
          className="h-10 w-10 inline-flex items-center justify-center rounded-lg text-[#0f7fb8] hover:bg-sky-100 dark:hover:bg-sky-500/20"
        >
          <Icon icon="solar:plain-bold-duotone" className="w-5 h-5" />
        </a>
      </div>
      <div className="text-xs text-[#5d6272] dark:text-gray-400">
        {link.count} ta hujjat, {formatExpiry(link.expiresAt)} gacha ochiladi. Link kimda bo'lsa, o'sha ko'ra oladi.
      </div>
    </div>
  );
}
