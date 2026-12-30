import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Icon } from '@iconify/react';
import { Link } from 'react-router-dom';
import { ResourceBody } from '../components/common/ResourceCard';
import { CARD, choice, DANGER, FIELD, MUTED, PRIMARY, SECONDARY } from '../components/common/ui';
import { useResource } from '../components/common/useResource';
import { ROLE_META, roleLabel } from '../components/workers/roles';
import { findWorkers, loadView, payables, saveView, SORTS, sortWorkers, type WorkerRow, type WorkerSort, type WorkerView } from '../components/workers/workerList';
import { changeWorkerActive, deleteWorker } from '../components/workers/workerStatus';
import { WorkerTable } from '../components/workers/WorkerTable';
import { WorkerWindow } from '../components/workers/WorkerWindow';
import { useAuth } from '../contexts/AuthContext';
import { usePresence } from '../hooks/usePresence';

/** Sahifaning asosiy javobi: jami qancha to'lash kerak va kimga */
function Summary({ workers, online }: { workers: WorkerRow[]; online: number | null }) {
  const { total, count, archived, overpaid, unknown } = payables(workers);
  return (
    <section aria-label="Umumiy" className={`${CARD} flex flex-wrap justify-between gap-x-12 gap-y-4`}>
      <div className="min-w-0 text-sm tabular-nums">
        <h2 className={`m-0 text-[13px] font-normal ${MUTED}`}>To'lanishi kerak, mavsum boshidan</h2>
        <p className="m-0 mt-0.5 flex flex-wrap items-baseline gap-x-2">
          <span className="text-[28px] leading-9 font-bold tracking-tight">{total}</span>
          {count > 0 && <span className={MUTED}>{count} kishiga</span>}
        </p>
        {archived && <p className="m-0 mt-1">Shundan {archived.total} arxivdagi {archived.count} kishiga</p>}
        {overpaid && <p className={`m-0 mt-1 ${MUTED}`}>Ortiqcha to'langan: {overpaid.total}, {overpaid.count} kishi. Jamidan ayrilmagan</p>}
        {unknown > 0 && <p className={`m-0 mt-1 font-medium ${DANGER}`}>{unknown} kishining haqi hisoblanmadi, jamiga kirmagan</p>}
      </div>
      {online !== null && (
        <div className="text-sm">
          <h2 className={`m-0 text-[13px] font-normal ${MUTED}`}>Hozir onlayn</h2>
          <p className="m-0 mt-0.5 text-lg leading-9 font-bold tabular-nums">{online} kishi</p>
        </div>
      )}
    </section>
  );
}

export default function Workers() {
  const { user } = useAuth();
  const { onlineUsers } = usePresence();
  // Sahifani ochgan odamning o'zi ham ro'yxatda bo'ladi: bo'sh bo'lsa, ulanish hali kelmagan
  const onlineIds = useMemo(() => (onlineUsers.length > 0 ? new Set(onlineUsers.map(({ id }) => id)) : null), [onlineUsers]);
  const resource = useResource<WorkerRow[]>('/workers');
  const [view, setView] = useState<WorkerView>(loadView);
  const [editing, setEditing] = useState<WorkerRow | 'new' | null>(null);
  const update = (patch: Partial<WorkerView>) => setView((prev) => ({ ...prev, ...patch }));
  useEffect(() => saveView(view), [view]);

  const archive = async (worker: WorkerRow, active: boolean) => { if (await changeWorkerActive(worker, active)) resource.reload(); };
  const remove = async (worker: WorkerRow) => { if (await deleteWorker(worker)) resource.reload(); };

  const empty = (workers: WorkerRow[]): ReactNode => {
    const filtered = Boolean(view.search.trim() || view.role);
    const elsewhere = filtered ? findWorkers(workers, { ...view, archived: !view.archived }).length : 0;
    return (
      <div className="flex flex-col items-center gap-1.5 px-4 py-14 text-center">
        <Icon icon={filtered ? 'solar:magnifer-bold-duotone' : 'solar:users-group-rounded-bold-duotone'} className={`h-10 w-10 ${MUTED}`} aria-hidden="true" />
        <p className="m-0 text-[15px] font-semibold">{filtered ? 'Mos xodim topilmadi' : view.archived ? "Arxivda xodim yo'q" : "Faol xodim yo'q"}</p>
        <div className="mt-3 flex flex-wrap justify-center gap-2">
          {elsewhere > 0 && <button type="button" onClick={() => update({ archived: !view.archived })} className={SECONDARY}>{view.archived ? 'Faol xodimlarda' : 'Arxivda'} {elsewhere} ta bor, ko'rsatish</button>}
          {filtered && <button type="button" onClick={() => update({ search: '', role: '' })} className={SECONDARY}>Filtrni tozalash</button>}
        </div>
      </div>
    );
  };

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-4 text-[#151A22] dark:text-gray-100">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="m-0 text-[26px] leading-8 font-bold tracking-tight">Xodimlar</h1>
        <div className="flex flex-wrap gap-2.5">
          <Link to="/yil-yakuni" className={`${SECONDARY} no-underline`}><Icon icon="solar:play-circle-bold-duotone" className="h-5 w-5" aria-hidden="true" />Yil yakuni</Link>
          <button type="button" onClick={() => setEditing('new')} className={PRIMARY}>
            <Icon icon="solar:add-circle-bold-duotone" className="h-5 w-5" aria-hidden="true" />
            Xodim qo'shish
          </button>
        </div>
      </div>

      <ResourceBody title="Xodimlar" resource={resource}>
        {(workers) => {
          const found = sortWorkers(findWorkers(workers, view), view.sort);
          const roles = Object.keys(ROLE_META).filter((role) => role === view.role || workers.some((w) => w.role === role));
          return (
            <div className="flex flex-col gap-4">
              <Summary workers={workers} online={onlineIds && workers.filter(({ id, active }) => active && onlineIds.has(id)).length} />

              <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap">
                <div className="relative min-w-0 sm:min-w-60 sm:flex-1">
                  <Icon icon="solar:magnifer-bold-duotone" className={`absolute top-1/2 left-3 h-5 w-5 -translate-y-1/2 ${MUTED}`} aria-hidden="true" />
                  <input type="search" aria-label="Xodim qidirish" placeholder="Ism, telefon yoki filial" value={view.search} onChange={(e) => update({ search: e.target.value })} className={`${FIELD} pl-10`} />
                </div>
                <div role="group" aria-label="Holati" className="flex gap-2">
                  {[false, true].map((archived) => (
                    <button key={String(archived)} type="button" aria-pressed={view.archived === archived} onClick={() => update({ archived })} className={`${choice(view.archived === archived)} max-sm:flex-1`}>
                      {archived ? 'Arxiv' : 'Faol'} <span className="font-normal tabular-nums">{workers.filter(({ active }) => active !== archived).length}</span>
                    </button>
                  ))}
                </div>
                <div className="flex gap-2.5">
                  <select aria-label="Rol" value={view.role} onChange={(e) => update({ role: e.target.value })} className={`${FIELD} min-w-0 sm:w-48`}>
                    <option value="">Barcha rollar</option>
                    {roles.map((role) => <option key={role} value={role}>{roleLabel(role)}</option>)}
                  </select>
                  <select aria-label="Tartib" value={view.sort} onChange={(e) => update({ sort: e.target.value as WorkerSort })} className={`${FIELD} min-w-0 sm:hidden`}>
                    {SORTS.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
                  </select>
                </div>
              </div>

              <div className="overflow-hidden rounded-2xl border border-[#E3E6EB] bg-white dark:border-gray-700 dark:bg-gray-800">
                {found.length === 0 ? empty(workers) : (
                  <WorkerTable workers={found} sort={view.sort} onSort={(sort) => update({ sort })} onlineIds={onlineIds} ownId={user?.id} onEdit={setEditing} onArchive={(w, active) => void archive(w, active)} onDelete={(w) => void remove(w)} />
                )}
              </div>
            </div>
          );
        }}
      </ResourceBody>

      {editing && (
        <WorkerWindow
          worker={editing === 'new' ? undefined : editing}
          onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); resource.reload(); }}
        />
      )}
    </div>
  );
}
