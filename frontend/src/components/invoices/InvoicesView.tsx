import React from 'react';
import { Icon } from '@iconify/react';
import { Link, useNavigate } from 'react-router-dom';
import CurrencyDisplay from '../../components/CurrencyDisplay';
import { CopyIconButton } from '../../components/CopyIconButton';
import { TableSkeleton } from '../../components/common/Skeleton';
import { StatusPill, StageProgress } from './helpers';
import { formatDateOnly } from '../../utils/dateFormatting';
import { useElementWidth } from '../../hooks/useElementWidth';
import { SECONDARY } from '../common/ui';
import type { Invoice } from './types';

interface InvoicesViewProps {
  invoices: Invoice[];
  loading: boolean;
  /** Oxirgi yuklash o'xshamagan bo'lsa sababi */
  loadError: string | null;
  onRetry: () => void;
  totalCount: number;
  hasActiveFilters: boolean;
  /** Sana oralig'i teskari: hech narsa topilmasligining sababi shu */
  datesReversed: boolean;
  onClearFilters: () => void;
  isMobile: boolean;
  canEdit: boolean;
  duplicatingInvoiceId: number | null;
  handleDuplicateInvoice: (invoice: Invoice) => void;
  setShowTaskModalId: (id: number) => void;
  setShowClientModalId: (id: number) => void;
  setShowContractModalId: (id: number | null) => void;
  setInvoiceToDelete: (invoice: Invoice) => void;
  setShowDeleteConfirmModal: (val: boolean) => void;

  currentPage: number;
  totalPagesServer: number;
  startItem: number;
  endItem: number;
  onPage: (page: number) => void;
}

const FONT = "font-['Onest',system-ui,sans-serif]";
const MONO = "font-['JetBrains_Mono',ui-monospace,monospace]";

// Jadval noutbukka (1366–1536 px) sig'maganda "Filial" sana yoniga, "Avto" izoh ustiga ko'chadi.
// O'lchov — oynaniki emas, jadval konteynerniki: yon menyu ochiq-yopiqligi ham hisobga olinadi
const WIDE = 'hidden @min-[1360px]:table-cell';
const NARROW = '@min-[1360px]:hidden';
// Undan ham tor joyda holat bosqich ustuniga ko'chadi, planshetda esa jadval o'rniga kartalar chiqadi:
// aks holda summa, holat va amallar jadval chetidan chiqib, ko'rinmay qolardi
const COMPACT_BELOW = 1180;
const CARDS_BELOW = 960;
// Tor joyda mijoz ustuni qolgan bo'sh joyni oladi va o'zi qisqaradi: katta summa amallarni chetga surib yubormaydi
const CLIENT_CELL = '@max-[1360px]:w-full @max-[1360px]:min-w-[150px] @max-[1360px]:max-w-0 @max-[1360px]:truncate';
const TH = 'px-3 py-3 text-left text-xs font-semibold text-[#5B6472] dark:text-gray-400 uppercase tracking-[0.04em] bg-[#FAFBFC] dark:bg-gray-800/60 border-b border-[#E3E6EB] dark:border-gray-700 whitespace-nowrap';

// Sahifa raqamlari: 1 … (joriy-1) joriy (joriy+1) … oxirgi
const buildPageList = (current: number, total: number): (number | 'gap')[] => {
  if (total <= 5) return Array.from({ length: total }, (_, i) => i + 1);
  const pages = new Set<number>([1, total, current - 1, current, current + 1]);
  const sorted = [...pages].filter((p) => p >= 1 && p <= total).sort((a, b) => a - b);
  const out: (number | 'gap')[] = [];
  sorted.forEach((p, i) => {
    if (i > 0 && p - sorted[i - 1] > 1) out.push('gap');
    out.push(p);
  });
  return out;
};

const hasSelectedText = (element: HTMLElement): boolean => {
  const selection = window.getSelection();
  return Boolean(selection?.toString().trim()) && (element.contains(selection!.anchorNode) || element.contains(selection!.focusNode));
};

export const InvoicesView: React.FC<InvoicesViewProps> = ({
  invoices,
  loading,
  loadError,
  onRetry,
  totalCount,
  hasActiveFilters,
  datesReversed,
  onClearFilters,
  isMobile,
  canEdit,
  duplicatingInvoiceId,
  handleDuplicateInvoice,
  setShowTaskModalId,
  setShowClientModalId,
  setShowContractModalId,
  setInvoiceToDelete,
  setShowDeleteConfirmModal,
  currentPage,
  totalPagesServer,
  startItem,
  endItem,
  onPage
}) => {
  const navigate = useNavigate();
  const [widthRef, width] = useElementWidth<HTMLDivElement>();
  const cards = isMobile || (width !== null && width < CARDS_BELOW);
  const compact = !cards && width !== null && width < COMPACT_BELOW;

  // totalCount > 0: saqlangan sahifa endi yo'q, hozir mavjud sahifa yuklanadi
  if (invoices.length === 0 && (loading || (!loadError && totalCount > 0))) {
    return (
      <div className="p-6 max-w-7xl mx-auto">
        <TableSkeleton columns={7} rows={8} />
      </div>
    );
  }

  const openRow = (event: React.MouseEvent<HTMLElement>, { taskId }: Invoice) => {
    if ((event.target as HTMLElement).closest('button, a')) return;
    // Nusxalash uchun matn belgilandi: sichqoncha qo'yib yuborilganda invoys ochilib ketmasin
    if (hasSelectedText(event.currentTarget)) return;
    navigate(`/invoices/task/${taskId}`);
  };

  const canDeleteInvoice = (invoice: Invoice) => {
    const isEarlyTask = invoice.task?.status === 'BOSHLANMAGAN';
    const invoysStageReady = invoice.task?.stages?.some(
      (s) => String(s.name).trim().toLowerCase() === 'invoys' && s.status === 'TAYYOR'
    );
    return Boolean(isEarlyTask && !invoysStageReady);
  };

  /** Boshqa tab, sahifa yoki filtr yuklanmoqda: eski qatorlar yangisi bilan adashmasin */
  const refreshing = loading && invoices.length > 0;
  const pageButtonBase = 'min-w-[44px] h-11 rounded-[10px] text-sm font-semibold flex items-center justify-center transition-colors';

  return (
    <div ref={widthRef} className={`relative ${FONT}`}>
      <p role="status" className="sr-only">{refreshing ? 'Yuklanmoqda…' : ''}</p>
      {/* 150 ms kechikish: tez kelgan javobda ekran miltillamaydi */}
      <div aria-hidden="true" className={`pointer-events-none absolute inset-x-0 top-0 z-10 h-[3px] animate-pulse bg-[#004E98] transition-opacity dark:bg-[#8FBFEA] motion-reduce:animate-none ${refreshing ? 'delay-150' : 'invisible'}`} />
      <div aria-busy={refreshing || undefined} className={`transition-opacity ${refreshing ? 'opacity-45 delay-150' : ''}`}>
      {loadError && invoices.length > 0 && (
        <div role="alert" className={`flex flex-wrap items-center justify-between gap-3 bg-[#FDF1DC] dark:bg-[#C27A0E]/20 py-2.5 text-sm text-[#8A5300] dark:text-[#F5C26B] ${isMobile ? 'mb-3.5 rounded-xl px-4' : 'px-5'}`}>
          <span>Ro&apos;yxat yangilanmadi, oldingi holati ko&apos;rinib turibdi.</span>
          <button type="button" onClick={onRetry} disabled={loading} className={SECONDARY}>Qayta urinish</button>
        </div>
      )}
      {loadError && invoices.length === 0 ? (
        <div role="alert" className="p-16 text-center">
          <div className="bg-[#FEF3F2] dark:bg-[#B42318]/20 w-24 h-24 rounded-full flex items-center justify-center mx-auto mb-6">
            <Icon icon="solar:danger-triangle-bold-duotone" className="w-10 h-10 text-[#B42318] dark:text-[#F97066]" />
          </div>
          <h3 className="text-xl font-bold text-gray-800 dark:text-gray-100 mb-2">Invoyslar ro&apos;yxatini yuklab bo&apos;lmadi</h3>
          <p className="text-gray-500 text-sm max-w-sm mx-auto leading-relaxed mb-5">{loadError}</p>
          <button type="button" onClick={onRetry} className={SECONDARY}>Qayta urinish</button>
        </div>
      ) : invoices.length === 0 && !hasActiveFilters ? (
        <div className="p-16 text-center lg:py-24">
          <div className="bg-[#E6EEF7] dark:bg-[#004E98]/25 w-24 h-24 rounded-full flex items-center justify-center mx-auto mb-6">
            <Icon icon="solar:document-text-bold-duotone" className="w-10 h-10 text-[#004E98] dark:text-[#8FBFEA]" />
          </div>
          <h3 className="text-xl font-bold text-gray-800 dark:text-gray-100 mb-2">Hozircha invoys yo&apos;q</h3>
          <p className="text-gray-500 text-sm max-w-sm mx-auto leading-relaxed">{canEdit
            ? `Birinchisini ochish uchun yuqoridagi «${isMobile ? 'Yangi' : 'Yangi invoys'}» tugmasini bosing.`
            : "Yangi invoys ochilganda shu yerda ko'rinadi."}</p>
        </div>
      ) : totalCount === 0 && hasActiveFilters ? (
        <div className="p-16 text-center">
          <div className="bg-gray-100 dark:bg-slate-800 w-24 h-24 rounded-full flex items-center justify-center mx-auto mb-6">
            <Icon icon="solar:magnifer-bold-duotone" className="w-10 h-10 text-gray-400" />
          </div>
          <h3 className="text-xl font-bold text-gray-800 dark:text-gray-100 mb-2">Natija topilmadi</h3>
          <p className="text-gray-500 text-sm max-w-sm mx-auto leading-relaxed mb-5">{datesReversed
            ? "Sana oralig'i teskari: boshlanish sanasi tugash sanasidan keyin turibdi."
            : "Qidiruv yoki filtrlarga mos invoys yo'q."}</p>
          <button type="button" onClick={onClearFilters} className={SECONDARY}>Qidiruv va filtrlarni tozalash</button>
        </div>
      ) : cards ? (
        <div className={`@container ${isMobile ? '' : 'p-4'}`}>
        <div className="grid grid-cols-1 @min-[600px]:grid-cols-2 gap-3.5">
          {invoices.map((invoice) => {
            const branchName = invoice.task?.branch?.name ?? invoice.branch?.name ?? '-';
            const vehicle = invoice.additionalInfo?.vehicleNumber || '-';

            return (
              <div
                key={invoice.id}
                onClick={(e) => openRow(e, invoice)}
                className="cursor-pointer bg-white dark:bg-gray-800 border border-[#E3E6EB] dark:border-gray-700 rounded-[14px] px-4 py-3.5 flex flex-col gap-3 min-w-0"
              >
                <div className="flex justify-between items-start gap-2">
                  <div className="min-w-0">
                    <Link to={`/invoices/task/${invoice.taskId}`} className={`${MONO} text-[13px] font-medium text-[#004E98] dark:text-[#8FBFEA]`}>#{invoice.invoiceNumber}</Link>
                    <div className="font-semibold text-[15px] mt-[3px] text-[#151A22] dark:text-gray-100 truncate">{invoice.client?.name || '-'}</div>
                    <div className="text-xs text-[#5B6472] dark:text-gray-400 mt-0.5">
                      {formatDateOnly(invoice.date)} · {branchName} · {vehicle}
                    </div>
                    {invoice.task?.comments?.trim() && (
                      <div className="text-xs text-[#2B3340] dark:text-gray-300 mt-1 line-clamp-2 break-words">{invoice.task.comments.trim()}</div>
                    )}
                  </div>
                  <div className="flex-none">
                    <StatusPill
                      status={invoice.task?.status}
                      onClick={(e) => {
                        e.stopPropagation();
                        setShowTaskModalId(invoice.taskId);
                      }}
                    />
                  </div>
                </div>

                <StageProgress task={invoice.task} />

                <div className="mt-auto flex justify-end items-center gap-1">
                  {canEdit && canDeleteInvoice(invoice) && (
                    <button
                      type="button"
                      onClick={() => { setInvoiceToDelete(invoice); setShowDeleteConfirmModal(true); }}
                      aria-label="O'chirish"
                      className="w-11 h-11 rounded-[10px] text-[#B42318] dark:text-[#F97066] flex items-center justify-center active:scale-95 transition-transform"
                    >
                      <Icon icon="solar:trash-bin-trash-bold-duotone" className="w-5 h-5" />
                    </button>
                  )}
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => handleDuplicateInvoice(invoice)}
                      disabled={duplicatingInvoiceId === invoice.id}
                      aria-label="Nusxasidan yangi invoys"
                      className="w-11 h-11 rounded-[10px] text-[#2B3340] dark:text-gray-300 flex items-center justify-center active:scale-95 transition-transform disabled:opacity-50"
                    >
                      <Icon icon="solar:copy-bold-duotone" className="w-5 h-5" />
                    </button>
                  )}
                  <div className="ml-2 font-bold text-base tabular-nums text-[#151A22] dark:text-gray-100">
                    <CurrencyDisplay
                      amount={invoice.totalAmount || 0}
                      originalCurrency={invoice.contract?.contractCurrency || invoice.currency}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
        </div>
      ) : (
        <div className="@container">
        <div className="overflow-x-auto">
          <table className={`w-full ${compact ? 'min-w-[860px]' : 'min-w-[980px]'} @min-[1360px]:min-w-[1340px] border-collapse text-sm`}>
            <thead>
              <tr>
                <th className={`${TH} !pl-5`}>Invoys</th>
                <th className={`${TH} ${CLIENT_CELL}`}>{compact ? 'Mijoz' : "Mijoz / jo'natuvchi → qabul qiluvchi"}</th>
                <th className={`${TH} ${WIDE}`}>Filial</th>
                <th className={`${TH} ${WIDE}`}>Avto</th>
                <th className={TH}><span className={NARROW}>Avto / izoh</span><span className="hidden @min-[1360px]:inline">Izoh</span></th>
                <th className={`${TH} ${compact ? 'w-[180px]' : 'w-[150px] @min-[1360px]:w-[190px]'}`}>{compact ? 'Holat va bosqich' : 'Bosqichlar'}</th>
                <th className={`${TH} !text-right`}>Summa</th>
                {!compact && <th className={TH}>Holat</th>}
                <th className={`${TH} ${compact ? '' : 'w-[130px]'} !pr-5`}><span className="sr-only">Amallar</span></th>
              </tr>
            </thead>
            <tbody>
              {invoices.map((invoice) => {
                const branchName = invoice.task?.branch?.name ?? invoice.branch?.name ?? '-';
                const parties = [invoice.contract?.shipperName || invoice.contract?.sellerName, invoice.contract?.buyerName, invoice.contract?.consigneeName]
                  .filter(Boolean)
                  .join(' / ');
                const sender = invoice.contract?.shipperName || invoice.contract?.sellerName;
                const receiver = invoice.contract?.consigneeName || invoice.contract?.buyerName;
                const senderReceiver = [sender, receiver].filter(Boolean).join(' → ');
                const vehicle = invoice.additionalInfo?.vehicleNumber;
                const statusPill = (
                  <StatusPill
                    status={invoice.task?.status}
                    onClick={(e) => {
                      e.stopPropagation();
                      setShowTaskModalId(invoice.taskId);
                    }}
                  />
                );
                return (
                  <tr
                    key={invoice.id}
                    onClick={(e) => openRow(e, invoice)}
                    className="group cursor-pointer border-b border-[#EEF0F3] dark:border-gray-700/70 hover:bg-[#F7F9FB] dark:hover:bg-gray-700/40 transition-colors"
                  >
                    <td className="py-2 pl-5 pr-3 whitespace-nowrap">
                      <Link to={`/invoices/task/${invoice.taskId}`} className={`${MONO} text-[13px] font-medium text-[#004E98] dark:text-[#8FBFEA] hover:underline`}>#{invoice.invoiceNumber}</Link>
                      <div className="text-xs text-[#5B6472] dark:text-gray-400 mt-0.5">{formatDateOnly(invoice.date)}<span className={NARROW}> · {branchName}</span></div>
                    </td>
                    <td className={`py-2 px-3 ${CLIENT_CELL} @min-[1360px]:max-w-[280px]`} title={parties || undefined}>
                      <div className="font-semibold text-[#151A22] dark:text-gray-100 truncate">{invoice.client?.name || '-'}</div>
                      {invoice.clientId && invoice.contractId && senderReceiver ? (
                        <button
                          type="button"
                          onClick={() => {
                            setShowClientModalId(invoice.clientId);
                            setShowContractModalId(invoice.contractId || null);
                          }}
                          className="block max-w-full text-left text-xs text-[#5B6472] dark:text-gray-400 mt-0.5 hover:text-[#004E98] dark:hover:text-[#8FBFEA] hover:underline truncate"
                        >
                          {senderReceiver}
                        </button>
                      ) : (
                        <div className="text-xs text-[#5B6472] dark:text-gray-400 mt-0.5 truncate">
                          {senderReceiver || '—'}
                        </div>
                      )}
                    </td>
                    <td className={`${WIDE} py-2 px-3 whitespace-nowrap text-[#2B3340] dark:text-gray-300`}>{branchName}</td>
                    <td className={`${WIDE} py-2 px-3 whitespace-nowrap ${MONO} text-[13px] text-[#2B3340] dark:text-gray-300`}>
                      <div className="flex items-center gap-2">
                        <span>{vehicle || '-'}</span>
                        {vehicle && (
                          <CopyIconButton
                            textToCopy={vehicle as string}
                            toastMessage="Avtomobil raqami nusxalandi"
                          />
                        )}
                      </div>
                    </td>
                    <td
                      className="py-2 px-3 max-w-[200px] @min-[1360px]:max-w-[220px] text-xs text-[#2B3340] dark:text-gray-300"
                      title={invoice.task?.comments?.trim() || undefined}
                    >
                      {vehicle && (
                        <div className={`${NARROW} ${MONO} flex items-center gap-1.5 text-[13px] whitespace-nowrap`}>
                          <span>{vehicle}</span>
                          <CopyIconButton textToCopy={vehicle as string} toastMessage="Avtomobil raqami nusxalandi" />
                        </div>
                      )}
                      <div className={`${vehicle ? 'line-clamp-1' : 'line-clamp-2'} @min-[1360px]:line-clamp-2 break-words`}>
                        {invoice.task?.comments?.trim() || <span className={vehicle ? 'hidden @min-[1360px]:inline' : undefined}>—</span>}
                      </div>
                    </td>
                    <td className="py-2 px-3">
                      <StageProgress task={invoice.task} lead={compact ? statusPill : undefined} />
                    </td>
                    <td className="py-2 px-3 text-right whitespace-nowrap font-semibold tabular-nums text-[#151A22] dark:text-gray-100">
                      <CurrencyDisplay
                        amount={invoice.totalAmount || 0}
                        originalCurrency={invoice.contract?.contractCurrency || invoice.currency}
                      />
                    </td>
                    {!compact && <td className="py-2 px-3 whitespace-nowrap">{statusPill}</td>}
                    <td className="py-2 pl-3 pr-5 whitespace-nowrap">
                      <div className="flex justify-end gap-0.5 can-hover:opacity-60 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                        {/* Tor jadvalda joy tejaladi: holat belgisi ham shu oynani ochadi */}
                        {!compact && (
                          <button
                            type="button"
                            onClick={() => setShowTaskModalId(invoice.taskId)}
                            aria-label="Jarayonlar"
                            title="Jarayonlar"
                            className="w-9 h-9 rounded-[10px] text-[#2B3340] dark:text-gray-300 flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
                          >
                            <Icon icon="solar:routing-2-bold-duotone" className="w-5 h-5" />
                          </button>
                        )}
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => handleDuplicateInvoice(invoice)}
                            disabled={duplicatingInvoiceId === invoice.id}
                            aria-label="Nusxasidan yangi invoys"
                            title="Nusxasidan yangi invoys"
                            className="w-9 h-9 rounded-[10px] text-[#2B3340] dark:text-gray-300 flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 transition-colors disabled:opacity-50"
                          >
                            <Icon icon="solar:copy-bold-duotone" className="w-5 h-5" />
                          </button>
                        )}
                        {canEdit && canDeleteInvoice(invoice) && (
                          <button
                            type="button"
                            onClick={() => {
                              setInvoiceToDelete(invoice);
                              setShowDeleteConfirmModal(true);
                            }}
                            aria-label="O'chirish"
                            title="O'chirish"
                            className="w-9 h-9 rounded-[10px] text-[#B42318] dark:text-[#F97066] flex items-center justify-center hover:bg-[#B42318]/10 transition-colors"
                          >
                            <Icon icon="solar:trash-bin-trash-bold-duotone" className="w-5 h-5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        </div>
      )}
      </div>

      {/* Sahifalash */}
      {(totalPagesServer > 1 || totalCount > 20) && invoices.length > 0 && (
        <div className={`flex flex-wrap items-center justify-between gap-3 py-3.5 ${isMobile ? 'mt-3.5 px-1' : 'px-5 border-t border-[#E3E6EB] dark:border-gray-700 bg-[#FAFBFC] dark:bg-gray-800/60 rounded-b-2xl'}`}>
          <p className="text-[13px] text-[#5B6472] dark:text-gray-400">
            {startItem}–{endItem} / {totalCount} ta invoys
          </p>
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => onPage(currentPage - 1)}
              disabled={currentPage <= 1}
              aria-label="Oldingi sahifa"
              className={`${pageButtonBase} w-11 border border-[#D5D9E0] dark:border-slate-700 bg-white dark:bg-slate-800 text-[#151A22] dark:text-gray-100 disabled:text-[#8A92A0] disabled:cursor-not-allowed`}
            >
              <Icon icon="solar:alt-arrow-left-bold-duotone" className="w-[18px] h-[18px]" />
            </button>
            {isMobile ? (
              <select
                aria-label="Sahifa"
                value={currentPage}
                onChange={(e) => onPage(Number(e.target.value))}
                className={`${pageButtonBase} px-3 border border-[#D5D9E0] dark:border-slate-700 bg-white dark:bg-slate-800 text-[#151A22] dark:text-gray-100`}
              >
                {Array.from({ length: totalPagesServer }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1} / {totalPagesServer}</option>)}
              </select>
            ) : buildPageList(currentPage, totalPagesServer).map((p, i) =>
              p === 'gap' ? (
                <span key={`gap-${i}`} className="min-w-[24px] h-11 flex items-center justify-center text-[#5B6472] dark:text-gray-400">…</span>
              ) : (
                <button
                  key={p}
                  type="button"
                  onClick={() => onPage(p)}
                  aria-current={p === currentPage ? 'page' : undefined}
                  className={`${pageButtonBase} ${p === currentPage ? 'bg-[#151A22] text-white dark:bg-gray-100 dark:text-gray-900' : 'border border-[#D5D9E0] dark:border-slate-700 bg-white dark:bg-slate-800 text-[#151A22] dark:text-gray-100 hover:bg-gray-50 dark:hover:bg-slate-700'}`}
                >
                  {p}
                </button>
              )
            )}
            <button
              type="button"
              onClick={() => onPage(currentPage + 1)}
              disabled={currentPage >= totalPagesServer}
              aria-label="Keyingi sahifa"
              className={`${pageButtonBase} w-11 border border-[#D5D9E0] dark:border-slate-700 bg-white dark:bg-slate-800 text-[#151A22] dark:text-gray-100 disabled:text-[#8A92A0] disabled:cursor-not-allowed`}
            >
              <Icon icon="solar:alt-arrow-right-bold-duotone" className="w-[18px] h-[18px]" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
