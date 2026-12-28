import { useState, type FormEvent } from 'react';
import { Icon } from '@iconify/react';
import apiClient from '../../lib/api';
import { confirmAction } from '../../lib/confirmAction';
import { DANGER, DANGER_BUTTON, FIELD, MUTED, PRIMARY, SECONDARY } from '../common/ui';
import { CopyIconButton } from '../CopyIconButton';
import ConnectionCard from './ConnectionCard';
import { useConnection } from './useConnection';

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

const ACCOUNT_STATUS = {
  AUTH: { label: 'Login yoki parol rad etildi', tone: DANGER },
  UNAVAILABLE: { label: "Oxirgi yangilash bo'lmadi", tone: 'text-orange-800 dark:text-orange-300' },
  OK: { label: 'Ulangan', tone: 'text-emerald-700 dark:text-emerald-400' },
};
const LABEL = 'flex flex-col gap-1 text-sm font-medium text-[#151A22] dark:text-gray-300';

/** Mijoz korxonalarining E-Contract API kirishlari (faqat ADMIN). Kamida bittasi bo'lsa guruhda /debitor chiqadi. */
export default function EcontractCard({ clientId }: { clientId: number }) {
  const url = `/clients/${clientId}/econtract`;
  const { data, state, busy, run, retry } = useConnection<EcontractState>(url);
  const [editing, setEditing] = useState<Editing>(null);
  const [companyName, setCompanyName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const accounts = data?.accounts ?? [];

  const open = (account: EcontractAccount | null) => {
    setEditing(account ? account.id : 'new');
    setCompanyName(account?.companyName ?? '');
    setUsername(account?.username ?? '');
    setPassword('');
  };

  const save = async (e: FormEvent) => {
    e.preventDefault();
    const body = { companyName: companyName.trim() || undefined, username: username.trim(), password: password || undefined };
    const request = () => (editing === 'new' ? apiClient.post(url, body) : apiClient.put(`${url}/${editing}`, body));
    if (await run(request, 'E-Contract saqlanmadi', 'E-Contract ulandi')) {
      setEditing(null);
      setPassword('');
    }
  };

  const remove = async (account: EcontractAccount) => {
    if (!(await confirmAction({ title: `«${account.companyName}» o'chirilsinmi?`, message: "Uning qarzdorligi mijoz guruhidagi /debitor javobidan chiqadi.", confirmLabel: "O'chirish" }))) return;
    if (await run(() => apiClient.delete(`${url}/${account.id}`), "Korxona o'chirilmadi", "Korxona o'chirildi") && editing === account.id) setEditing(null);
  };

  return (
    <ConnectionCard
      title="E-Contract API (debitor qarzdorlik)"
      icon="solar:document-text-bold-duotone"
      state={state}
      onRetry={retry}
      status={accounts.length > 0 ? "Mijoz guruhida /debitor buyrug'i yoqilgan" : "Korxona qo'shilsa, mijoz guruhida /debitor buyrug'i chiqadi"}
      actions={editing === null && <button type="button" onClick={() => open(null)} className={SECONDARY}>Korxona qo'shish</button>}
    >
      {accounts.length > 0 && (
        <ul className="m-0 mt-4 list-none divide-y divide-[#E3E6EB] border-t border-[#E3E6EB] p-0 dark:divide-gray-700 dark:border-gray-700">
          {accounts.map((account) => {
            const { label, tone } = ACCOUNT_STATUS[account.lastError ?? 'OK'];
            return (
              <li key={account.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0 text-sm">
                  <div className="font-semibold [overflow-wrap:anywhere]">{account.companyName}</div>
                  <div className={`text-[13px] ${MUTED}`}>{[account.companyInn && `STIR ${account.companyInn}`, `login ${account.username}`].filter(Boolean).join(', ')}</div>
                  <div className={`text-[13px] font-semibold ${tone}`}>{label}</div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" disabled={busy} onClick={() => open(account)} aria-label={`Tahrirlash: ${account.companyName}`} className={SECONDARY}>Tahrirlash</button>
                  <button type="button" disabled={busy} onClick={() => remove(account)} aria-label={`O'chirish: ${account.companyName}`} className={DANGER_BUTTON}>O'chirish</button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {editing !== null && (
        <form onSubmit={save} autoComplete="off" className="mt-4 flex flex-col gap-3 rounded-xl border border-[#E3E6EB] p-4 dark:border-gray-700">
          <div className="text-sm">
            Mijoz contract.customs.uz da Profil → API integratsiya bo'limida saqlagan username va parolni kiriting.
            {data?.clientIp && (
              <div className="mt-1 flex items-center gap-2">
                U yerdagi IP: <code className="font-mono font-semibold">{data.clientIp}</code>
                <CopyIconButton textToCopy={data.clientIp} toastMessage="IP nusxalandi" />
              </div>
            )}
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <label className={LABEL}>
              Username
              <input className={FIELD} value={username} onChange={(e) => setUsername(e.target.value)} required maxLength={200} autoComplete="off" name="econtract-username" />
            </label>
            <label className={LABEL}>
              Parol
              <input className={FIELD} type="password" value={password} onChange={(e) => setPassword(e.target.value)} required={editing === 'new'} maxLength={200} autoComplete="new-password" name="econtract-password" placeholder={editing === 'new' ? '' : "O'zgarmasa bo'sh"} />
            </label>
            <label className={LABEL}>
              Korxona nomi
              <input className={FIELD} value={companyName} onChange={(e) => setCompanyName(e.target.value)} maxLength={200} placeholder="Bo'sh bo'lsa o'zi olinadi" />
            </label>
          </div>
          <div className="flex flex-wrap justify-end gap-2.5">
            <button type="button" disabled={busy} onClick={() => setEditing(null)} className={SECONDARY}>Bekor qilish</button>
            <button type="submit" disabled={busy} className={PRIMARY}>
              {busy && <Icon icon="solar:refresh-bold-duotone" className="h-4 w-4 animate-spin" aria-hidden="true" />}
              {busy ? 'Tekshirilmoqda…' : 'Tekshirib saqlash'}
            </button>
          </div>
        </form>
      )}
    </ConnectionCard>
  );
}
