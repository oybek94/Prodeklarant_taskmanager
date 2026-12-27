import React, { Suspense, lazy, useCallback, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from '@iconify/react';
import { CardEmpty, CardError, DashboardCard } from './DashboardCard';
import type { UnfinishedStage, UnfinishedTask, useUnfinishedTasks } from '../../hooks/useUnfinishedTasks';

const TaskProcessModal = lazy(() => import('../tasks/TaskProcessModal'));

/** Shuncha kundan ko'p ochiq turgan ish kechikkan (server UNFINISHED_OVERDUE_DAYS bilan bir xil) */
const OVERDUE_DAYS = 3;
const DAY_MS = 24 * 60 * 60 * 1000;

const countDone = (task: UnfinishedTask) => task.stages.filter((s) => s.status === 'TAYYOR').length;

const ageDays = (createdAt: string, now: number) => Math.floor((now - new Date(createdAt).getTime()) / DAY_MS);

const formatAge = (createdAt: string, now: number) => {
  const diffMs = now - new Date(createdAt).getTime();
  const hours = Math.floor(diffMs / (60 * 60 * 1000));
  if (hours < 1) return 'hozirgina';
  if (hours < 24) return `${hours} soat`;
  return `${Math.floor(diffMs / DAY_MS)} kun`;
};

const ageTone = (days: number) => {
  if (days >= OVERDUE_DAYS) return 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/10 dark:text-rose-300 dark:border-rose-500/30';
  if (days >= 1) return 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/10 dark:text-amber-300 dark:border-amber-500/30';
  return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-300 dark:border-emerald-500/30';
};

const StageProgress: React.FC<{ stages: UnfinishedStage[] }> = ({ stages }) => {
  const nextIndex = stages.findIndex((s) => s.status !== 'TAYYOR');
  return (
    <div className="flex gap-1 w-full">
      {stages.map((stage, idx) => {
        const done = stage.status === 'TAYYOR';
        const isNext = idx === nextIndex;
        return (
          <div
            key={stage.id}
            title={`${stage.name} — ${done ? 'tayyor' : 'kutilmoqda'}`}
            className={`h-1.5 flex-1 rounded-full transition-colors ${
              done
                ? 'bg-emerald-400'
                : isNext
                  ? 'bg-amber-400'
                  : 'bg-gray-200 dark:bg-gray-700'
            }`}
          />
        );
      })}
    </div>
  );
};

const TaskRow: React.FC<{ task: UnfinishedTask; now: number; onOpen: (id: number) => void }> = ({ task, now, onOpen }) => {
  const done = countDone(task);
  const totalStages = task.stages.length;
  const nextStage = task.stages.find((s) => s.status !== 'TAYYOR');
  const days = ageDays(task.createdAt, now);
  const percent = totalStages ? Math.round((done / totalStages) * 100) : 0;

  return (
    <button
      type="button"
      onClick={() => onOpen(task.id)}
      className="group/row w-full text-left rounded-xl border border-gray-200 dark:border-white/10 hover:border-indigo-300 hover:bg-gray-50 dark:hover:border-indigo-500/40 dark:hover:bg-gray-700 transition-colors p-3.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
    >
      <div className="flex items-start gap-3">
        {/* Progress halqasi */}
        <div className="relative w-11 h-11 shrink-0">
          <svg viewBox="0 0 36 36" className="w-11 h-11 -rotate-90">
            <circle cx="18" cy="18" r="15.5" fill="none" strokeWidth="3.5" className="stroke-gray-100 dark:stroke-gray-700" />
            <circle
              cx="18" cy="18" r="15.5" fill="none" strokeWidth="3.5" strokeLinecap="round"
              className="stroke-emerald-500 transition-[stroke-dasharray] duration-500"
              strokeDasharray={`${(percent / 100) * 97.4} 97.4`}
            />
          </svg>
          <span className="absolute inset-0 flex items-center justify-center text-[11px] font-bold text-gray-700 dark:text-gray-200">
            {done}/{totalStages}
          </span>
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <p className="font-bold text-sm text-gray-900 dark:text-white truncate group-hover/row:text-indigo-600 dark:group-hover/row:text-indigo-300 transition-colors">
              {task.title}
            </p>
            <span className={`shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-bold ${ageTone(days)}`}>
              <Icon icon="solar:clock-circle-bold-duotone" className="w-3 h-3" />
              {formatAge(task.createdAt, now)}
            </span>
          </div>
          <p className="text-xs text-gray-500 dark:text-gray-400 truncate mt-0.5">
            {task.client?.name ?? 'Mijoz yo\'q'}
            {task.branch?.name && <span> · </span>}
            {task.branch?.name}
          </p>

          <div className="mt-2.5">
            <StageProgress stages={task.stages} />
          </div>

          <div className="mt-2 flex items-center justify-between gap-2">
            {nextStage ? (
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 dark:text-amber-300 truncate">
                <Icon icon="solar:arrow-right-bold-duotone" className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Keyingi: {nextStage.name}</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                <Icon icon="solar:check-circle-bold-duotone" className="w-3.5 h-3.5" />
                {totalStages ? 'Barcha bosqichlar tayyor' : 'Bosqichlar yo\'q'}
              </span>
            )}
            <span className="shrink-0 inline-flex items-center gap-0.5 text-[11px] font-bold text-indigo-600 dark:text-indigo-300 can-hover:opacity-0 group-hover/row:opacity-100 group-focus-visible/row:opacity-100 transition-opacity">
              Jarayonlar
              <Icon icon="solar:alt-arrow-right-bold-duotone" className="w-3.5 h-3.5" />
            </span>
          </div>
        </div>
      </div>
    </button>
  );
};

export type UnfinishedFilter = 'all' | 'overdue' | 'fresh';

interface DashboardUnfinishedTasksProps {
  unfinished: ReturnType<typeof useUnfinishedTasks>;
  filter: UnfinishedFilter;
  onFilterChange: (filter: UnfinishedFilter) => void;
  /** Boshida nechta karta (telefonda kamroq); qolgani "Yana ko'rsatish" bilan */
  pageSize: number;
}

/**
 * Tugallanmagan ishlar: kechikkanlari birinchi. Ish ustiga bosilsa Jarayonlar oynasi ochiladi
 * va bosqichlarni o'sha yerda tayyor deb belgilash mumkin.
 */
export const DashboardUnfinishedTasks: React.FC<DashboardUnfinishedTasksProps> = ({ unfinished, filter, onFilterChange, pageSize }) => {
  const { data, error, now, reload: load } = unfinished;
  const [openTaskId, setOpenTaskId] = useState<number | null>(null);
  const [pages, setPages] = useState(1);

  const handleCloseModal = useCallback(() => {
    setOpenTaskId(null);
    load(); // O'zimiz belgilagan bosqichlar socket orqali bizga kelmaydi
  }, [load]);

  const isOverdue = (task: UnfinishedTask) => ageDays(task.createdAt, now) >= OVERDUE_DAYS;
  const tasks = (data?.tasks ?? []).filter((task) => filter === 'all' || isOverdue(task) === (filter === 'overdue'));
  const visible = tasks.slice(0, pageSize * pages);
  const filters: { key: UnfinishedFilter; label: string; count: number }[] = data ? [
    { key: 'all', label: 'Barchasi', count: data.total },
    { key: 'overdue', label: 'Kechikkan', count: data.overdue },
    { key: 'fresh', label: 'Yangi', count: data.total - data.overdue },
  ] : [];
  const hiddenOnServer = (filters.find((f) => f.key === filter)?.count ?? 0) - tasks.length;

  return (
    <DashboardCard
      title="Tugallanmagan ishlar"
      subtitle={`${OVERDUE_DAYS} kundan oshganlari kechikkan · bosqichni belgilash uchun ish ustiga bosing`}
      icon="solar:checklist-minimalistic-bold-duotone"
      action={filters.length > 0 && (
        <div role="group" aria-label="Qaysi ishlar" className="flex w-full gap-1 rounded-xl bg-gray-100 p-1 dark:bg-gray-700 sm:w-auto">
          {filters.map(({ key, label, count }) => (
            <button
              key={key}
              type="button"
              aria-pressed={filter === key}
              onClick={() => { onFilterChange(key); setPages(1); }}
              className={`min-h-8 flex-1 whitespace-nowrap rounded-lg px-2.5 text-sm font-semibold transition-colors ${filter === key
                ? 'bg-white text-indigo-600 shadow-sm dark:bg-gray-600 dark:text-white'
                : 'text-gray-600 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white'}`}
            >
              {label} <span className={key === 'overdue' && count > 0 ? 'text-rose-700 dark:text-rose-300' : ''}>{count}</span>
            </button>
          ))}
        </div>
      )}
    >
      {error && !data ? (
        <CardError onRetry={load} />
      ) : !data ? (
        <div role="status" aria-label="Yuklanmoqda" className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,300px),1fr))] gap-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-[112px] animate-pulse rounded-xl bg-gray-100 dark:bg-gray-700" />
          ))}
        </div>
      ) : tasks.length === 0 ? (
        <CardEmpty icon="solar:check-circle-bold-duotone">
          {filter === 'overdue' ? 'Kechikkan ish yo\'q' : filter === 'fresh' ? `So'nggi ${OVERDUE_DAYS} kunda ochilgan ish yo'q` : 'Barcha ishlar yakunlangan'}
        </CardEmpty>
      ) : (
        <>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,300px),1fr))] gap-3">
            {visible.map((task) => (
              <TaskRow key={task.id} task={task} now={now} onOpen={setOpenTaskId} />
            ))}
          </div>
          {visible.length < tasks.length ? (
            <button
              type="button"
              onClick={() => setPages(pages + 1)}
              className="min-h-9 self-center rounded-lg px-3 text-sm font-semibold text-indigo-600 transition-colors hover:bg-indigo-50 dark:text-indigo-300 dark:hover:bg-indigo-500/15"
            >
              Yana ko'rsatish ({visible.length} / {tasks.length})
            </button>
          ) : hiddenOnServer > 0 && (
            <p className="m-0 text-center text-xs text-gray-500 dark:text-gray-400">Yana {hiddenOnServer} tasi Invoyslar sahifasida</p>
          )}
        </>
      )}

      {openTaskId !== null && createPortal(
        <Suspense fallback={null}>
          <TaskProcessModal taskId={openTaskId} onClose={handleCloseModal} />
        </Suspense>,
        document.body,
      )}
    </DashboardCard>
  );
};
