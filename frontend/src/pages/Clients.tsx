import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Icon } from '@iconify/react';
import toast from 'react-hot-toast';
import { useAuth } from '../contexts/AuthContext';
import apiClient from '../lib/api';
import { formatAmount } from '../utils/currencyFormatting';
import { useIsMobile } from '../utils/useIsMobile';
import { SECONDARY } from '../components/common/ui';
import EmptyValue from '../components/common/EmptyValue';
import ClientFormModal from '../components/clients/ClientFormModal';
import { debtState } from '../components/clients/clientMoney';
import type { Client as ClientFields } from '../components/clients/clientTypes';
import ClientWindow from '../components/clients/ClientWindow';

interface Client extends ClientFields { balance: number; tasks: { id: number }[] }
interface ClientsSummary {
  totalClients: number;
  debtors: number;
  usd: { debt: number; deal: number };
  uzs: { debt: number; deal: number };
}
interface NavState {
  openClientId?: number;
  openContractId?: number;
  /** Lid sahifasidan: karta ochilgach lid unga bog'lanadi */
  fromLead?: boolean;
  leadData?: { id: number; companyName?: string | null; phone?: string | null; inn?: string | null };
}

const CLIENTS_PAGE_SIZE = 16;

export default function Clients() {
  const { user } = useAuth();
  const isNonAdmin = user?.role !== 'ADMIN';
  const navigate = useNavigate();
  const location = useLocation();
  const isMobile = useIsMobile();
  const [clients, setClients] = useState<Client[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [clientsPage, setClientsPage] = useState(1);
  const [previewClientId, setPreviewClientId] = useState<number | null>(null);
  const [summary, setSummary] = useState<ClientsSummary | null>(null);
  const [clientsTotalPages, setClientsTotalPages] = useState(1);
  const [clientsTotalCount, setClientsTotalCount] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterHasDebt, setFilterHasDebt] = useState<'' | 'yes' | 'no'>('');
  const [filterAssignedUserId, setFilterAssignedUserId] = useState('');
  const [assignableUsers, setAssignableUsers] = useState<{ id: number; name: string }[]>([]);
  const [reloads, setReloads] = useState(0);
  const [opened, setOpened] = useState<{ id: number; contractId?: number; editing?: boolean } | null>(null);
  const reload = () => setReloads((n) => n + 1);
  const state = location.state as NavState | null;
  const lead = state?.fromLead ? state.leadData : undefined;
  const isNewClientRoute = location.pathname === '/clients/new';

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    const params = {
      page: clientsPage, limit: CLIENTS_PAGE_SIZE,
      search: searchQuery.trim() || undefined, hasDebt: filterHasDebt || undefined, assignedUserId: filterAssignedUserId || undefined,
    };
    apiClient.get('/clients', { params, signal: controller.signal })
      .then(({ data }) => {
        setClients(data.data);
        setClientsTotalPages(data.totalPages);
        setClientsTotalCount(data.total);
        setFailed(false);
        setLoading(false);
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setFailed(true);
        setLoading(false);
      });
    return () => controller.abort();
  }, [clientsPage, searchQuery, filterHasDebt, filterAssignedUserId, reloads]);

  useEffect(() => {
    if (isNonAdmin) return;
    apiClient.get<ClientsSummary>('/clients/summary').then(({ data }) => setSummary(data)).catch(() => setSummary(null));
  }, [isNonAdmin, reloads]);

  useEffect(() => {
    apiClient.get('/users?selectList=true')
      .then(({ data }) => setAssignableUsers(Array.isArray(data) ? data : []))
      .catch(() => { /* mas'ul filtri qisqaradi, ro'yxat ishlayveradi */ });
  }, []);

  // Lid sahifasidan "Kartani ko'rish"
  useEffect(() => {
    if (!state?.openClientId) return;
    setOpened({ id: Number(state.openClientId), contractId: state.openContractId });
    navigate('/clients', { replace: true });
  }, [state, navigate]);

  // Eski tahrirlash havolasi: mijoz oynasi tahrirlash formasi bilan ochiladi
  useEffect(() => {
    const id = Number(location.pathname.match(/^\/clients\/(\d+)\/edit$/)?.[1]);
    if (!id) return;
    if (!isNonAdmin) setOpened({ id, editing: true });
    navigate('/clients', { replace: true });
  }, [location.pathname, isNonAdmin, navigate]);

  const handleCreated = async (client: ClientFields) => {
    if (lead) {
      try {
        await apiClient.put(`/leads/${lead.id}`, { stage: 'CLOSED_WON', clientId: client.id });
      } catch {
        toast.error("Mijoz qo'shildi, lekin lid bosqichi o'zgarmadi");
      }
    }
    navigate('/clients', { replace: true });
    setOpened({ id: client.id });
    reload();
  };

  const previewClient = clients.find((c) => c.id === previewClientId) ?? clients[0] ?? null;
  const getClientInitials = (name: string): string =>
    name.split(' ').filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
  const debtTone = { debt: 'bg-orange-100 text-orange-900 dark:bg-orange-900/30 dark:text-orange-200', advance: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-900/30 dark:text-emerald-200', none: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-900/30 dark:text-emerald-200' };

  return (
    <div className={`max-w-7xl mx-auto space-y-6 ${isMobile ? 'pb-32' : ''}`}>
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-[13px] font-semibold text-gray-500 dark:text-gray-400">Mijozlar bazasi</div>
          <h1 className="text-3xl font-extrabold tracking-tight text-gray-900 dark:text-gray-100">
            Mijozlar
            {clientsTotalCount > 0 && (
              <span className="ml-3 align-middle text-base font-semibold text-gray-400">{clientsTotalCount}</span>
            )}
          </h1>
        </div>
        {!isNonAdmin && (
          <button
            onClick={() => navigate('/clients/new')}
            className="h-11 px-5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold flex items-center gap-2"
          >
            <Icon icon="solar:add-circle-bold-duotone" className="w-5 h-5" />
            Yangi mijoz
          </button>
        )}
      </div>

      {/* Summary strip */}
      {!isNonAdmin && summary && (
        <div className="flex flex-wrap bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-2xl overflow-hidden">
          {[
            { label: 'Jami mijozlar', node: <>{summary.totalClients}</>, tone: '' },
            { label: 'Qarzdorlar', node: <>{summary.debtors}</>, tone: 'text-orange-800 dark:text-orange-300' },
            {
              label: 'Umumiy qarz',
              node: (
                <>
                  {formatAmount(summary.usd.debt, 'USD')}
                  {summary.uzs.debt !== 0 && (
                    <div className="text-base font-bold mt-0.5">{formatAmount(summary.uzs.debt, 'UZS')}</div>
                  )}
                </>
              ),
              tone: 'text-orange-800 dark:text-orange-300',
            },
            {
              label: 'Jami hisoblangan',
              node: (
                <>
                  {formatAmount(summary.usd.deal, 'USD')}
                  {summary.uzs.deal > 0 && (
                    <div className="text-base font-bold mt-0.5">{formatAmount(summary.uzs.deal, 'UZS')}</div>
                  )}
                </>
              ),
              tone: '',
            },
          ].map((item) => (
            <div
              key={item.label}
              className="flex-1 basis-[220px] min-w-0 px-6 py-5 border-r border-b sm:border-b-0 border-gray-100 dark:border-slate-700/60 last:border-r-0"
            >
              <div className="text-[13px] font-semibold text-gray-500 dark:text-gray-400 mb-1.5">{item.label}</div>
              <div className={`text-[26px] font-extrabold tracking-tight tabular-nums leading-tight ${item.tone || 'text-gray-900 dark:text-gray-100'}`}>
                {item.node}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex-1 min-w-[260px] max-w-md h-11 px-3.5 flex items-center gap-2.5 bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl">
          <Icon icon="solar:magnifer-bold-duotone" className="w-[18px] h-[18px] text-gray-400 shrink-0" />
          <input
            type="text"
            aria-label="Qidiruv"
            placeholder="Ism, telefon yoki INN..."
            value={searchQuery}
            onChange={(e) => { setSearchQuery(e.target.value); setClientsPage(1); }}
            className="flex-1 min-w-0 bg-transparent border-0 outline-none text-sm text-gray-900 dark:text-gray-200"
          />
        </label>

        {!isNonAdmin && (
        <div className="flex gap-1 p-1 rounded-xl bg-gray-200/70 dark:bg-slate-800">
          {([
            { value: '', label: 'Barchasi' },
            { value: 'yes', label: 'Qarzdorlar' },
            { value: 'no', label: "Qarzi yo'qlar" },
          ] as const).map((opt) => (
            <button
              key={opt.value}
              onClick={() => { setFilterHasDebt(opt.value); setClientsPage(1); }}
              className={`h-9 px-4 rounded-[9px] text-[13px] font-bold transition-colors ${filterHasDebt === opt.value
                ? 'bg-white dark:bg-slate-600 text-gray-900 dark:text-gray-100 shadow-sm'
                : 'text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200'}`}
            >
              {opt.label}
            </button>
          ))}
        </div>
        )}

        <label className="h-11 px-3.5 flex items-center gap-2 bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl text-[13px] font-semibold text-gray-500 dark:text-gray-400">
          Mas'ul
          <select
            value={filterAssignedUserId}
            onChange={(e) => { setFilterAssignedUserId(e.target.value); setClientsPage(1); }}
            className="bg-transparent border-0 outline-none text-sm font-semibold text-gray-900 dark:text-gray-200"
          >
            <option value="">Hammasi</option>
            <option value="none">Admin (biriktirilmagan)</option>
            {assignableUsers.map((u) => (
              <option key={u.id} value={u.id}>{u.name}</option>
            ))}
          </select>
        </label>

        {(searchQuery || filterHasDebt || filterAssignedUserId) && (
          <button
            onClick={() => {
              setSearchQuery('');
              setFilterHasDebt('');
              setFilterAssignedUserId('');
              setClientsPage(1);
            }}
            className="h-11 px-4 rounded-xl text-sm font-semibold text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/30 flex items-center gap-2"
          >
            <Icon icon="solar:close-circle-bold-duotone" className="w-4 h-4" />
            Tozalash
          </button>
        )}
      </div>


      {/* Clients list + preview */}
      <div className="flex flex-wrap lg:flex-nowrap gap-6 items-start">
        <div className="flex-1 min-w-0 w-full bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <div className="min-w-[680px]">
              <div className="grid grid-cols-[minmax(0,2.4fr)_minmax(0,1.3fr)_minmax(0,1.1fr)_minmax(0,1.2fr)] gap-4 px-6 py-3.5 bg-gray-50 dark:bg-slate-900/50 border-b border-gray-200 dark:border-slate-700 text-xs font-bold tracking-wide text-gray-500 dark:text-gray-400">
                <div>Mijoz</div>
                <div>Mas'ul xodim</div>
                <div className="text-right">Bir ish narxi</div>
                <div className="text-right">Qarzdorlik</div>
              </div>

              {loading ? (
                [1, 2, 3, 4, 5, 6, 7].map((i) => (
                  <div key={i} className="animate-pulse h-[69px] border-b border-gray-100 dark:border-slate-700/60 bg-gray-50/60 dark:bg-slate-800/60" />
                ))
              ) : failed || clients.length === 0 ? (
                <div className="py-16 flex flex-col items-center justify-center text-gray-500 dark:text-gray-400">
                  <Icon icon="solar:users-group-rounded-bold-duotone" className="w-16 h-16 mb-4 opacity-30" />
                  <p className="text-lg font-medium">{failed ? "Mijozlarni yuklab bo'lmadi" : 'Mijozlar topilmadi'}</p>
                  {failed && <button type="button" onClick={reload} className={SECONDARY}>Qayta urinish</button>}
                </div>
              ) : (
                clients.map((client) => {
                  const debt = debtState(client.balance);
                  const isActive = previewClient?.id === client.id;
                  return (
                    <div
                      key={client.id}
                      className={`grid grid-cols-[minmax(0,2.4fr)_minmax(0,1.3fr)_minmax(0,1.1fr)_minmax(0,1.2fr)] gap-4 items-center px-6 py-3.5 border-b border-gray-100 dark:border-slate-700/60 transition-colors ${isActive
                        ? 'bg-blue-50/70 dark:bg-blue-900/20 shadow-[inset_3px_0_0_#2F5BEA]'
                        : 'hover:bg-gray-50 dark:hover:bg-slate-700/30'}`}
                    >
                      <button
                        type="button"
                        onClick={() => setPreviewClientId(client.id)}
                        onDoubleClick={() => setOpened({ id: client.id })}
                        className="flex items-center gap-3.5 min-w-0 text-left"
                      >
                        <span className={`shrink-0 w-10 h-10 rounded-xl flex items-center justify-center text-sm font-extrabold ${isActive
                          ? 'bg-gray-900 text-white dark:bg-gray-100 dark:text-gray-900'
                          : 'bg-gray-100 text-gray-600 dark:bg-slate-700 dark:text-gray-300'}`}>
                          {getClientInitials(client.name)}
                        </span>
                        <span className="min-w-0 flex flex-col gap-0.5">
                          <span className="text-[15px] font-bold text-gray-900 dark:text-gray-100 truncate">{client.name}</span>
                          <span className="text-[13px] text-gray-500 dark:text-gray-400 truncate"><EmptyValue value={client.phone} /></span>
                        </span>
                      </button>
                      <div className="text-sm font-medium text-gray-700 dark:text-gray-300 truncate">{client.assignedUser?.name || 'Admin'}</div>
                      <div className="text-right text-sm font-semibold text-gray-900 dark:text-gray-100 tabular-nums">
                        {isNonAdmin ? <span className="font-mono text-gray-400">***</span> : client.dealAmount ? (
                          <>{formatAmount(Number(client.dealAmount), client.balanceCurrency)}</>
                        ) : '-'}
                      </div>
                      <div className="flex justify-end">
                        {isNonAdmin ? <span className="font-mono text-gray-400">***</span> : (
                          <span className={`inline-flex items-center gap-2 h-[30px] px-3 rounded-full text-[13px] font-bold tabular-nums ${debtTone[debt.kind]}`}>
                            <span className={`w-[7px] h-[7px] rounded-full ${debt.kind === 'debt' ? 'bg-orange-600' : 'bg-emerald-600'}`} />
                            {debt.kind === 'none' ? debt.label : `${debt.kind === 'advance' ? 'Avans ' : ''}${formatAmount(debt.amount, client.balanceCurrency)}`}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {clientsTotalPages > 1 && (
            <div className="flex items-center justify-between px-6 py-3.5 text-[13px] text-gray-500 dark:text-gray-400">
              <span>
                {((clientsPage - 1) * CLIENTS_PAGE_SIZE) + 1}–{Math.min(clientsPage * CLIENTS_PAGE_SIZE, clientsTotalCount)} / {clientsTotalCount}
              </span>
              <div className="flex items-center gap-2">
                <button
                  aria-label="Oldingi sahifa"
                  onClick={() => setClientsPage(Math.max(1, clientsPage - 1))}
                  disabled={clientsPage === 1}
                  className="w-9 h-9 flex items-center justify-center border border-gray-200 dark:border-slate-700 rounded-[10px] text-gray-700 dark:text-gray-300 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-gray-50 dark:hover:bg-slate-700"
                >
                  <Icon icon="solar:alt-arrow-left-bold-duotone" className="w-4 h-4" />
                </button>
                <span className="font-semibold text-gray-700 dark:text-gray-300">{clientsPage} / {clientsTotalPages}</span>
                <button
                  aria-label="Keyingi sahifa"
                  onClick={() => setClientsPage(Math.min(clientsTotalPages, clientsPage + 1))}
                  disabled={clientsPage === clientsTotalPages}
                  className="w-9 h-9 flex items-center justify-center border border-gray-200 dark:border-slate-700 rounded-[10px] text-gray-700 dark:text-gray-300 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-gray-50 dark:hover:bg-slate-700"
                >
                  <Icon icon="solar:alt-arrow-right-bold-duotone" className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Preview panel */}
        {!loading && previewClient && (() => {
          const debt = debtState(previewClient.balance);
          return (
            <aside className="w-full lg:w-[360px] shrink-0 bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-2xl overflow-hidden lg:sticky lg:top-6">
              <div className="p-6 space-y-5 border-b border-gray-100 dark:border-slate-700/60">
                <div className="flex items-center gap-3.5">
                  <span className="shrink-0 w-14 h-14 rounded-2xl flex items-center justify-center text-lg font-extrabold bg-gray-900 text-white dark:bg-gray-100 dark:text-gray-900">
                    {getClientInitials(previewClient.name)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-lg font-extrabold tracking-tight text-gray-900 dark:text-gray-100 truncate">{previewClient.name}</div>
                    <div className="text-[13px] text-gray-500 dark:text-gray-400"><EmptyValue value={previewClient.phone} /></div>
                  </div>
                  {!isNonAdmin && (
                    <button
                      aria-label="Tahrirlash"
                      onClick={() => setOpened({ id: previewClient.id, editing: true })}
                      className="shrink-0 w-10 h-10 flex items-center justify-center rounded-xl border border-gray-200 dark:border-slate-600 text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-slate-700"
                    >
                      <Icon icon="solar:pen-bold-duotone" className="w-[18px] h-[18px]" />
                    </button>
                  )}
                </div>
                <div className={`p-4 rounded-xl ${debtTone[debt.kind]}`}>
                  <div className="text-xs font-bold mb-1.5">{debt.kind === 'advance' ? 'Avans' : 'Joriy qarzdorlik'}</div>
                  <div className="text-[28px] font-extrabold tracking-tight leading-tight">
                    {isNonAdmin ? '***' : debt.kind === 'none' ? debt.label : formatAmount(debt.amount, previewClient.balanceCurrency)}
                  </div>
                </div>
              </div>

              <dl className="px-6 py-2">
                {[
                  { k: "Mas'ul xodim", v: <>{previewClient.assignedUser?.name || 'Admin'}</> },
                  {
                    k: 'Bir ish narxi',
                    v: isNonAdmin ? <span className="font-mono text-gray-400">***</span> : previewClient.dealAmount ? (
                      <>{formatAmount(Number(previewClient.dealAmount), previewClient.balanceCurrency)}</>
                    ) : <>-</>,
                  },
                  { k: 'Jami ishlar', v: <>{previewClient.tasks?.length || 0}</> },
                  { k: 'Hamkorlik boshlangan', v: <>{new Date(previewClient.createdAt).toLocaleDateString('ru-RU')}</> },
                ].map((row) => (
                  <div key={row.k} className="flex justify-between gap-4 py-3.5 border-b border-gray-100 dark:border-slate-700/60 last:border-0 text-sm">
                    <dt className="text-gray-500 dark:text-gray-400">{row.k}</dt>
                    <dd className="font-semibold text-gray-900 dark:text-gray-100 text-right tabular-nums">{row.v}</dd>
                  </div>
                ))}
              </dl>

              <div className="flex gap-2.5 px-6 pb-6 pt-2">
                <button
                  onClick={() => setOpened({ id: previewClient.id })}
                  className="flex-1 h-11 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold"
                >
                  To'liq profil
                </button>
              </div>
            </aside>
          );
        })()}
      </div>

      {isNewClientRoute && !isNonAdmin && (
        <ClientFormModal
          prefill={lead ? { name: lead.companyName ?? '', phone: lead.phone ?? '', inn: lead.inn ?? '' } : undefined}
          onClose={() => navigate('/clients', { replace: true })}
          onSaved={handleCreated}
        />
      )}
      {opened && <ClientWindow key={opened.id} clientId={opened.id} contractId={opened.contractId} startEditing={opened.editing} onClose={() => setOpened(null)} onChanged={reload} />}
    </div>
  );
}
