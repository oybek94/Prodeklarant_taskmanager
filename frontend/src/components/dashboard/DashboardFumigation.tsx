import React, { useState, useEffect, useCallback } from 'react';
import { Icon } from '@iconify/react';
import toast from 'react-hot-toast';
import api from '../../lib/api';
import { useSocket } from '../../contexts/SocketContext';
import { useAuth } from '../../contexts/AuthContext';
import { confirmAction } from '../../lib/confirmAction';
import { apiErrorMessage } from '../../utils/apiErrorMessage';
import { CardEmpty, CardError, CardLoading, DashboardCard } from './DashboardCard';

interface FumigationReminder {
  id: number;
  truckNumber: string;
  remindAt: string;
  sentAt: string | null;
  createdAt: string;
  createdBy: { id: number; name: string };
}

const TASHKENT_OFFSET_MS = 5 * 60 * 60 * 1000;
const SENT_VISIBLE_MS = 24 * 60 * 60 * 1000;

/** Toshkent devor soati `YYYY-MM-DDTHH:mm` ko'rinishida (brauzer TZ'ga bog'liq emas) */
const tashkentInputValue = (offsetMinutes: number): string =>
  new Date(Date.now() + offsetMinutes * 60 * 1000 + TASHKENT_OFFSET_MS).toISOString().slice(0, 16);

const tashkentDateKey = (ms: number): string =>
  new Date(ms + TASHKENT_OFFSET_MS).toISOString().slice(0, 10);

const formatClock = (iso: string): string =>
  new Date(iso).toLocaleTimeString('ru-RU', {
    timeZone: 'Asia/Tashkent',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

/** "Bugun" / "Ertaga" / "05.11" */
const formatDayLabel = (iso: string, nowMs: number): string => {
  const key = tashkentDateKey(new Date(iso).getTime());
  if (key === tashkentDateKey(nowMs)) return 'Bugun';
  if (key === tashkentDateKey(nowMs + 24 * 60 * 60 * 1000)) return 'Ertaga';
  return new Date(iso).toLocaleDateString('ru-RU', { timeZone: 'Asia/Tashkent', day: '2-digit', month: '2-digit' });
};

const formatRemaining = (iso: string, nowMs: number): string => {
  const diffMin = Math.ceil((new Date(iso).getTime() - nowMs) / 60000);
  if (diffMin <= 0) return 'hozir';
  const h = Math.floor(diffMin / 60);
  const m = diffMin % 60;
  if (h === 0) return `${m} daq`;
  return m === 0 ? `${h} soat` : `${h} soat ${m} daq`;
};

/** Kiritilgandan rasmiylashtirishgacha o'tgan ulush, 0..100 */
const progressPercent = (r: FumigationReminder, nowMs: number): number => {
  const start = new Date(r.createdAt).getTime();
  const end = new Date(r.remindAt).getTime();
  if (end <= start) return 100;
  return Math.min(100, Math.max(0, Math.round(((nowMs - start) / (end - start)) * 100)));
};

const DashboardFumigation: React.FC = () => {
  const { user } = useAuth();
  const socket = useSocket();
  const [reminders, setReminders] = useState<FumigationReminder[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [truckNumber, setTruckNumber] = useState('');
  const [remindAt, setRemindAt] = useState(() => tashkentInputValue(210));
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [nowMs, setNowMs] = useState(() => Date.now());

  const fetchData = useCallback(async () => {
    try {
      const res = await api.get<FumigationReminder[]>('/fumigation-reminders');
      setReminders(res.data);
      setLoaded(true);
      setLoadError(false);
    } catch (err) {
      console.error('Failed to fetch fumigation reminders:', err);
      // Ro'yxat allaqachon ekranda bo'lsa u qoladi; bo'lmasa "eslatma yo'q" deb aldamaymiz
      setLoadError(true);
    }
  }, []);

  useEffect(() => {
    fetchData();
    if (!socket) return;
    const handleUpdate = () => fetchData();
    socket.on('fumigation:updated', handleUpdate);
    return () => {
      socket.off('fumigation:updated', handleUpdate);
    };
  }, [fetchData, socket]);

  // Qolgan vaqt va "yuborildi" holatini yangilab turish
  useEffect(() => {
    const timer = setInterval(() => {
      setNowMs(Date.now());
      fetchData();
    }, 30000);
    return () => clearInterval(timer);
  }, [fetchData]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = truckNumber.replace(/\s+/g, '').toUpperCase();
    if (normalized.length < 3 || !remindAt) return;
    setError('');
    try {
      setSubmitting(true);
      // datetime-local Toshkent soati sifatida talqin qilinadi (+05:00)
      await api.post('/fumigation-reminders', {
        truckNumber: normalized,
        remindAt: new Date(`${remindAt}:00+05:00`).toISOString(),
      });
      setTruckNumber('');
      setRemindAt(tashkentInputValue(210));
      fetchData();
    } catch (err) {
      setError(apiErrorMessage(err, 'Eslatma saqlanmadi'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (reminder: FumigationReminder) => {
    // Yuborilgani shunchaki yozuv; kutilayotgani o'chsa, xabar umuman kelmaydi
    if (!reminder.sentAt && !(await confirmAction({
      title: "Eslatma o'chirilsinmi?",
      message: `${reminder.truckNumber} uchun ${formatClock(reminder.remindAt)} dagi xabar yuborilmaydi.`,
      confirmLabel: "O'chirish",
    }))) return;
    try {
      await api.delete(`/fumigation-reminders/${reminder.id}`);
      setReminders((prev) => prev.filter((r) => r.id !== reminder.id));
    } catch (err) {
      toast.error(apiErrorMessage(err, "Eslatma o'chirilmadi"));
    }
  };

  // Yuborilgan eslatma 24 soat ko'rinadi, keyin yo'qoladi (backend ham shunday filtrlaydi)
  const pending = reminders.filter((r) => !r.sentAt);
  const sent = reminders.filter((r) => r.sentAt && nowMs - new Date(r.sentAt).getTime() < SENT_VISIBLE_MS);

  const chipClass =
    'min-h-[36px] px-3.5 rounded-full border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-[13px] font-bold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-900/30 transition-colors';

  return (
    <DashboardCard
      title="Fumigatsiya eslatmalari"
      subtitle="Vaqti kelganda Telegramga xabar boradi"
      icon="solar:bell-bing-bold-duotone"
      action={pending.length > 0 && (
        <span className="whitespace-nowrap rounded-full bg-amber-100 px-3 py-1.5 text-xs font-bold text-amber-800 dark:bg-amber-400/15 dark:text-amber-300">
          {pending.length} kutmoqda
        </span>
      )}
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-2">
        {/* Tor kartada sana o'z qatoriga tushadi: vaqti kesilib qolmasin */}
        <div className="flex flex-wrap gap-2">
          <input
            type="text"
            value={truckNumber}
            onChange={(e) => setTruckNumber(e.target.value)}
            placeholder="40232BAA"
            maxLength={20}
            aria-label="Fura raqami"
            className="min-h-[44px] min-w-0 flex-1 basis-[124px] rounded-xl border border-slate-300 bg-slate-50 px-3 text-[15px] font-bold uppercase tracking-wider text-gray-900 outline-none dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
          />
          <input
            type="datetime-local"
            value={remindAt}
            onChange={(e) => setRemindAt(e.target.value)}
            aria-label="Rasmiylashtirish vaqti (Toshkent)"
            className="min-h-[44px] min-w-0 flex-[2] basis-[190px] rounded-xl border border-slate-300 bg-slate-50 px-2.5 text-sm font-semibold text-gray-900 outline-none dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
          />
          <button
            type="submit"
            disabled={submitting || truckNumber.trim().length < 3}
            aria-label="Eslatma qo'shish"
            className="flex min-h-[44px] min-w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {submitting ? (
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent"></span>
            ) : (
              <Icon icon="solar:add-circle-bold-duotone" className="h-6 w-6" />
            )}
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold text-slate-500 dark:text-gray-400">Tezkor:</span>
          <button type="button" onClick={() => setRemindAt(tashkentInputValue(210))} className={chipClass}>+3.5 soat</button>
          <button type="button" onClick={() => setRemindAt(tashkentInputValue(240))} className={chipClass}>+4 soat</button>
        </div>
        {error && <p className="m-0 text-xs font-medium text-red-700 dark:text-red-400">{error}</p>}
      </form>

      {loadError && !loaded ? (
        <CardError onRetry={fetchData} />
      ) : !loaded ? (
        <CardLoading className="min-h-[120px]" />
      ) : pending.length + sent.length === 0 ? (
        <CardEmpty icon="solar:bell-bing-bold-duotone">Eslatmalar yo'q. Fura raqami va vaqtini kiriting.</CardEmpty>
      ) : (
      <ul className="m-0 flex flex-1 list-none flex-col gap-2.5 overflow-y-auto p-0 pr-0.5 custom-scrollbar sm:max-h-[300px]">
            {pending.map((r) => {
              const canDelete = user?.role === 'ADMIN' || user?.id === r.createdBy.id;
              const percent = progressPercent(r, nowMs);
              return (
                <li key={r.id} className="rounded-xl border border-slate-200 dark:border-gray-800 bg-slate-50 dark:bg-gray-800/60 py-3 pl-3.5 pr-3">
                  <div className="flex items-center justify-between gap-3">
                    <span className="inline-flex min-w-0 items-stretch overflow-hidden rounded-[7px] border-2 border-[#0F172A] dark:border-[#F4F4F5] bg-[#F8FAFC] dark:bg-[#F4F4F5]">
                      <span className="flex shrink-0 items-center bg-blue-700 px-1.5 text-[11px] font-bold text-white">UZ</span>
                      <span className="truncate px-2.5 py-1 text-[15px] font-bold tracking-[0.07em] text-slate-900">{r.truckNumber}</span>
                    </span>
                    {canDelete && (
                      <button
                        onClick={() => handleDelete(r)}
                        type="button"
                        aria-label={`Eslatmani o'chirish: ${r.truckNumber}`}
                        title="Eslatmani o'chirish"
                        className="-my-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] text-slate-500 dark:text-gray-400 hover:bg-red-50 dark:hover:bg-red-500/10 hover:text-red-600 transition-colors"
                      >
                        <Icon icon="solar:trash-bin-trash-bold-duotone" className="w-[18px] h-[18px]" />
                      </button>
                    )}
                  </div>
                  <div className="mt-2.5 flex items-center gap-3">
                    <div className="shrink-0 text-xl font-bold leading-none tabular-nums text-gray-900 dark:text-white">{formatClock(r.remindAt)}</div>
                    <div className="min-w-0 flex-1 truncate text-xs font-semibold text-slate-500 dark:text-gray-400">
                      {formatDayLabel(r.remindAt, nowMs)} · {r.createdBy.name.split(' ')[0]} kiritdi
                    </div>
                    <span className="shrink-0 whitespace-nowrap rounded-full bg-amber-100 dark:bg-amber-400/15 px-2.5 py-1.5 text-xs font-bold text-amber-800 dark:text-amber-300">
                      {formatRemaining(r.remindAt, nowMs)}
                    </span>
                  </div>
                  <div
                    role="img"
                    aria-label={`Muddatning ${percent} foizi o'tdi`}
                    className="mt-3 h-[5px] overflow-hidden rounded-full bg-slate-200 dark:bg-gray-700"
                  >
                    <div className="h-full rounded-full bg-emerald-600 dark:bg-emerald-400 transition-all" style={{ width: `${percent}%` }}></div>
                  </div>
                </li>
              );
            })}

            {sent.map((r) => {
              const canDelete = user?.role === 'ADMIN' || user?.id === r.createdBy.id;
              return (
                <li key={r.id} className="flex items-center gap-3 rounded-xl border border-dashed border-slate-200 dark:border-gray-700 py-2.5 pl-3.5 pr-3">
                  <span className="inline-flex shrink-0 overflow-hidden rounded-[7px] border-2 border-slate-400 dark:border-gray-500">
                    <span className="px-2.5 py-0.5 text-sm font-bold tracking-[0.07em] text-slate-500 dark:text-gray-400">{r.truckNumber}</span>
                  </span>
                  <div className="min-w-0 flex-1 truncate text-xs font-semibold text-slate-500 dark:text-gray-400">
                    {formatClock(r.sentAt as string)} · Telegramga yuborildi
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                    <Icon icon="solar:check-circle-bold-duotone" className="w-4 h-4" />
                    Yuborildi
                  </span>
                  {canDelete && (
                    <button
                      onClick={() => handleDelete(r)}
                      type="button"
                      aria-label={`Ro'yxatdan olib tashlash: ${r.truckNumber}`}
                      title="Ro'yxatdan olib tashlash"
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-500 dark:text-gray-400 hover:text-red-600 transition-colors"
                    >
                      <Icon icon="solar:trash-bin-trash-bold-duotone" className="w-4 h-4" />
                    </button>
                  )}
                </li>
              );
            })}
      </ul>
      )}
    </DashboardCard>
  );
};

export default DashboardFumigation;
