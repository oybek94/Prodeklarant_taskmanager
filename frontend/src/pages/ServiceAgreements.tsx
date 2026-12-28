import { useEffect, useState, type ReactNode } from 'react';
import { Icon } from '@iconify/react';
import toast from 'react-hot-toast';
import { Link } from 'react-router-dom';
import Pager from '../components/common/Pager';
import { DANGER, FIELD, MUTED, PRIMARY, SECONDARY, choice } from '../components/common/ui';
import { AgreementMobileList, AgreementTable } from '../features/serviceAgreement/AgreementList';
import { STATUS_FILTERS, loadView, saveView, type AgreementView } from '../features/serviceAgreement/agreementView';
import { deleteAgreement, getCurrentBhm, listAgreementSummaries } from '../features/serviceAgreement/api';
import { downloadSavedAgreementPdf } from '../features/serviceAgreement/downloadAgreementPdf';
import type { AgreementSummary, AgreementSummaryListResponse } from '../features/serviceAgreement/types';
import { confirmAction } from '../lib/confirmAction';
import { apiErrorMessage } from '../utils/apiErrorMessage';
import { useIsMobile } from '../utils/useIsMobile';

/** Jadvalga joy yetadigan eng tor ekran */
const TABLE_MIN_WIDTH = 1024;
const PAGE_SIZE = 50;
const TYPING_PAUSE_MS = 300;

export default function ServiceAgreements() {
  const compact = useIsMobile(TABLE_MIN_WIDTH);
  const [view, setView] = useState<AgreementView>(loadView);
  const [search, setSearch] = useState(view.search);
  const [list, setList] = useState<AgreementSummaryListResponse | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [bhmUzs, setBhmUzs] = useState(0);
  const [pdfId, setPdfId] = useState<number | null>(null);
  const [reloads, setReloads] = useState(0);
  const reload = () => setReloads((n) => n + 1);
  /** Filtr o'zgarsa birinchi sahifadan boshlanadi */
  const update = (patch: Partial<AgreementView>) => setView((prev) => ({ ...prev, page: 1, ...patch }));

  useEffect(() => saveView(view), [view]);
  useEffect(() => { void getCurrentBhm().then(setBhmUzs); }, []);

  useEffect(() => {
    if (search.trim() === view.search) return;
    const timer = setTimeout(() => setView((prev) => ({ ...prev, page: 1, search: search.trim() })), TYPING_PAUSE_MS);
    return () => clearTimeout(timer);
  }, [search, view.search]);

  useEffect(() => {
    let stale = false;
    setStatus('loading');
    listAgreementSummaries({ q: view.search, status: view.status, page: view.page, limit: PAGE_SIZE })
      .then((next) => {
        if (stale) return;
        // Oxirgi sahifadagi qoralama o'chirilgan: bo'sh sahifada qolib ketmaydi
        if (next.items.length === 0 && next.total > 0 && view.page > 1) {
          setView((prev) => ({ ...prev, page: Math.ceil(next.total / PAGE_SIZE) }));
          return;
        }
        setList(next);
        setStatus('ready');
      })
      .catch(() => { if (!stale) setStatus('error'); });
    return () => { stale = true; };
  }, [view, reloads]);

  const downloadPdf = async ({ id }: AgreementSummary) => {
    setPdfId(id);
    try {
      await downloadSavedAgreementPdf(id, bhmUzs);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'PDF yuklab olinmadi'));
    } finally {
      setPdfId(null);
    }
  };

  const remove = async ({ id, agreementNumber, customerName }: AgreementSummary) => {
    if (!(await confirmAction({
      title: `№ ${agreementNumber} qoralamasi o'chirilsinmi?`,
      message: `«${customerName}» bilan tayyorlangan bu qoralama butunlay o'chadi, uni tiklab bo'lmaydi.`,
      confirmLabel: "O'chirish",
    }))) return;
    try {
      await deleteAgreement(id);
      toast.success("Qoralama o'chirildi");
    } catch (error) {
      toast.error(apiErrorMessage(error, "Qoralama o'chirilmadi"));
    }
    reload();
  };

  const hasFilters = Boolean(search || view.status);
  const clearFilters = () => {
    setSearch('');
    update({ search: '', status: '' });
  };

  const notice = (icon: string, title: string, action: ReactNode, message?: string) => (
    <div role={message ? 'alert' : undefined} className="flex flex-col items-center gap-1.5 px-4 py-14 text-center">
      <Icon icon={icon} className={`h-10 w-10 ${message ? DANGER : MUTED}`} aria-hidden="true" />
      <p className="m-0 text-[15px] font-semibold">{title}</p>
      {message && <p className={`m-0 max-w-sm text-sm ${MUTED}`}>{message}</p>}
      <div className="mt-3">{action}</div>
    </div>
  );

  const content = () => {
    if (status === 'error') {
      return notice('solar:danger-circle-bold-duotone', "Shartnomalarni yuklab bo'lmadi", <button type="button" onClick={reload} className={SECONDARY}>Qayta urinish</button>, 'Internet aloqasini tekshiring.');
    }
    if (!list) return <div role="status" aria-label="Yuklanmoqda" className="flex justify-center py-16"><Icon icon="solar:refresh-bold-duotone" className={`h-7 w-7 animate-spin ${MUTED}`} /></div>;
    if (list.items.length === 0) {
      return hasFilters
        ? notice('solar:magnifer-bold-duotone', 'Filtrga mos shartnoma topilmadi', <button type="button" onClick={clearFilters} className={SECONDARY}>Filtrni tozalash</button>)
        : notice('solar:document-add-bold-duotone', "Hali shartnoma yo'q", <Link to="/shartnomalar/yangi" className={PRIMARY}>Birinchi shartnomani tuzish</Link>);
    }
    const props = { items: list.items, bhmUzs, pdfId, onPdf: downloadPdf, onDelete: remove };
    return compact ? <AgreementMobileList {...props} /> : <AgreementTable {...props} />;
  };

  const counts = list?.counts;
  const countOf = (value: AgreementView['status']) => counts && (value ? counts[value] : counts.ACTIVE + counts.DRAFT + counts.TERMINATED);

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-4 text-[#151A22] dark:text-gray-100">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="m-0 text-[26px] leading-8 font-bold tracking-tight">Shartnomalar</h1>
        <Link to="/shartnomalar/yangi" className={PRIMARY}>
          <Icon icon="solar:add-circle-bold-duotone" className="h-5 w-5" aria-hidden="true" />
          Yangi shartnoma
        </Link>
      </div>

      <div className="flex flex-col gap-2.5 lg:flex-row">
        <div className="relative min-w-0 lg:flex-1">
          <Icon icon="solar:magnifer-bold-duotone" className={`absolute top-1/2 left-3 h-5 w-5 -translate-y-1/2 ${MUTED}`} aria-hidden="true" />
          <input type="search" aria-label="Shartnoma qidirish" placeholder="Korxona, STIR yoki shartnoma raqami" value={search} onChange={(e) => setSearch(e.target.value)} className={`${FIELD} pl-10`} />
        </div>
        {/* Sonlar qidiruvga mos shartnomalarniki */}
        <div role="group" aria-label="Holati bo'yicha" className="hide-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 md:mx-0 md:px-0">
          {STATUS_FILTERS.map(({ value, label }) => (
            <button key={value} type="button" aria-pressed={view.status === value} onClick={() => update({ status: value })} className={`${choice(view.status === value)} shrink-0`}>
              {label}
              {counts && <span className="font-normal tabular-nums">{countOf(value)}</span>}
            </button>
          ))}
        </div>
      </div>

      {/* Yangi natija kelguncha eski qatorlar xira bo'lib turadi: sahifa sakramaydi */}
      <div aria-busy={status === 'loading'} className={`flex flex-col gap-3 transition-opacity ${status === 'loading' && list ? 'opacity-60' : ''}`}>
        <div className={compact && status !== 'error' && list?.items.length ? '' : 'overflow-hidden rounded-2xl border border-[#E3E6EB] bg-white dark:border-gray-700 dark:bg-gray-800'}>{content()}</div>
        {status !== 'error' && list && list.total > PAGE_SIZE && <Pager page={view.page} limit={PAGE_SIZE} total={list.total} onPage={(page) => update({ page })} />}
      </div>
    </div>
  );
}
