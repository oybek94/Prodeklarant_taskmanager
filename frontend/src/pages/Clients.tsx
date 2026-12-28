import { useEffect, useState, type ReactNode } from 'react';
import { Icon } from '@iconify/react';
import toast from 'react-hot-toast';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import ClientFormModal from '../components/clients/ClientFormModal';
import ClientMobileList from '../components/clients/ClientMobileList';
import ClientPreview from '../components/clients/ClientPreview';
import ClientTable from '../components/clients/ClientTable';
import type { Client, ClientRow } from '../components/clients/clientTypes';
import { DEBT_FILTERS, SORT_OPTIONS, loadView, saveView, type ClientSort, type ClientView } from '../components/clients/clientView';
import ClientWindow from '../components/clients/ClientWindow';
import Pager from '../components/common/Pager';
import { CARD, DANGER, FIELD, MUTED, PRIMARY, SECONDARY, choice } from '../components/common/ui';
import { useAuth } from '../contexts/AuthContext';
import apiClient from '../lib/api';
import { formatAmount } from '../utils/currencyFormatting';
import { useIsMobile } from '../utils/useIsMobile';

/** Jadvalga joy yetadigan eng tor ekran; undan torida qo'ng'iroq tugmali ro'yxat */
const TABLE_MIN_WIDTH = 1024;
/** Jadval yoniga tanlangan mijoz paneli ham sig'adigan ekran */
const PANEL_MIN_WIDTH = 1280;
const PAGE_SIZE = 20;
const TYPING_PAUSE_MS = 300;

interface Summary { debtors: number; usd: { debt: number; deal: number }; uzs: { debt: number; deal: number } }
interface NavState {
  /** Ro'yxatdan ochilgan: yopilganda "orqaga" bilan bir xil */
  fromList?: boolean;
  /** Lid sahifasidan: karta ochilgach lid unga bog'lanadi */
  leadData?: { id: number; companyName?: string | null; phone?: string | null; inn?: string | null };
}

export default function Clients() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';
  const compact = useIsMobile(TABLE_MIN_WIDTH);
  const hasPanel = !useIsMobile(PANEL_MIN_WIDTH);
  const navigate = useNavigate();
  const { pathname, state } = useLocation() as { pathname: string; state: NavState | null };
  const lead = state?.leadData;
  const isNew = pathname === '/clients/new';
  const [, openId, editPath] = pathname.match(/^\/clients\/(\d+)(\/edit)?\/?$/) ?? [];

  const [view, setView] = useState<ClientView>(loadView);
  const [search, setSearch] = useState(view.search);
  const [list, setList] = useState<{ clients: ClientRow[]; total: number } | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [summary, setSummary] = useState<Summary | null>(null);
  const [owners, setOwners] = useState<{ id: number; name: string }[]>([]);
  const [pickedId, setPickedId] = useState<number | null>(null);
  const [reloads, setReloads] = useState(0);
  const reload = () => setReloads((n) => n + 1);
  /** Filtr yoki tartib o'zgarsa birinchi sahifadan boshlanadi */
  const update = (patch: Partial<ClientView>) => setView((prev) => ({ ...prev, page: 1, ...patch }));

  useEffect(() => saveView(view), [view]);

  useEffect(() => {
    if (search.trim() === view.search) return;
    const timer = setTimeout(() => setView((prev) => ({ ...prev, page: 1, search: search.trim() })), TYPING_PAUSE_MS);
    return () => clearTimeout(timer);
  }, [search, view.search]);

  useEffect(() => {
    let stale = false;
    setStatus('loading');
    const { page, sortField, sortOrder } = view;
    const params = { page, limit: PAGE_SIZE, sortField, sortOrder, search: view.search || undefined, hasDebt: view.debt || undefined, assignedUserId: view.owner || undefined };
    apiClient.get<{ data: ClientRow[]; total: number }>('/clients', { params })
      .then(({ data: { data: clients, total } }) => {
        if (stale) return;
        // Oxirgi sahifadagi mijoz o'chirilgan: bo'sh sahifada qolib ketmaydi
        if (clients.length === 0 && total > 0 && page > 1) {
          setView((prev) => ({ ...prev, page: Math.ceil(total / PAGE_SIZE) }));
          return;
        }
        setList({ clients, total });
        setStatus('ready');
      })
      .catch(() => { if (!stale) setStatus('error'); });
    return () => { stale = true; };
  }, [view, reloads]);

  useEffect(() => {
    if (!isAdmin) return;
    apiClient.get<Summary>('/clients/summary').then(({ data }) => setSummary(data)).catch(() => setSummary(null));
  }, [isAdmin, reloads]);

  useEffect(() => {
    apiClient.get('/users?selectList=true')
      .then(({ data }) => setOwners(Array.isArray(data) ? data : []))
      .catch(() => { /* mas'ul filtri ko'rsatilmaydi, ro'yxat ishlayveradi */ });
  }, []);

  // Xodim mijoz qo'shmaydi va tahrirlamaydi
  if (!isAdmin && (isNew || editPath)) return <Navigate to={openId ? `/clients/${openId}` : '/clients'} replace />;

  const close = () => (state?.fromList ? navigate(-1) : navigate('/clients', { replace: true }));
  const open = (id: number) => navigate(`/clients/${id}`, { state: { fromList: true } });

  const handleCreated = async (client: Client) => {
    if (lead) {
      try {
        await apiClient.put(`/leads/${lead.id}`, { stage: 'CLOSED_WON', clientId: client.id });
      } catch {
        toast.error("Mijoz qo'shildi, lekin lid bosqichi o'zgarmadi");
      }
    }
    navigate(`/clients/${client.id}`, { replace: true });
    reload();
  };

  const hasFilters = Boolean(search || view.debt || view.owner);
  const clearFilters = () => {
    setSearch('');
    update({ search: '', debt: '', owner: '' });
  };
  const addClient = () => navigate('/clients/new', { state: { fromList: true } });
  const picked = list?.clients.find(({ id }) => id === pickedId) ?? list?.clients[0];

  const notice = (icon: string, title: string, message?: string, action?: ReactNode, role?: 'alert') => (
    <div role={role} className="flex flex-col items-center gap-1.5 px-4 py-14 text-center">
      <Icon icon={icon} className={`h-10 w-10 ${role ? DANGER : MUTED}`} aria-hidden="true" />
      <p className="m-0 text-[15px] font-semibold">{title}</p>
      {message && <p className={`m-0 max-w-sm text-sm ${MUTED}`}>{message}</p>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  );

  const content = () => {
    if (status === 'error') {
      return notice('solar:danger-circle-bold-duotone', "Mijozlarni yuklab bo'lmadi", 'Internet aloqasini tekshiring.', <button type="button" onClick={reload} className={SECONDARY}>Qayta urinish</button>, 'alert');
    }
    if (!list) return <div role="status" aria-label="Yuklanmoqda" className="flex justify-center py-16"><Icon icon="solar:refresh-bold-duotone" className={`h-7 w-7 animate-spin ${MUTED}`} /></div>;
    if (list.clients.length === 0) {
      return hasFilters
        ? notice('solar:magnifer-bold-duotone', 'Filtrga mos mijoz topilmadi', undefined, <button type="button" onClick={clearFilters} className={SECONDARY}>Filtrni tozalash</button>)
        : notice('solar:users-group-rounded-bold-duotone', "Hali mijoz yo'q", undefined, isAdmin && <button type="button" onClick={addClient} className={PRIMARY}>Birinchi mijozni qo'shish</button>);
    }
    return compact
      ? <ClientMobileList clients={list.clients} showMoney={isAdmin} />
      : <ClientTable clients={list.clients} showMoney={isAdmin} sortField={view.sortField} sortOrder={view.sortOrder} onSort={update} selectedId={hasPanel ? picked?.id ?? null : null} onPick={hasPanel ? setPickedId : open} />;
  };

  return (
    <div className={`mx-auto flex max-w-7xl flex-col gap-4 text-[#151A22] dark:text-gray-100 ${compact ? 'pb-10' : ''}`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="m-0 text-[26px] leading-8 font-bold tracking-tight">Mijozlar</h1>
        {isAdmin && (
          <button type="button" onClick={addClient} className={PRIMARY}>
            <Icon icon="solar:add-circle-bold-duotone" className="h-5 w-5" aria-hidden="true" />
            Yangi mijoz
          </button>
        )}
      </div>

      {isAdmin && summary && (
        <dl className={`${CARD} m-0 flex flex-wrap gap-x-12 gap-y-4`}>
          <Figure label="Qarzdorlar" value={`${summary.debtors} ta`} />
          <Figure label="Umumiy qarz" value={sums(summary, 'debt')} />
          <Figure label="Jami hisoblangan" value={sums(summary, 'deal')} />
        </dl>
      )}

      <div className="flex flex-col gap-2.5 lg:flex-row lg:flex-wrap">
        <div className="relative min-w-0 lg:min-w-60 lg:flex-1">
          <Icon icon="solar:magnifer-bold-duotone" className={`absolute top-1/2 left-3 h-5 w-5 -translate-y-1/2 ${MUTED}`} aria-hidden="true" />
          <input type="search" aria-label="Mijoz qidirish" placeholder="Nomi, STIR yoki telefon" value={search} onChange={(e) => setSearch(e.target.value)} className={`${FIELD} pl-10`} />
        </div>
        {isAdmin && (
          <div role="group" aria-label="Qarz bo'yicha" className="hide-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 md:mx-0 md:px-0">
            {DEBT_FILTERS.map(({ value, label }) => (
              <button key={value} type="button" aria-pressed={view.debt === value} onClick={() => update({ debt: value })} className={`${choice(view.debt === value)} shrink-0`}>{label}</button>
            ))}
          </div>
        )}
        <div className="flex gap-2.5">
          {compact && (
            <select
              aria-label="Tartib"
              value={`${view.sortField}-${view.sortOrder}`}
              onChange={(e) => { const [sortField, sortOrder] = e.target.value.split('-'); update({ sortField, sortOrder } as ClientSort); }}
              className={`${FIELD} min-w-0`}
            >
              {SORT_OPTIONS.filter(({ money }) => isAdmin || !money).map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
              {/* Keng ekranda teskari tartib tanlangan bo'lishi mumkin */}
              {!SORT_OPTIONS.some(({ value }) => value === `${view.sortField}-${view.sortOrder}`) && <option value={`${view.sortField}-${view.sortOrder}`}>Boshqa tartib</option>}
            </select>
          )}
          {owners.length > 0 && (
            <select aria-label="Mas'ul xodim" value={view.owner} onChange={(e) => update({ owner: e.target.value })} className={`${FIELD} min-w-0 lg:w-48`}>
              <option value="">Mas'ul xodim</option>
              <option value="none">Admin (biriktirilmagan)</option>
              {owners.map((owner) => <option key={owner.id} value={owner.id}>{owner.name}</option>)}
            </select>
          )}
          {hasFilters && <button type="button" onClick={clearFilters} className={`${SECONDARY} shrink-0`}>Tozalash</button>}
        </div>
      </div>

      {/* Yangi natija kelguncha eski qatorlar xira bo'lib turadi: sahifa sakramaydi, panel yo'qolmaydi */}
      <div aria-busy={status === 'loading'} className={`flex items-start gap-4 transition-opacity ${status === 'loading' && list ? 'opacity-60' : ''}`}>
        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <div className={compact ? '' : 'overflow-hidden rounded-2xl border border-[#E3E6EB] bg-white dark:border-gray-700 dark:bg-gray-800'}>{content()}</div>
          {status !== 'error' && list && list.total > 0 && <Pager page={view.page} limit={PAGE_SIZE} total={list.total} onPage={(page) => update({ page })} />}
        </div>
        {hasPanel && status !== 'error' && picked && <ClientPreview client={picked} isAdmin={isAdmin} />}
      </div>

      {isNew && (
        <ClientFormModal
          prefill={lead && { name: lead.companyName ?? '', phone: lead.phone ?? '', inn: lead.inn ?? '' }}
          onClose={close}
          onSaved={handleCreated}
        />
      )}
      {openId && <ClientWindow key={openId} clientId={Number(openId)} clientName={list?.clients.find(({ id }) => id === Number(openId))?.name} startEditing={Boolean(editPath)} onClose={close} onChanged={reload} />}
    </div>
  );
}

/** Valyutalar qo'shilmaydi; faqat noli yozilmaydi */
const sums = ({ usd, uzs }: Summary, key: 'debt' | 'deal'): string =>
  [usd[key] && formatAmount(usd[key], 'USD'), uzs[key] && formatAmount(uzs[key], 'UZS')].filter(Boolean).join(' va ') || "Yo'q";

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className={`text-[13px] ${MUTED}`}>{label}</dt>
      <dd className="m-0 text-lg leading-7 font-bold tabular-nums sm:text-xl">{value}</dd>
    </div>
  );
}
