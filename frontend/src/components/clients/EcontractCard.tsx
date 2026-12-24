import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Icon } from '@iconify/react';
import toast from 'react-hot-toast';
import apiClient from '../../lib/api';
import { CopyIconButton } from '../CopyIconButton';

interface EcontractAccount {
  id: number;
  companyName: string;
  companyInn: string | null;
  username: string;
  lastError: 'AUTH' | 'UNAVAILABLE' | null;
  snapshotAt: string | null;
}
interface EcontractState { clientIp: string | null; accounts: EcontractAccount[] }

/** null — forma yopiq, 'new' — yangi korxona */
type Editing = number | 'new' | null;

const errorText = (e: unknown, fallback: string): string => {
  const msg = (e as { response?: { data?: { error?: unknown } } })?.response?.data?.error;
  return typeof msg === 'string' ? msg : fallback;
};

const INPUT = 'w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-sm text-gray-800 dark:text-gray-100';

function StatusBadge({ error }: { error: EcontractAccount['lastError'] }) {
  if (error === 'AUTH') return <span className="text-xs font-medium text-red-600">Login yoki parol rad etildi</span>;
  if (error === 'UNAVAILABLE') return <span className="text-xs font-medium text-amber-600">Oxirgi yangilash bo'lmadi</span>;
  return <span className="text-xs font-medium text-emerald-600">Ulangan</span>;
}

/** Mijoz korxonalarining E-Contract API kirishlari (faqat ADMIN). Kamida bittasi bo'lsa guruhda /debitor chiqadi. */
export default function EcontractCard({ clientId, className = 'mb-4' }: { clientId: number; className?: string }) {
  const [state, setState] = useState<EcontractState | null>(null);
  const [editing, setEditing] = useState<Editing>(null);
  const [confirmDelete, setConfirmDelete] = useState<number | null>(null);
  const [companyName, setCompanyName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setState((await apiClient.get<EcontractState>(`/clients/${clientId}/econtract`)).data);
    } catch {
      setState(null);
    }
  }, [clientId]);

  useEffect(() => {
    setEditing(null);
    setConfirmDelete(null);
    setState(null);
    void load();
  }, [load]);

  const open = (account: EcontractAccount | null) => {
    setEditing(account ? account.id : 'new');
    setConfirmDelete(null);
    setCompanyName(account?.companyName ?? '');
    setUsername(account?.username ?? '');
    setPassword('');
  };

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const body = { companyName: companyName.trim() || undefined, username: username.trim(), password: password || undefined };
    try {
      if (editing === 'new') await apiClient.post(`/clients/${clientId}/econtract`, body);
      else await apiClient.put(`/clients/${clientId}/econtract/${editing}`, body);
      toast.success('E-Contract ulandi');
      setEditing(null);
      setPassword('');
      await load();
    } catch (err) {
      toast.error(errorText(err, "Saqlab bo'lmadi"));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: number) => {
    setBusy(true);
    try {
      await apiClient.delete(`/clients/${clientId}/econtract/${id}`);
      setConfirmDelete(null);
      if (editing === id) setEditing(null);
      toast.success("Korxona o'chirildi");
      await load();
    } catch (err) {
      toast.error(errorText(err, "O'chirib bo'lmadi"));
    } finally {
      setBusy(false);
    }
  };

  if (!state) return null;

  return (
    <div className={`rounded-2xl border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800/60 p-5 ${className}`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-gray-800 dark:text-gray-100 flex items-center gap-2">
            <Icon icon="solar:document-text-bold-duotone" className="w-5 h-5 text-indigo-600" />
            E-Contract API (debitor qarzdorlik)
          </h2>
          <div className="text-sm text-gray-500 mt-1">
            {state.accounts.length > 0 ? 'Mijoz guruhida /debitor buyrug\'i yoqilgan' : "Korxona qo'shilsa mijoz guruhida /debitor buyrug'i chiqadi"}
          </div>
        </div>
        {editing === null && (
          <button type="button" onClick={() => open(null)} className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700">
            Korxona qo'shish
          </button>
        )}
      </div>

      {state.accounts.length > 0 && (
        <ul className="mt-4 divide-y divide-gray-200 dark:divide-slate-700">
          {state.accounts.map((a) => (
            <li key={a.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-sm font-semibold text-gray-800 dark:text-gray-100 break-words">{a.companyName}</div>
                <div className="text-xs text-gray-500">{[a.companyInn && `STIR ${a.companyInn}`, `login: ${a.username}`].filter(Boolean).join(' · ')}</div>
                <StatusBadge error={a.lastError} />
              </div>
              <div className="flex flex-wrap gap-2">
                {confirmDelete === a.id ? (
                  <>
                    <button type="button" disabled={busy} onClick={() => remove(a.id)} className="px-3 py-1.5 rounded-lg bg-red-600 text-white text-sm font-medium hover:bg-red-700 disabled:opacity-60">Ha, o'chirish</button>
                    <button type="button" onClick={() => setConfirmDelete(null)} className="px-3 py-1.5 rounded-lg border border-gray-300 text-sm">Bekor qilish</button>
                  </>
                ) : (
                  <>
                    <button type="button" disabled={busy} onClick={() => open(a)} className="px-3 py-1.5 rounded-lg border border-gray-300 text-sm disabled:opacity-60">Tahrirlash</button>
                    <button type="button" disabled={busy} onClick={() => setConfirmDelete(a.id)} className="px-3 py-1.5 rounded-lg border border-red-300 text-red-600 text-sm hover:bg-red-50 disabled:opacity-60">O'chirish</button>
                  </>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      {editing !== null && (
        <form onSubmit={save} autoComplete="off" className="mt-4 rounded-lg border border-gray-200 dark:border-slate-700 p-4 space-y-3">
          <p className="text-sm text-gray-600 dark:text-gray-300">
            Mijoz contract.customs.uz da Profil → API integratsiya bo'limida saqlagan username va parolni kiriting.
            {state.clientIp && (
              <span className="flex items-center gap-2 mt-1">
                U yerdagi IP: <code className="font-mono font-semibold">{state.clientIp}</code>
                <CopyIconButton textToCopy={state.clientIp} toastMessage="IP nusxalandi" />
              </span>
            )}
          </p>
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="text-sm text-gray-600 dark:text-gray-300">
              Username
              <input className={INPUT} value={username} onChange={(e) => setUsername(e.target.value)} required maxLength={200} autoComplete="off" name="econtract-username" />
            </label>
            <label className="text-sm text-gray-600 dark:text-gray-300">
              Parol
              <input className={INPUT} type="password" value={password} onChange={(e) => setPassword(e.target.value)} required={editing === 'new'} maxLength={200} autoComplete="new-password" name="econtract-password" placeholder={editing === 'new' ? '' : "O'zgarmasa bo'sh qoldiring"} />
            </label>
            <label className="text-sm text-gray-600 dark:text-gray-300">
              Korxona nomi
              <input className={INPUT} value={companyName} onChange={(e) => setCompanyName(e.target.value)} maxLength={200} placeholder="Bo'sh bo'lsa E-Contract'dan olinadi" />
            </label>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={busy} className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700 disabled:opacity-60">
              {busy ? 'Tekshirilmoqda…' : 'Tekshirib saqlash'}
            </button>
            <button type="button" disabled={busy} onClick={() => setEditing(null)} className="px-4 py-2 rounded-lg border border-gray-300 text-sm">Bekor qilish</button>
          </div>
        </form>
      )}
    </div>
  );
}
