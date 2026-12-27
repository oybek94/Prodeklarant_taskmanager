import { useCallback, useEffect, useState } from 'react';
import { Icon } from '@iconify/react';
import apiClient from '../../lib/api';
import { formatDateTime } from '../../utils/dateFormatting';
import { actionLabel, detailLines, deviceName, ENTITY_LABELS, entityLabel, isAlertRow, type AuditRow } from './auditFormat';

type View = 'logins' | 'sessions' | 'actions';
interface ActiveSession { user: { id: number; name: string }; openedAt: string; lastSeenAt: string; ip: string | null; userAgent: string | null }

const VIEWS: { id: View; label: string }[] = [
  { id: 'logins', label: 'Kirishlar' },
  { id: 'sessions', label: 'Ochiq qurilmalar' },
  { id: 'actions', label: 'Amallar' },
];
const LOAD_ERROR = "Jurnalni yuklab bo'lmadi. Qayta urinib ko'ring.";
const cell = 'px-4 py-3 align-top';
const selectClass = 'px-3 py-2 text-sm rounded-xl border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-900 dark:text-white';

const Details = ({ row }: { row: AuditRow }) => {
  const [open, setOpen] = useState(false);
  const lines = detailLines(row);
  const visible = open ? lines : lines.slice(0, 3);
  return (
    <div className="space-y-0.5 break-words max-w-xl">
      {visible.map((line, index) => <div key={index}>{line}</div>)}
      {lines.length > 3 && (
        <button type="button" onClick={() => setOpen(!open)} className="text-blue-600 dark:text-blue-400 text-xs font-medium">
          {open ? 'Yopish' : `Yana ${lines.length - 3} ta`}
        </button>
      )}
    </div>
  );
};

/** Kirishlar va xodimlar amallari jurnali — faqat ADMIN (server ham tekshiradi) */
export const AuditTab = () => {
  const [view, setView] = useState<View>('logins');
  const [rows, setRows] = useState<AuditRow[]>([]);
  const [sessions, setSessions] = useState<ActiveSession[]>([]);
  const [nextBefore, setNextBefore] = useState<number | null>(null);
  const [users, setUsers] = useState<{ id: number; name: string }[]>([]);
  const [userId, setUserId] = useState('');
  const [entity, setEntity] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    apiClient.get<{ id: number; name: string }[]>('/users?selectList=true').then((res) => setUsers(res.data)).catch(() => setUsers([]));
  }, []);

  const fetchRows = useCallback(
    (before?: number) =>
      apiClient.get<{ rows: AuditRow[]; nextBefore: number | null }>('/audit', {
        params: { type: view, userId: userId || undefined, entity: (view === 'actions' && entity) || undefined, before },
      }),
    [view, userId, entity],
  );

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    const request =
      view === 'sessions'
        ? apiClient.get<ActiveSession[]>('/audit/sessions').then((res) => { if (!cancelled) setSessions(res.data); })
        : fetchRows().then((res) => { if (!cancelled) { setRows(res.data.rows); setNextBefore(res.data.nextBefore); } });
    request.catch(() => { if (!cancelled) setError(LOAD_ERROR); }).finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [view, fetchRows]);

  const loadMore = async () => {
    if (!nextBefore) return;
    setLoading(true);
    try {
      const { data } = await fetchRows(nextBefore);
      setRows((prev) => [...prev, ...data.rows]);
      setNextBefore(data.nextBefore);
    } catch {
      setError(LOAD_ERROR);
    } finally {
      setLoading(false);
    }
  };

  const shownSessions = userId ? sessions.filter((s) => s.user.id === Number(userId)) : sessions;
  const count = view === 'sessions' ? shownSessions.length : rows.length;
  const headers = view === 'logins' ? ['Vaqt', 'Xodim', 'Hodisa', 'IP', 'Qurilma'] : view === 'sessions' ? ['Xodim', 'Kirgan vaqti', 'Oxirgi faollik', 'IP', 'Qurilma'] : ['Vaqt', 'Xodim', 'Amal', 'Tafsilot', 'IP'];

  return (
    <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-gray-100 dark:border-slate-700 p-4 sm:p-6">
      <div className="flex flex-wrap items-center gap-2 mb-4">
        {VIEWS.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            aria-pressed={view === id}
            onClick={() => { setView(id); setRows([]); setNextBefore(null); }}
            className={`px-4 py-2 rounded-xl text-sm font-medium ${view === id ? 'bg-indigo-600 text-white' : 'bg-gray-100 dark:bg-slate-700 text-gray-700 dark:text-slate-200'}`}
          >
            {label}
          </button>
        ))}
        <select aria-label="Xodim" value={userId} onChange={(e) => setUserId(e.target.value)} className={`${selectClass} sm:ml-auto`}>
          <option value="">Barcha xodimlar</option>
          {users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
        </select>
        {view === 'actions' && (
          <select aria-label="Bo'lim" value={entity} onChange={(e) => setEntity(e.target.value)} className={selectClass}>
            <option value="">Barcha bo'limlar</option>
            {Object.entries(ENTITY_LABELS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
        )}
      </div>

      {error && <div role="alert" className="mb-4 p-3 rounded-xl bg-red-50 dark:bg-red-500/10 text-sm text-red-600 dark:text-red-400">{error}</div>}

      <div className="overflow-x-auto">
        <table className="w-full text-sm text-left text-gray-700 dark:text-slate-200">
          <thead className="text-xs text-gray-500 dark:text-slate-400 border-b border-gray-100 dark:border-slate-700">
            <tr>{headers.map((header) => <th key={header} className="px-4 py-2 font-medium whitespace-nowrap">{header}</th>)}</tr>
          </thead>
          <tbody className="divide-y divide-gray-100 dark:divide-slate-700">
            {view === 'sessions'
              ? shownSessions.map((s, index) => (
                  <tr key={index}>
                    <td className={`${cell} font-medium`}>{s.user.name}</td>
                    <td className={`${cell} whitespace-nowrap`}>{formatDateTime(s.openedAt)}</td>
                    <td className={`${cell} whitespace-nowrap`}>{formatDateTime(s.lastSeenAt)}</td>
                    <td className={cell}>{s.ip ?? '—'}</td>
                    <td className={cell} title={s.userAgent ?? ''}>{deviceName(s.userAgent)}</td>
                  </tr>
                ))
              : rows.map((row) => {
                  const payload = row.payload ?? {};
                  const who = row.user?.name ?? (typeof payload.googleEmail === 'string' ? payload.googleEmail : "Noma'lum");
                  const action = <span className={isAlertRow(row) ? 'font-medium text-red-600 dark:text-red-400' : ''}>{actionLabel(row)}</span>;
                  const ip = String(payload.ip ?? payload.sessionIp ?? '—');
                  return (
                    <tr key={row.id}>
                      <td className={`${cell} whitespace-nowrap`}>{formatDateTime(row.createdAt)}</td>
                      <td className={`${cell} font-medium`}>{who}</td>
                      {view === 'logins' ? (
                        <>
                          <td className={cell}>{action}</td>
                          <td className={cell}>{ip}</td>
                          <td className={cell}>{deviceName(payload.userAgent ?? payload.sessionUserAgent)}</td>
                        </>
                      ) : (
                        <>
                          <td className={cell}>{action}<div className="text-xs text-gray-500 dark:text-slate-400">{entityLabel(row.entity)}{row.entityId ? ` #${row.entityId}` : ''}</div></td>
                          <td className={cell}><Details row={row} /></td>
                          <td className={cell}>{ip}</td>
                        </>
                      )}
                    </tr>
                  );
                })}
          </tbody>
        </table>
      </div>

      {loading && <div className="py-6 flex justify-center"><Icon icon="solar:refresh-bold-duotone" className="w-5 h-5 animate-spin text-gray-400" /></div>}
      {!loading && !error && count === 0 && <p className="py-8 text-center text-sm text-gray-500 dark:text-slate-400">Hozircha yozuv yo'q</p>}
      {!loading && view !== 'sessions' && nextBefore && (
        <button type="button" onClick={() => void loadMore()} className="mt-4 w-full py-2.5 rounded-xl bg-gray-100 dark:bg-slate-700 text-sm font-medium text-gray-700 dark:text-slate-200">
          Yana ko'rsatish
        </button>
      )}
      <p className="mt-4 text-xs text-gray-500 dark:text-slate-400">Yozuvlar 90 kun saqlanadi. Ularni saytdan o'zgartirib yoki o'chirib bo'lmaydi.</p>
    </div>
  );
};
