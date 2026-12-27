import { useState, useEffect, useCallback } from 'react';
import { Icon } from '@iconify/react';
import toast from 'react-hot-toast';
import { useNavigate } from 'react-router-dom';
import apiClient from '../lib/api';
import { confirmAction } from '../lib/confirmAction';
import { apiErrorMessage } from '../utils/apiErrorMessage';
import { invalidateUnreadNotifications } from '../lib/unreadNotifications';
import { useNotifications } from '../hooks/useNotifications';
import type { AppNotification } from '../hooks/useNotifications';
import BXMModal from '../components/tasks/BxmModal';

const DAY_MS = 24 * 60 * 60 * 1000;
const startOfDay = (value: Date): number => new Date(value.getFullYear(), value.getMonth(), value.getDate()).getTime();

const dayLabel = (iso: string): string => {
  const date = new Date(iso);
  const days = Math.round((startOfDay(new Date()) - startOfDay(date)) / DAY_MS);
  if (days <= 0) return 'Bugun';
  if (days === 1) return 'Kecha';
  return date.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric' });
};

/** Bugungi xabarda qancha vaqt o'tgani, eskisida soati (kuni sarlavhada turibdi) */
const timeLabel = (iso: string): string => {
  const date = new Date(iso);
  const minutes = Math.floor((Date.now() - date.getTime()) / 60000);
  if (startOfDay(date) !== startOfDay(new Date())) return date.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
  if (minutes < 1) return 'hozir';
  return minutes < 60 ? `${minutes} daq` : `${Math.floor(minutes / 60)} soat`;
};

const processIdOf = (n: AppNotification): number | null => {
  const id: unknown = n.metadata?.taskProcessId;
  return typeof id === 'number' ? id : null;
};
/** Xodimdan javob kutayotgan eslatma: jarayon tayyor bo'ldimi yoki yo'q */
const needsAnswer = (n: AppNotification): boolean =>
  !n.read && (n.type === 'PROCESS_REMINDER' || n.type === 'PROCESS_ESCALATED') && processIdOf(n) !== null;

const showError = (error: unknown): void => { toast.error(apiErrorMessage(error, 'Javob saqlanmadi')); };

const CARD = 'rounded-2xl border border-[#E3E6EB] dark:border-gray-700 bg-white dark:bg-gray-800';
const MUTED = 'text-[#5B6472] dark:text-gray-400';

const Notifications = () => {
  const navigate = useNavigate();
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | 'unread'>('all');

  // BXM Modal state
  const [showBXMModal, setShowBXMModal] = useState(false);
  const [bxmMultiplier, setBxmMultiplier] = useState('1.5');
  const [afterHoursDeclaration, setAfterHoursDeclaration] = useState(false);
  const [currentBxmUsd, setCurrentBxmUsd] = useState(34.4);
  const [currentBxmUzs, setCurrentBxmUzs] = useState(412000);
  const [pendingDeclarationNotif, setPendingDeclarationNotif] = useState<AppNotification | null>(null);

  const formatBxmAmountInSum = (multiplier: number) => {
    return new Intl.NumberFormat('en-US').format(Math.round(multiplier * currentBxmUzs)).replace(/,/g, ' ').replace(/\./g, ',') + ' UZS';
  };

  const handleBXMConfirm = async () => {
    if (!pendingDeclarationNotif) return;
    const processId = processIdOf(pendingDeclarationNotif);
    if (processId === null) return;

    const multiplier = parseFloat(bxmMultiplier);
    const paymentAmount = multiplier * currentBxmUzs;

    if (multiplier > 1.0) {
      if (!(await confirmAction({ title: `BXM ${multiplier} barobari hisoblansinmi?`, message: `To'lov: ${formatBxmAmountInSum(multiplier)}`, confirmLabel: 'Tasdiqlash', tone: 'primary' }))) return;
    }

    try {
      await confirmProcess(processId, { 
        declarationPaymentAmount: paymentAmount,
        afterHoursDeclaration,
        bxmMultiplier: multiplier
      });
      setNotifications(prev => prev.filter(notif => notif.id !== pendingDeclarationNotif.id));
    } catch (err) {
      showError(err);
    } finally {
      setShowBXMModal(false);
      setPendingDeclarationNotif(null);
    }
  };

  const fetchAll = useCallback(async () => {
    try {
      setLoading(true);
      const params = filter === 'unread' ? '?unread=true' : '?limit=100';
      const res = await apiClient.get(`/notifications${params}`);
      setNotifications(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      console.error('Error fetching notifications:', err);
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  const markRead = async (id: number) => {
    try {
      await apiClient.patch(`/notifications/${id}/read`);
      invalidateUnreadNotifications();
      setNotifications(prev => prev.map(n => n.id === id ? { ...n, read: true } : n));
    } catch {
      toast.error("O'qilgan deb belgilab bo'lmadi");
    }
  };

  const markAllRead = async () => {
    try {
      await apiClient.patch('/notifications/read-all');
      invalidateUnreadNotifications();
      setNotifications(prev => prev.map(n => ({ ...n, read: true })));
    } catch {
      toast.error("O'qilgan deb belgilab bo'lmadi");
    }
  };

  const deleteNotif = async (id: number) => {
    try {
      await apiClient.delete(`/notifications/${id}`);
      invalidateUnreadNotifications();
      setNotifications(prev => prev.filter(n => n.id !== id));
    } catch {
      toast.error("Xabarni o'chirib bo'lmadi");
    }
  };

  const { confirmProcess, rejectProcess } = useNotifications();

  const handleProcessConfirm = async (n: AppNotification) => {
    const processId = processIdOf(n);
    const processType: unknown = n.metadata?.processType;
    if (processId === null) return;

    if (processType === 'DECLARATION') {
      try {
        const bxmResponse = await apiClient.get('/bxm/current');
        setCurrentBxmUsd(Number(bxmResponse.data.amountUsd ?? bxmResponse.data.amount ?? 34.4));
        setCurrentBxmUzs(Number(bxmResponse.data.amountUzs ?? 412000));
      } catch {
        // Fallback to default
        setCurrentBxmUsd(34.4);
        setCurrentBxmUzs(412000);
      }
      setBxmMultiplier('1.5');
      setAfterHoursDeclaration(false);
      setPendingDeclarationNotif(n);
      setShowBXMModal(true);
      return;
    }

    try {
      await confirmProcess(processId, {});
      setNotifications(prev => prev.filter(notif => notif.id !== n.id));
    } catch (err) {
      showError(err);
    }
  };

  const handleProcessReject = async (n: AppNotification) => {
    const processId = processIdOf(n);
    if (processId === null) return;
    try {
      await rejectProcess(processId);
      setNotifications(prev => prev.filter(notif => notif.id !== n.id));
    } catch (err) {
      showError(err);
    }
  };

  const open = (n: AppNotification) => {
    if (!n.read) void markRead(n.id);
    if (n.actionUrl) navigate(n.actionUrl);
  };

  const unreadCount = notifications.filter(n => !n.read).length;
  const waiting = notifications.filter(needsAnswer);
  const groups = notifications.filter(n => !needsAnswer(n)).reduce<{ label: string; items: AppNotification[] }[]>((acc, n) => {
    const label = dayLabel(n.createdAt);
    const last = acc[acc.length - 1];
    if (last?.label === label) last.items.push(n); else acc.push({ label, items: [n] });
    return acc;
  }, []);

  return (
    <div className="max-w-2xl mx-auto flex flex-col gap-5 text-[#151A22] dark:text-gray-100">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <h1 className="m-0 text-[26px] leading-8 font-bold tracking-tight">Bildirishnomalar</h1>
        {unreadCount > 0 && (
          <button type="button" onClick={() => void markAllRead()} className="h-11 text-sm font-semibold text-[#004E98] dark:text-[#A9CEF5] hover:underline">
            Hammasini o'qildi qilish
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#EDF0F4] dark:bg-gray-800">
        {([['all', 'Hammasi'], ['unread', "O'qilmagan"]] as const).map(([key, label]) => (
          <button
            key={key}
            type="button"
            aria-pressed={filter === key}
            onClick={() => setFilter(key)}
            className={`h-11 sm:h-10 rounded-[10px] text-sm font-semibold transition-colors ${filter === key ? 'bg-white dark:bg-gray-600 shadow-sm' : MUTED}`}
          >
            {label}
          </button>
        ))}
      </div>

      {loading ? (
        <div role="status" className={`text-center py-12 text-sm ${MUTED}`}>
          <Icon icon="solar:refresh-bold-duotone" className="w-7 h-7 mx-auto animate-spin mb-2" />
          Yuklanmoqda...
        </div>
      ) : notifications.length === 0 ? (
        <div className={`${CARD} text-center px-6 py-12`}>
          <Icon icon="solar:bell-off-bold-duotone" className={`w-10 h-10 mx-auto mb-3 ${MUTED}`} />
          <p className="text-base font-semibold">{filter === 'unread' ? "Hamma xabar o'qilgan" : "Bildirishnomalar yo'q"}</p>
        </div>
      ) : (
        <>
          {waiting.length > 0 && (
            <section className="flex flex-col gap-2.5">
              <div className="flex items-baseline justify-between gap-3">
                <h2 className="m-0 text-[15px] font-bold">Sizdan javob kutilmoqda</h2>
                <span className={`text-[13px] ${MUTED}`}>{waiting.length} ta</span>
              </div>
              {waiting.map(n => (
                <div key={n.id} className="rounded-2xl border border-[#9DBDDD] dark:border-[#3A6EA5] bg-white dark:bg-gray-800 p-4 flex flex-col gap-3.5">
                  <button type="button" onClick={() => { if (n.actionUrl) navigate(n.actionUrl); }} className="w-full text-left">
                    <span className="flex items-start justify-between gap-3">
                      <span className="text-[17px] leading-[22px] font-bold [overflow-wrap:anywhere]">{n.title}</span>
                      <span className={`shrink-0 text-[13px] leading-[22px] ${MUTED}`}>{timeLabel(n.createdAt)}</span>
                    </span>
                    <span className={`block mt-1 text-[15px] leading-5 [overflow-wrap:anywhere] ${MUTED}`}>{n.message}</span>
                  </button>
                  <div className="grid grid-cols-2 gap-2.5">
                    <button type="button" onClick={() => void handleProcessConfirm(n)} className="h-12 rounded-xl text-[15px] font-semibold text-[#FFFFFF] bg-[#004E98] hover:bg-[#004485] dark:bg-[#1D6DBB] dark:hover:bg-[#2A7BCB] transition-colors">
                      Ha, tayyor
                    </button>
                    <button type="button" onClick={() => void handleProcessReject(n)} className="h-12 rounded-xl text-[15px] font-semibold border border-[#C9D0DA] dark:border-gray-600 hover:bg-[#F4F6F9] dark:hover:bg-gray-700 transition-colors">
                      Hali yo'q
                    </button>
                  </div>
                </div>
              ))}
            </section>
          )}

          {groups.map(group => {
            const fresh = group.items.filter(n => !n.read).length;
            return (
              <section key={group.label} className="flex flex-col gap-2.5">
                <div className="flex items-baseline justify-between gap-3">
                  <h2 className="m-0 text-[15px] font-bold">{group.label}</h2>
                  {fresh > 0 && <span className={`text-[13px] ${MUTED}`}>{fresh} ta yangi</span>}
                </div>
                <ul className={`${CARD} divide-y divide-[#E3E6EB] dark:divide-gray-700 overflow-hidden`}>
                  {group.items.map(n => (
                    <li key={n.id} className="flex items-start">
                      <button type="button" onClick={() => open(n)} className="flex-1 min-w-0 flex gap-3 py-3 pl-3.5 text-left hover:bg-[#F8F9FB] dark:hover:bg-gray-700/50 transition-colors">
                        <span className={`w-2 h-2 mt-1.5 shrink-0 rounded-full ${n.read ? '' : 'bg-[#004E98] dark:bg-[#7DB5EC]'}`}>
                          {!n.read && <span className="sr-only">Yangi: </span>}
                        </span>
                        <span className="flex-1 min-w-0">
                          <span className={`block text-[15px] leading-5 [overflow-wrap:anywhere] ${n.read ? 'font-medium' : 'font-bold'}`}>{n.title}</span>
                          <span className={`block mt-0.5 text-sm leading-[19px] [overflow-wrap:anywhere] ${MUTED}`}>{n.message}</span>
                        </span>
                        <span className={`shrink-0 text-[13px] leading-5 ${MUTED}`}>{timeLabel(n.createdAt)}</span>
                      </button>
                      <button type="button" onClick={() => void deleteNotif(n.id)} aria-label={`O'chirish: ${n.title}`} title="O'chirish" className={`w-11 h-11 shrink-0 inline-flex items-center justify-center hover:text-[#B42318] dark:hover:text-red-400 transition-colors ${MUTED}`}>
                        <Icon icon="solar:trash-bin-trash-bold-duotone" className="w-[18px] h-[18px]" />
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </>
      )}

      <BXMModal
        show={showBXMModal}
        bxmMultiplier={bxmMultiplier}
        setBxmMultiplier={setBxmMultiplier}
        afterHoursDeclaration={afterHoursDeclaration}
        setAfterHoursDeclaration={setAfterHoursDeclaration}
        formatBxmAmountInSum={formatBxmAmountInSum}
        onConfirm={handleBXMConfirm}
        onClose={() => {
          setShowBXMModal(false);
          setPendingDeclarationNotif(null);
        }}
      />
    </div>
  );
};

export default Notifications;
