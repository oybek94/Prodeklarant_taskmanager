import React, { useState, useEffect, useCallback } from 'react';
import apiClient from '../lib/api';
import { useIsMobile } from '../utils/useIsMobile';
import { usePresence } from '../hooks/usePresence';
import { Icon } from '@iconify/react';
import CurrencyDisplay from '../components/CurrencyDisplay';
import { ROLE_META } from '../components/workers/roles';
import WorkerRow, { WORKER_GRID_COLS, type WorkerRowData } from '../components/workers/WorkerRow';
import { WorkerWindow } from '../components/workers/WorkerWindow';
import { changeWorkerActive } from '../components/workers/workerStatus';
import toast from 'react-hot-toast';
import { confirmAction } from '../lib/confirmAction';
import { apiErrorMessage } from '../utils/apiErrorMessage';

const Workers = () => {
  const [workers, setWorkers] = useState<WorkerRowData[]>([]);
  const [loading, setLoading] = useState(true);
  const { onlineUsers } = usePresence();
  const [editing, setEditing] = useState<WorkerRowData | 'new' | null>(null);
  const [roleFilter, setRoleFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const isMobile = useIsMobile();

  const loadWorkers = useCallback(async () => {
    try {
      setLoading(true);
      const response = await apiClient.get('/workers');
      if (Array.isArray(response.data)) {
        setWorkers(response.data);
      } else {
        console.error('Invalid response format:', response.data);
        setWorkers([]);
      }
    } catch (error: any) {
      console.error('Error loading workers:', error);
      setWorkers([]);
      if (error.response?.status !== 403) {
        console.warn('Failed to load workers:', error.response?.data || error.message);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void loadWorkers(); }, [loadWorkers]);

  const handleDelete = useCallback(async (workerId: number) => {
    if (!(await confirmAction({ title: "Xodim o'chirilsinmi?", message: "Uni qayta tiklab bo'lmaydi. Ishdan chiqqan xodim uchun arxivlashdan foydalaning.", confirmLabel: "O'chirish" }))) return;

    try {
      await apiClient.delete(`/users/${workerId}`);
      await loadWorkers();
    } catch (error: any) {
      console.error('Error deleting worker:', error);
      toast.error(apiErrorMessage(error, "Xodim o'chirilmadi"));
    }
  }, [loadWorkers]);

  const setWorkerActive = useCallback(async (worker: WorkerRowData, active: boolean) => {
    if (await changeWorkerActive(worker, active)) await loadWorkers();
  }, [loadWorkers]);

  const isOnline = (id: number) => onlineUsers.some((u) => u.id === id);
  const activeWorkers = workers.filter((w) => w.active !== false);
  const archivedWorkers = workers.filter((w) => w.active === false);
  const scopeWorkers = showArchived ? archivedWorkers : activeWorkers;
  const onlineCount = activeWorkers.filter((w) => isOnline(w.id)).length;
  const debtors = activeWorkers.filter((w) => (w.currentDebt ?? 0) > 0);
  const debtUzs = debtors.filter((w) => (w.salaryCurrency || 'UZS') === 'UZS').reduce((sum, w) => sum + (w.currentDebt ?? 0), 0);
  const debtUsd = debtors.filter((w) => w.salaryCurrency === 'USD').reduce((sum, w) => sum + (w.currentDebt ?? 0), 0);

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const visibleWorkers = scopeWorkers.filter(
    (w) =>
      (roleFilter === 'ALL' || w.role === roleFilter) &&
      (!normalizedQuery || `${w.name} ${w.branch?.name ?? ''}`.toLowerCase().includes(normalizedQuery))
  );

  const summaryItems: { label: string; node: React.ReactNode; tone: string }[] = [
    { label: 'Jami xodimlar', node: <>{activeWorkers.length}</>, tone: 'text-gray-900 dark:text-gray-100' },
    {
      label: 'Hozir onlayn',
      node: (
        <span className="flex items-center gap-2.5">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-600" />
          {onlineCount}
        </span>
      ),
      tone: 'text-emerald-800 dark:text-emerald-300',
    },
    { label: 'Qarzi borlar', node: <>{debtors.length}</>, tone: 'text-orange-800 dark:text-orange-300' },
    {
      label: 'Jami qarz',
      node: (
        <>
          <CurrencyDisplay amount={debtUzs} originalCurrency="UZS" />
          {debtUsd > 0 && (
            <div className="text-base font-bold mt-0.5">
              <CurrencyDisplay amount={debtUsd} originalCurrency="USD" />
            </div>
          )}
        </>
      ),
      tone: 'text-orange-800 dark:text-orange-300',
    },
  ];

  const roleTabs = [
    { id: 'ALL', label: 'Hammasi', count: scopeWorkers.length },
    ...Object.entries(ROLE_META).map(([id, meta]) => ({
      id,
      label: meta.label,
      count: scopeWorkers.filter((w) => w.role === id).length,
    })),
  ];

  return (
    <div className={`max-w-7xl mx-auto space-y-6 ${isMobile ? 'pb-32 px-4' : ''}`}>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-[13px] font-semibold text-gray-500 dark:text-gray-400">Jamoa</div>
          <h1 className="text-3xl font-extrabold tracking-tight text-gray-900 dark:text-gray-100">Xodimlar</h1>
        </div>
        <button
          onClick={() => setEditing('new')}
          className="h-11 px-5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold flex items-center gap-2"
        >
          <Icon icon="solar:add-circle-bold-duotone" className="w-5 h-5" />
          Yangi xodim
        </button>
      </div>

      {!loading && (
        <div className="flex flex-wrap bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-2xl overflow-hidden">
          {summaryItems.map((item) => (
            <div
              key={item.label}
              className="flex-1 basis-[220px] min-w-0 px-6 py-5 border-r border-b sm:border-b-0 border-gray-100 dark:border-slate-700/60 last:border-r-0"
            >
              <div className="text-[13px] font-semibold text-gray-500 dark:text-gray-400 mb-1.5">{item.label}</div>
              <div className={`text-[26px] font-extrabold tracking-tight tabular-nums leading-tight ${item.tone}`}>{item.node}</div>
            </div>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <label className="flex-1 min-w-[260px] max-w-sm h-11 px-3.5 flex items-center gap-2.5 bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl">
          <Icon icon="solar:magnifer-bold-duotone" className="w-[18px] h-[18px] text-gray-400 shrink-0" />
          <input
            type="text"
            aria-label="Qidiruv"
            placeholder="Ism yoki filial..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="flex-1 min-w-0 bg-transparent border-0 outline-none text-sm text-gray-900 dark:text-gray-200"
          />
        </label>
        <div className="flex gap-1 p-1 rounded-xl bg-gray-200/70 dark:bg-slate-800" role="group" aria-label="Holat">
          {([
            { archived: false, label: 'Faol', count: activeWorkers.length },
            { archived: true, label: 'Arxiv', count: archivedWorkers.length },
          ] as const).map((tab) => (
            <button
              key={tab.label}
              onClick={() => { setShowArchived(tab.archived); setRoleFilter('ALL'); }}
              className={`h-9 px-4 rounded-[9px] text-[13px] font-bold transition-colors ${showArchived === tab.archived
                ? 'bg-white dark:bg-slate-600 text-gray-900 dark:text-gray-100 shadow-sm'
                : 'text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200'}`}
            >
              {tab.label} <span className="font-semibold opacity-70">{tab.count}</span>
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-1 p-1 rounded-xl bg-gray-200/70 dark:bg-slate-800">
          {roleTabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setRoleFilter(tab.id)}
              className={`h-9 px-4 rounded-[9px] text-[13px] font-bold transition-colors ${roleFilter === tab.id
                ? 'bg-white dark:bg-slate-600 text-gray-900 dark:text-gray-100 shadow-sm'
                : 'text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200'}`}
            >
              {tab.label} <span className="font-semibold opacity-70">{tab.count}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <div className="min-w-[900px]">
            <div className={`grid ${WORKER_GRID_COLS} gap-4 px-6 py-3.5 bg-gray-50 dark:bg-slate-900/50 border-b border-gray-200 dark:border-slate-700 text-xs font-bold tracking-wide text-gray-500 dark:text-gray-400`}>
              <div>Xodim</div>
              <div>Lavozim</div>
              <div>Filial</div>
              <div>Tajriba</div>
              <div className="text-right">Joriy qarz</div>
              <div />
            </div>

            {loading ? (
              [1, 2, 3, 4, 5, 6].map((i) => (
                <div key={i} className="animate-pulse h-[73px] border-b border-gray-100 dark:border-slate-700/60 bg-gray-50/60 dark:bg-slate-800/60" />
              ))
            ) : visibleWorkers.length === 0 ? (
              <div className="py-16 flex flex-col items-center justify-center text-gray-500 dark:text-gray-400">
                <Icon icon="solar:users-group-rounded-bold-duotone" className="w-16 h-16 mb-4 opacity-30" />
                <p className="text-lg font-medium">{showArchived ? "Arxivda xodim yo'q" : "Xodim topilmadi"}</p>
              </div>
            ) : (
              visibleWorkers.map((worker) => (
                <WorkerRow
                  key={worker.id}
                  worker={worker}
                  isOnline={isOnline(worker.id)}
                  handleEdit={setEditing}
                  handleDelete={handleDelete}
                  handleArchive={(w) => setWorkerActive(w, false)}
                  handleRestore={(w) => setWorkerActive(w, true)}
                />
              ))
            )}
          </div>
        </div>
        {!loading && scopeWorkers.length > 0 && (
          <div className="px-6 py-3.5 text-[13px] text-gray-500 dark:text-gray-400">
            {visibleWorkers.length} / {scopeWorkers.length} xodim ko'rsatilmoqda
          </div>
        )}
      </div>

      {editing && (
        <WorkerWindow
          worker={editing === 'new' ? undefined : editing}
          onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); void loadWorkers(); }}
        />
      )}
    </div>
  );
};

export default Workers;
