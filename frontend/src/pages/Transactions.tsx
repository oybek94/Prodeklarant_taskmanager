import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Icon } from '@iconify/react';
import toast from 'react-hot-toast';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import Pager from '../components/common/Pager';
import { DANGER, MUTED, PRIMARY, SECONDARY } from '../components/common/ui';
import { formatSom, recordName, typeLabel } from '../components/transactions/format';
import { canEditTransaction } from '../components/transactions/formHelpers';
import MonthSummary from '../components/transactions/MonthSummary';
import TransactionFilters from '../components/transactions/TransactionFilters';
import { TransactionMobileList, TransactionTable } from '../components/transactions/TransactionList';
import { EMPTY_VIEW, PAGE_SIZE, listParams, loadView, panelFilterCount, saveView, type TransactionView } from '../components/transactions/transactionView';
import TransactionWindow, { EditTransactionWindow } from '../components/transactions/TransactionWindow';
import type { Totals, Transaction, TransactionPage } from '../components/transactions/types';
import { useWorkers } from '../components/transactions/useWorkers';
import { useAuth } from '../contexts/AuthContext';
import apiClient from '../lib/api';
import { confirmAction } from '../lib/confirmAction';
import { apiErrorMessage } from '../utils/apiErrorMessage';
import { useIsMobile } from '../utils/useIsMobile';

/** Jadvalga joy yetadigan eng tor ekran */
const TABLE_MIN_WIDTH = 1024;
const TYPING_PAUSE_MS = 300;

/** O'chirilgach pul qayerga qaytishi */
const deleteConsequence = (t: Transaction): string => {
  if (t.type === 'INCOME') return !t.client ? '' : ' Mijozning qarzi shu summaga oshadi.';
  if (t.type !== 'SALARY') return '';
  return t.salarySource === 'CLIENT_BONUS' || t.salarySource === 'MEDAL_BONUS'
    ? " Summa xodimning bonus qoldig'iga qaytadi."
    : ' Xodimga berilmagan ish haqi shu summaga oshadi.';
};

export default function Transactions() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';
  const userId = user?.id ?? 0;
  const compact = useIsMobile(TABLE_MIN_WIDTH);
  const navigate = useNavigate();
  const { pathname, state } = useLocation() as { pathname: string; state: { fromList?: boolean } | null };
  const isNew = pathname === '/transactions/new';
  const editId = Number(/^\/transactions\/(\d+)\/edit\/?$/.exec(pathname)?.[1] ?? 0);

  const [view, setView] = useState<TransactionView>(loadView);
  const [search, setSearch] = useState(view.search);
  const [list, setList] = useState<TransactionPage | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [version, setVersion] = useState(0);
  const workers = useWorkers(isAdmin);
  const reload = () => setVersion((n) => n + 1);
  /** Filtr o'zgarsa birinchi sahifadan boshlanadi */
  const update = (patch: Partial<TransactionView>) => setView((prev) => ({ ...prev, page: 1, ...patch }));

  useEffect(() => saveView(view), [view]);

  useEffect(() => {
    if (search.trim() === view.search) return;
    const timer = setTimeout(() => setView((prev) => ({ ...prev, page: 1, search: search.trim() })), TYPING_PAUSE_MS);
    return () => clearTimeout(timer);
  }, [search, view.search]);

  useEffect(() => {
    let stale = false;
    setStatus('loading');
    apiClient.get<TransactionPage>('/transactions', { params: listParams(view) })
      .then(({ data }) => {
        if (stale) return;
        // Oxirgi sahifadagi yozuv o'chirilgan: bo'sh sahifada qolib ketmaydi
        if (data.data.length === 0 && data.total > 0 && view.page > 1) {
          setView((prev) => ({ ...prev, page: Math.ceil(data.total / PAGE_SIZE) }));
          return;
        }
        setList(data);
        setStatus('ready');
      })
      .catch(() => { if (!stale) setStatus('error'); });
    return () => { stale = true; };
  }, [view, version]);

  const canEdit = useCallback((t: Transaction) => canEditTransaction(t, isAdmin), [isAdmin]);
  // Server ham shuni tekshiradi: xodim faqat bugun qo'shgan yozuvini o'chiradi
  const canDelete = useCallback((t: Transaction) => isAdmin
    || (t.type === 'SALARY' && t.worker?.id === userId && Boolean(t.createdAt) && new Date(t.createdAt!) >= new Date(new Date().setHours(0, 0, 0, 0))), [isAdmin, userId]);

  // Xodim yozuvni tahrirlamaydi
  if (editId && !isAdmin) return <Navigate to="/transactions" replace />;

  const close = () => (state?.fromList ? navigate(-1) : navigate('/transactions', { replace: true }));
  const add = () => navigate('/transactions/new', { state: { fromList: true } });
  const handleSaved = () => {
    close();
    // Yangi yozuv birinchi sahifada chiqadi
    if (isNew) update({});
    reload();
  };

  const remove = async (t: Transaction) => {
    if (!(await confirmAction({
      title: `${typeLabel(t)} o'chirilsinmi?`,
      message: `${recordName(t)}\nYozuv butunlay o'chadi, uni tiklab bo'lmaydi.${isAdmin ? deleteConsequence(t) : ''}`,
      confirmLabel: "O'chirish",
    }))) return;
    setDeletingId(t.id);
    try {
      await apiClient.delete(`/transactions/${t.id}`);
      toast.success("Yozuv o'chirildi");
    } catch (error) {
      toast.error(apiErrorMessage(error, "Yozuv o'chirilmadi"));
    } finally {
      setDeletingId(null);
    }
    reload();
  };

  const hasFilters = Boolean(search || view.type || panelFilterCount(view));
  const clearFilters = () => {
    setSearch('');
    setView(EMPTY_VIEW);
  };

  const notice = (icon: string, title: string, action: ReactNode, message?: string) => (
    <div role={message ? 'alert' : undefined} className="flex flex-col items-center gap-1.5 px-4 py-14 text-center">
      <Icon icon={icon} className={`h-10 w-10 ${message ? DANGER : MUTED}`} aria-hidden="true" />
      <p className="m-0 text-[15px] font-semibold">{title}</p>
      {message && <p className={`m-0 max-w-sm text-sm ${MUTED}`}>{message}</p>}
      <div className="mt-3">{action}</div>
    </div>
  );

  // Xodimda ustunlarning ko'pi bir xil qiymat bo'lardi, shuning uchun keng ekranda ham ro'yxat
  const asTable = isAdmin && !compact;
  const content = () => {
    if (status === 'error') {
      return notice('solar:danger-circle-bold-duotone', "Yozuvlarni yuklab bo'lmadi", <button type="button" onClick={reload} className={SECONDARY}>Qayta urinish</button>, 'Internet aloqasini tekshiring.');
    }
    if (!list) return <div role="status" aria-label="Yuklanmoqda" className="flex justify-center py-16"><Icon icon="solar:refresh-bold-duotone" className={`h-7 w-7 animate-spin ${MUTED}`} /></div>;
    if (list.data.length === 0) {
      return hasFilters
        ? notice('solar:magnifer-bold-duotone', 'Filtrga mos yozuv topilmadi', <button type="button" onClick={clearFilters} className={SECONDARY}>Filtrni tozalash</button>)
        : notice('solar:bill-list-bold-duotone', "Hali yozuv yo'q", <button type="button" onClick={add} className={PRIMARY}>{isAdmin ? "Birinchi yozuvni qo'shish" : 'Olgan pulni yozish'}</button>);
    }
    const props = { items: list.data, days: list.days, canEdit, canDelete, deletingId, onDelete: remove };
    return asTable ? <TransactionTable {...props} /> : <TransactionMobileList {...props} own={!isAdmin} />;
  };
  const framed = asTable || status === 'error' || !list?.data.length;

  return (
    <div className={`mx-auto flex w-full flex-col gap-4 text-[#151A22] dark:text-gray-100 ${isAdmin ? 'max-w-7xl' : 'max-w-3xl'}`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="m-0 text-[26px] leading-8 font-bold tracking-tight">Tranzaksiyalar</h1>
        <button type="button" onClick={add} className={PRIMARY}>
          <Icon icon="solar:add-circle-bold-duotone" className="h-5 w-5" aria-hidden="true" />
          Qo'shish
        </button>
        {!isAdmin && <p className={`m-0 w-full text-sm ${MUTED}`}>Olgan pullaringiz tarixi. Xato yozuvni faqat qo'shgan kuningiz o'chira olasiz.</p>}
      </div>

      {isAdmin && <MonthSummary version={version} />}
      <TransactionFilters view={view} search={search} onSearch={setSearch} onChange={update} isAdmin={isAdmin} workers={workers} compact={compact} />

      {/* Yangi natija kelguncha eski qatorlar xira bo'lib turadi: sahifa sakramaydi */}
      <div aria-busy={status === 'loading'} className={`flex flex-col gap-3 transition-opacity ${status === 'loading' && list ? 'opacity-60' : ''}`}>
        {hasFilters && status !== 'error' && list && list.total > 0 && <FilterTotals total={list.total} totals={list.totals} own={!isAdmin} onClear={clearFilters} />}
        <div className={framed ? 'overflow-hidden rounded-2xl border border-[#E3E6EB] bg-white dark:border-gray-700 dark:bg-gray-800' : ''}>{content()}</div>
        {status !== 'error' && list && list.total > PAGE_SIZE && <Pager page={view.page} limit={PAGE_SIZE} total={list.total} onPage={(page) => update({ page })} />}
      </div>

      {isNew && <TransactionWindow isAdmin={isAdmin} userId={userId} workers={workers} onClose={close} onSaved={handleSaved} />}
      {editId > 0 && <EditTransactionWindow key={editId} id={editId} isAdmin={isAdmin} userId={userId} workers={workers} onClose={close} onSaved={handleSaved} />}
    </div>
  );
}

/** Filtrga mos hamma yozuv jami, faqat shu sahifaniki emas */
function FilterTotals({ total, totals: { income, expense, salary, skipped }, own, onClear }: { total: number; totals: Totals; own: boolean; onClear: () => void }) {
  const net = income - expense - salary;
  const parts = [
    income > 0 && ['Kirim', `+${formatSom(income)}`],
    expense > 0 && ['Chiqim', `−${formatSom(expense)}`],
    salary > 0 && [own ? 'Olingan' : 'Ish haqi', `${own ? '' : '−'}${formatSom(salary)}`],
    income > 0 && expense + salary > 0 && ['Farqi', `${net < 0 ? '−' : ''}${formatSom(Math.abs(net))}`],
  ].filter((part): part is string[] => Boolean(part));
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1">
      <p role="status" className="m-0 flex flex-wrap gap-x-5 gap-y-1 text-sm">
        <span className={MUTED}>{total} ta yozuv</span>
        {parts.map(([label, sum]) => <span key={label} className="whitespace-nowrap"><span className={MUTED}>{label} </span><span className="font-bold tabular-nums">{sum} so'm</span></span>)}
        {skipped > 0 && <span className={MUTED}>Kursi noma'lum {skipped} ta dollar yozuvi jamiga kirmadi</span>}
      </p>
      <button type="button" onClick={onClear} className={SECONDARY}>Filtrni tozalash</button>
    </div>
  );
}
