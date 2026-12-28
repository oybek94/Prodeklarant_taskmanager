import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Icon } from '@iconify/react';
import toast from 'react-hot-toast';
import apiClient from '../lib/api';
import { confirmAction } from '../lib/confirmAction';
import { apiErrorMessage } from '../utils/apiErrorMessage';
import { useIsMobile } from '../utils/useIsMobile';
import LeadFormModal from '../components/leads/LeadFormModal';
import ImportLeadsModal from '../components/leads/ImportLeadsModal';
import LeadMobileList from '../components/leads/LeadMobileList';
import LeadPager from '../components/leads/LeadPager';
import LeadTable from '../components/leads/LeadTable';
import { REGIONS } from '../components/leads/leadOptions';
import type { Lead, LeadStage } from '../components/leads/leadStages';
import { DANGER, DANGER_BUTTON, FIELD, LINK, MUTED, PRIMARY, SECONDARY } from '../components/leads/leadUi';
import { NO_FILTERS, TABS, TEXT_FILTERS, filterParams, loadView, saveView, type LeadTab, type LeadView, type TextFilters } from '../components/leads/leadView';

/** Jadvalga joy yetadigan eng tor ekran; undan torida qo'ng'iroq tugmali ro'yxat */
const TABLE_MIN_WIDTH = 1024;
const DUE_PREVIEW = 5;
const TYPING_PAUSE_MS = 400;

interface LeadList { leads: Lead[]; total: number; due: Lead[]; dueTotal: number }
interface LeadCounts { total: number; due: number; byStage: Partial<Record<LeadStage, number>> }

export default function Leads() {
  const compact = useIsMobile(TABLE_MIN_WIDTH);
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [view, setView] = useState<LeadView>(() => loadView(searchParams.get('stage')));
  const [text, setText] = useState<TextFilters>(() => ({ search: view.search, country: view.country, partners: view.partners }));
  const [list, setList] = useState<LeadList | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [counts, setCounts] = useState<LeadCounts | null>(null);
  const [sellers, setSellers] = useState<{ id: number; name: string }[]>([]);
  const [selected, setSelected] = useState<number[]>([]);
  const [selecting, setSelecting] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [modal, setModal] = useState<'add' | 'import' | null>(null);
  const [reloads, setReloads] = useState(0);
  const activeTabRef = useRef<HTMLButtonElement>(null);
  // Tor ekranda "Barchasi": bugungi qo'ng'iroqlar tepada alohida, qolganlari pastda
  const split = compact && view.tab === 'ALL';

  /** Filtr yoki tartib o'zgarsa birinchi sahifadan boshlanadi */
  const update = (patch: Partial<LeadView>) => setView((prev) => ({ ...prev, page: 1, ...patch }));
  const reload = () => setReloads((n) => n + 1);

  // Havoladagi bosqich qo'llandi: manzilda qolsa, yangilaganda tanlangan tab yo'qolardi
  useEffect(() => { if (searchParams.has('stage')) setSearchParams({}, { replace: true }); }, [searchParams, setSearchParams]);
  useEffect(() => saveView(view), [view]);
  useEffect(() => { activeTabRef.current?.scrollIntoView?.({ block: 'nearest', inline: 'center' }); }, [view.tab]);

  useEffect(() => {
    apiClient.get('/workers', { params: { forDropdown: true } })
      .then(({ data }) => setSellers(data.filter((worker: { role: string }) => ['MANAGER', 'ADMIN', 'SELLER'].includes(worker.role))))
      .catch(() => { /* sotuvchi filtri ko'rsatilmaydi, ro'yxat ishlayveradi */ });
  }, []);

  useEffect(() => {
    if (TEXT_FILTERS.every((key) => text[key].trim() === view[key])) return;
    const timer = setTimeout(() => {
      setView((prev) => ({ ...prev, page: 1, search: text.search.trim(), country: text.country.trim(), partners: text.partners.trim() }));
    }, TYPING_PAUSE_MS);
    return () => clearTimeout(timer);
  }, [text, view]);

  useEffect(() => {
    let stale = false;
    const load = async () => {
      setStatus('loading');
      setSelected([]);
      const { tab, page, limit, sortField, sortOrder } = view;
      const base = { ...filterParams(view), page, limit, ...(sortField ? { sortField, sortOrder } : {}) };
      const scope = split ? { reminder: 'rest' } : tab === 'DUE' ? { reminder: 'due' } : tab === 'ALL' ? {} : { stage: tab };
      try {
        const [main, due] = await Promise.all([
          apiClient.get('/leads', { params: { ...base, ...scope } }),
          split && page === 1 ? apiClient.get('/leads', { params: { ...filterParams(view), reminder: 'due', limit: DUE_PREVIEW } }) : null,
        ]);
        if (stale) return;
        const { data: leads, total } = main.data as { data: Lead[]; total: number };
        // Oxirgi sahifadagi lidlar o'chirilgan: bo'sh sahifada qolib ketmaydi
        if (leads.length === 0 && total > 0 && page > 1) {
          setView((prev) => ({ ...prev, page: Math.ceil(total / limit) }));
          return;
        }
        setList({ leads, total, due: due?.data.data ?? [], dueTotal: due?.data.total ?? 0 });
        setStatus('ready');
      } catch {
        if (!stale) setStatus('error');
      }
    };
    void load();
    return () => { stale = true; };
  }, [view, split, reloads]);

  const filterKey = JSON.stringify(filterParams(view));
  useEffect(() => {
    let stale = false;
    apiClient.get('/leads/counts', { params: JSON.parse(filterKey) })
      .then(({ data }) => { if (!stale) setCounts(data); })
      .catch(() => { if (!stale) setCounts(null); });
    return () => { stale = true; };
  }, [filterKey, reloads]);

  const clearFilters = () => {
    setText({ search: '', country: '', partners: '' });
    update(NO_FILTERS);
  };

  const handleBulkDelete = async () => {
    if (!(await confirmAction({ title: `${selected.length} ta lid o'chirilsinmi?`, message: "Ularni qayta tiklab bo'lmaydi.", confirmLabel: "O'chirish" }))) return;
    try {
      await apiClient.post('/leads/bulk-delete', { ids: selected });
      toast.success("Tanlangan lidlar o'chirildi");
      setSelecting(false);
      reload();
    } catch (err) {
      toast.error(apiErrorMessage(err, "Lidlar o'chirilmadi"));
    }
  };

  const countOf = (tab: LeadTab) => (!counts ? null : tab === 'ALL' ? counts.total : tab === 'DUE' ? counts.due : counts.byStage[tab] ?? 0);
  const panelFilters = [view.region, view.volume, view.seller, text.country, text.partners].filter(Boolean).length;
  const hasFilters = panelFilters > 0 || text.search !== '';
  const isEmpty = list !== null && list.leads.length === 0 && list.due.length === 0;

  const mobileList = (leads: Lead[]) => (
    <LeadMobileList
      leads={leads}
      selected={selecting ? selected : null}
      onSelect={(id, checked) => setSelected((prev) => (checked ? [...prev, id] : prev.filter((other) => other !== id)))}
      onOpen={(id) => navigate(`/leads/${id}`)}
    />
  );

  const notice = (icon: string, title: string, message: string | null, actions?: React.ReactNode, role?: 'alert') => (
    <div role={role} className="flex flex-col items-center gap-1.5 px-4 py-14 text-center">
      <Icon icon={icon} className={`h-10 w-10 ${role ? DANGER : MUTED}`} aria-hidden="true" />
      <p className="m-0 text-[15px] font-semibold">{title}</p>
      {message && <p className={`m-0 max-w-sm text-sm ${MUTED}`}>{message}</p>}
      {actions && <div className="mt-3 flex flex-wrap justify-center gap-2.5">{actions}</div>}
    </div>
  );
  const emptyNotice = () => {
    if (hasFilters) {
      return notice('solar:magnifer-bold-duotone', 'Filtrga mos lid topilmadi', null, <button type="button" onClick={clearFilters} className={SECONDARY}>Filtrni tozalash</button>);
    }
    if (view.tab === 'DUE') return notice('solar:check-circle-bold-duotone', "Bugun qo'ng'iroq qilinadigan lid yo'q", "Qo'ng'iroq vaqti lid ichida belgilanadi.");
    if (view.tab !== 'ALL') return notice('solar:inbox-bold-duotone', "Bu bosqichda lid yo'q", null);
    return notice('solar:inbox-bold-duotone', "Hali lid yo'q", "Birinchisini qo'shing yoki tayyor ro'yxatni Excel'dan oling.", (
      <>
        <button type="button" onClick={() => setModal('import')} className={SECONDARY}>Excel'dan import</button>
        <button type="button" onClick={() => setModal('add')} className={PRIMARY}>Birinchi lidni qo'shish</button>
      </>
    ));
  };

  const content = () => {
    if (status === 'error') {
      return notice('solar:danger-circle-bold-duotone', "Lidlarni yuklab bo'lmadi", 'Internet aloqasini tekshiring.', <button type="button" onClick={reload} className={SECONDARY}>Qayta urinish</button>, 'alert');
    }
    if (!list) {
      return <div role="status" aria-label="Yuklanmoqda" className="flex justify-center py-16"><Icon icon="solar:refresh-bold-duotone" className={`h-7 w-7 animate-spin ${MUTED}`} /></div>;
    }
    if (isEmpty) return emptyNotice();
    if (!compact) {
      return (
        <>
          <LeadTable
            leads={list.leads}
            selected={selected}
            onSelect={setSelected}
            sortField={view.sortField}
            sortOrder={view.sortOrder}
            onSort={update}
            showShipments={view.tab === 'CLOSED_WON'}
          />
          <div className="border-t border-[#E3E6EB] px-4 py-3 dark:border-gray-700">
            <LeadPager page={view.page} limit={view.limit} total={list.total} onPage={(page) => update({ page })} onLimit={(limit) => update({ limit })} />
          </div>
        </>
      );
    }
    return (
      <>
        {list.due.length > 0 && (
          <section className="flex flex-col gap-2.5">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="m-0 text-[15px] font-bold">Bugun qo'ng'iroq qilish kerak</h2>
              <span className={`text-[13px] ${MUTED}`}>{list.dueTotal} ta</span>
            </div>
            {mobileList(list.due)}
            {list.dueTotal > list.due.length && <button type="button" onClick={() => update({ tab: 'DUE' })} className={SECONDARY}>Hammasini ko'rish ({list.dueTotal})</button>}
          </section>
        )}
        {list.leads.length > 0 && (
          <section className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="m-0 text-[15px] font-bold">{list.due.length > 0 ? 'Qolgan lidlar' : TABS.find((tab) => tab.key === view.tab)?.label} <span className={`text-[13px] font-normal ${MUTED}`}>{list.total} ta</span></h2>
              <div className="flex items-center gap-3">
                {selecting && selected.length > 0 && <button type="button" onClick={handleBulkDelete} className={`h-11 text-sm font-semibold ${DANGER}`}>O'chirish ({selected.length})</button>}
                <button type="button" onClick={() => { setSelecting((v) => !v); setSelected([]); }} className={`h-11 text-sm font-semibold ${LINK}`}>{selecting ? 'Bekor qilish' : 'Tanlash'}</button>
              </div>
            </div>
            {mobileList(list.leads)}
          </section>
        )}
        {list.total > view.limit && <LeadPager page={view.page} limit={view.limit} total={list.total} onPage={(page) => update({ page })} />}
      </>
    );
  };

  return (
    <div className={`flex flex-col gap-4 text-[#151A22] dark:text-gray-100 ${compact ? 'pb-10' : ''}`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="m-0 text-[26px] leading-8 font-bold tracking-tight">Lidlar</h1>
        <div className="flex items-center gap-2">
          {!compact && selected.length > 0 && (
            <button type="button" onClick={handleBulkDelete} className={DANGER_BUTTON}>
              <Icon icon="solar:trash-bin-trash-bold-duotone" className="w-4 h-4" aria-hidden="true" />
              {selected.length} tani o'chirish
            </button>
          )}
          <button type="button" aria-label="Excel'dan import" onClick={() => setModal('import')} className={`${SECONDARY} max-sm:w-11 max-sm:px-0!`}>
            <Icon icon="solar:upload-bold-duotone" className="w-5 h-5" aria-hidden="true" />
            <span className="max-sm:hidden">Excel'dan import</span>
          </button>
          <button type="button" onClick={() => setModal('add')} className={PRIMARY}>
            <Icon icon="solar:add-circle-bold-duotone" className="w-5 h-5" aria-hidden="true" />
            Yangi lid
          </button>
        </div>
      </div>

      <div className="flex flex-col gap-2.5 lg:flex-row lg:flex-wrap">
        <div className="flex gap-2.5 lg:min-w-60 lg:flex-1">
          <div className="relative flex-1 min-w-0">
            <Icon icon="solar:magnifer-bold-duotone" className={`absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 ${MUTED}`} aria-hidden="true" />
            <input type="search" aria-label="Lid qidirish" placeholder="Firma, STIR yoki telefon" value={text.search} onChange={(e) => setText((prev) => ({ ...prev, search: e.target.value }))} className={`${FIELD} pl-10`} />
          </div>
          {compact && (
            <button type="button" aria-expanded={showFilters} aria-label={panelFilters > 0 ? `Filtrlar: ${panelFilters} ta tanlangan` : 'Filtrlar'} onClick={() => setShowFilters((v) => !v)} className={`${SECONDARY} relative w-11 px-0! shrink-0`}>
              <Icon icon="solar:tuning-bold-duotone" className="w-6 h-6" aria-hidden="true" />
              {panelFilters > 0 && <span className="absolute -top-1.5 -right-1.5 min-w-5 h-5 px-1 rounded-full bg-[#004E98] dark:bg-[#1D6DBB] text-[#FFFFFF] text-xs font-bold flex items-center justify-center">{panelFilters}</span>}
            </button>
          )}
        </div>
        {(!compact || showFilters) && (
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:flex">
            <select aria-label="Viloyat" value={view.region} onChange={(e) => update({ region: e.target.value })} className={`${FIELD} lg:w-34`}>
              <option value="">Viloyat</option>
              {REGIONS.map((region) => <option key={region} value={region}>{region}</option>)}
            </select>
            <select aria-label="Eksport hajmi" value={view.volume} onChange={(e) => update({ volume: e.target.value })} className={`${FIELD} lg:w-36`}>
              <option value="">Eksport hajmi</option>
              <option value="low">10 dan kam</option>
              <option value="medium">10 dan 30 gacha</option>
              <option value="high">30 dan ko'p</option>
            </select>
            {sellers.length > 0 && (
              <select aria-label="Sotuvchi" value={view.seller} onChange={(e) => update({ seller: e.target.value })} className={`${FIELD} lg:w-36`}>
                <option value="">Sotuvchi</option>
                <option value="none">Biriktirilmagan</option>
                {sellers.map((seller) => <option key={seller.id} value={seller.id}>{seller.name}</option>)}
              </select>
            )}
            <input type="text" aria-label="Eksport davlati" placeholder="Eksport davlati" value={text.country} onChange={(e) => setText((prev) => ({ ...prev, country: e.target.value }))} className={`${FIELD} lg:w-34`} />
            <input type="text" aria-label="Hamkorlar" placeholder="Hamkorlar" value={text.partners} onChange={(e) => setText((prev) => ({ ...prev, partners: e.target.value }))} className={`${FIELD} lg:w-32`} />
            {hasFilters && <button type="button" onClick={clearFilters} className={SECONDARY}>Tozalash</button>}
          </div>
        )}
      </div>

      <div role="group" aria-label="Bosqichlar" className="flex gap-2 -mx-4 px-4 md:mx-0 md:px-0 overflow-x-auto lg:flex-wrap hide-scrollbar shrink-0">
        {TABS.map((tab) => {
          const active = view.tab === tab.key;
          const count = countOf(tab.key);
          // Bugun qo'ng'iroq bor: boshqa tablardan ajralib turadi
          const waiting = tab.key === 'DUE' && !active && count !== null && count > 0;
          return (
            <button
              key={tab.key}
              ref={active ? activeTabRef : undefined}
              type="button"
              aria-pressed={active}
              onClick={() => update({ tab: tab.key })}
              className={`inline-flex items-center gap-2 h-11 lg:h-10 px-3.5 shrink-0 whitespace-nowrap rounded-xl text-sm font-semibold border transition-colors ${active
                ? 'border-[#004E98] bg-[#004E98] text-[#FFFFFF] dark:border-[#1D6DBB] dark:bg-[#1D6DBB]'
                : 'border-[#D5D9E0] dark:border-gray-700 bg-white dark:bg-gray-800 hover:bg-[#F4F6F9] dark:hover:bg-gray-700'}`}
            >
              {tab.label}
              {count !== null && (
                <span className={waiting
                  ? 'min-w-5 rounded-full bg-[#004E98] px-1.5 text-center text-xs leading-5 text-[#FFFFFF] tabular-nums dark:bg-[#1D6DBB]'
                  : `text-[13px] font-normal tabular-nums ${active ? '' : MUTED}`}
                >
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Yangi natija kelguncha eski qatorlar xira bo'lib turadi: sahifa sakramaydi */}
      <div
        aria-busy={status === 'loading'}
        className={`transition-opacity ${status === 'loading' && list ? 'opacity-60' : ''} ${compact ? 'flex flex-col gap-4' : 'rounded-2xl border border-[#E3E6EB] bg-white dark:border-gray-700 dark:bg-gray-800 overflow-hidden'}`}
      >
        {content()}
      </div>

      {modal === 'add' && <LeadFormModal onClose={() => setModal(null)} onSaved={reload} />}
      {modal === 'import' && <ImportLeadsModal onClose={() => setModal(null)} onImported={reload} />}
    </div>
  );
}
