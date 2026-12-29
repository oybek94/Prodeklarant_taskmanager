import { useCallback, useEffect, useState } from 'react';
import { Icon } from '@iconify/react';
import apiClient from '../../lib/api';
import { formatDateTime } from '../../utils/dateFormatting';
import { CARD, DANGER, FIELD, LINK, MUTED, SECONDARY, choice } from '../common/ui';
import { actionLabel, detailLines, deviceName, ENTITY_OPTIONS, entityLabel, isAlertRow, type AuditRow } from './auditFormat';

type View = 'logins' | 'sessions' | 'actions';
interface ActiveSession { user: { id: number; name: string }; openedAt: string; lastSeenAt: string; ip: string | null; userAgent: string | null }

const VIEWS: { id: View; label: string }[] = [
  { id: 'logins', label: 'Kirishlar' },
  { id: 'sessions', label: 'Ochiq qurilmalar' },
  { id: 'actions', label: 'Amallar' },
];
const cell = 'py-3 pr-4 align-top';
const SELECT = `${FIELD} w-auto! min-w-0 max-w-full max-sm:flex-1`;

const Details = ({ row }: { row: AuditRow }) => {
  const [open, setOpen] = useState(false);
  const lines = detailLines(row);
  const visible = open ? lines : lines.slice(0, 3);
  return (
    <div className="space-y-0.5 break-words max-w-xl">
      {visible.map((line, index) => <div key={index}>{line}</div>)}
      {lines.length > 3 && (
        <button type="button" onClick={() => setOpen(!open)} className={`h-8 text-[13px] font-semibold ${LINK}`}>
          {open ? 'Kamroq' : `Yana ${lines.length - 3} ta`}
        </button>
      )}
    </div>
  );
};

/** Kirishlar va xodimlar amallari jurnali — faqat ADMIN (server ham tekshiradi) */
export default function AuditSection() {
  const [view, setView] = useState<View>('logins');
  const [rows, setRows] = useState<AuditRow[]>([]);
  const [sessions, setSessions] = useState<ActiveSession[]>([]);
  const [nextBefore, setNextBefore] = useState<number | null>(null);
  const [users, setUsers] = useState<{ id: number; name: string }[]>([]);
  const [userId, setUserId] = useState('');
  const [entity, setEntity] = useState('');
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [version, setVersion] = useState(0);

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
    setFailed(false);
    const request =
      view === 'sessions'
        ? apiClient.get<ActiveSession[]>('/audit/sessions').then((res) => { if (!cancelled) setSessions(res.data); })
        : fetchRows().then((res) => { if (!cancelled) { setRows(res.data.rows); setNextBefore(res.data.nextBefore); } });
    request.catch(() => {
      if (cancelled) return;
      // Oldingi filtrning qatorlari xato ostida qolib, yangisiniki bo'lib ko'rinmasin
      setRows([]);
      setSessions([]);
      setNextBefore(null);
      setFailed(true);
    }).finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [view, fetchRows, version]);

  const loadMore = async () => {
    if (!nextBefore) return;
    setFailed(false);
    setLoading(true);
    try {
      const { data } = await fetchRows(nextBefore);
      setRows((prev) => [...prev, ...data.rows]);
      setNextBefore(data.nextBefore);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  };

  const shownSessions = userId ? sessions.filter((s) => s.user.id === Number(userId)) : sessions;
  const count = view === 'sessions' ? shownSessions.length : rows.length;
  const headers = view === 'logins' ? ['Vaqt', 'Xodim', 'Hodisa', 'IP', 'Qurilma'] : view === 'sessions' ? ['Xodim', 'Kirgan vaqti', 'Oxirgi faollik', 'IP', 'Qurilma'] : ['Vaqt', 'Xodim', 'Amal', 'Tafsilot', 'IP'];

  return (
    <section aria-labelledby="audit-title" className={CARD}>
      <h2 id="audit-title" className="m-0 text-base font-bold">Kirish va amallar jurnali</h2>
      <p className={`mb-4 mt-0.5 text-sm ${MUTED}`}>Yozuvlar 90 kun saqlanadi. Ularni saytdan o'zgartirib yoki o'chirib bo'lmaydi.</p>
      <div className="mb-3 flex flex-wrap gap-2">
        <div role="group" aria-label="Jurnal turi" className="flex flex-wrap gap-2">
          {VIEWS.map(({ id, label }) => (
            <button key={id} type="button" aria-pressed={view === id} onClick={() => { setView(id); setRows([]); setNextBefore(null); }} className={choice(view === id)}>{label}</button>
          ))}
        </div>
        <select aria-label="Xodim" value={userId} onChange={(e) => setUserId(e.target.value)} className={SELECT}>
          <option value="">Barcha xodimlar</option>
          {users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
        </select>
        {view === 'actions' && (
          <select aria-label="Bo'lim" value={entity} onChange={(e) => setEntity(e.target.value)} className={SELECT}>
            <option value="">Barcha bo'limlar</option>
            {ENTITY_OPTIONS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
        )}
      </div>

      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-sm">
          <thead className={`border-b border-[#E3E6EB] text-xs dark:border-gray-700 ${MUTED}`}>
            <tr>{headers.map((header) => <th key={header} scope="col" className="whitespace-nowrap py-2 pr-4 font-semibold">{header}</th>)}</tr>
          </thead>
          <tbody className="divide-y divide-[#E3E6EB] dark:divide-gray-700">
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
                  const action = <span className={isAlertRow(row) ? `font-medium ${DANGER}` : ''}>{actionLabel(row)}</span>;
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
                          <td className={cell}>{action}<div className={`text-xs ${MUTED}`}>{entityLabel(row.entity)}{row.entityId ? ` #${row.entityId}` : ''}</div></td>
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

      {loading && <div role="status" aria-label="Yuklanmoqda" className="flex justify-center py-6"><Icon icon="solar:refresh-bold-duotone" className={`h-6 w-6 animate-spin ${MUTED}`} /></div>}
      {!loading && failed && (
        <div role="alert" className="flex flex-wrap items-center gap-3 py-4">
          <Icon icon="solar:danger-circle-bold-duotone" className={`h-6 w-6 shrink-0 ${DANGER}`} aria-hidden="true" />
          <p className="m-0 min-w-0 flex-1 text-sm">Jurnalni yuklab bo'lmadi. Internet aloqasini tekshiring.</p>
          <button type="button" onClick={() => (rows.length > 0 && nextBefore ? void loadMore() : setVersion((n) => n + 1))} className={SECONDARY}>Qayta urinish</button>
        </div>
      )}
      {!loading && !failed && count === 0 && <p className={`m-0 py-8 text-center text-sm ${MUTED}`}>Bunday yozuv yo'q</p>}
      {!loading && !failed && view !== 'sessions' && nextBefore && <button type="button" onClick={() => void loadMore()} className={`${SECONDARY} mt-4 w-full`}>Yana ko'rsatish</button>}
    </section>
  );
}
