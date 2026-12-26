import { useEffect, useRef, useState } from 'react';
import { Icon } from '@iconify/react';
import toast from 'react-hot-toast';
import apiClient from '../lib/api';
import { formatSom } from '../components/transactions/format';
import { exportMonth, type MonthRow } from '../components/reports/exportMonth';
import { monthName, monthShort, monthTitle, shiftMonth, shortSom } from '../components/reports/reportFormat';

interface MonthlyReport {
  month: string;
  currentMonth: string;
  income: number;
  expense: number;
  profit: number;
  months: { month: string; income: number; expense: number }[];
  categories: { name: string; amount: number }[];
  skipped: number;
}

const CARD = 'rounded-2xl border border-[#E3E6EB] dark:border-gray-700 bg-white dark:bg-gray-800';
const MUTED = 'text-[#5B6472] dark:text-gray-400';
const LINE = 'border-[#E3E6EB] dark:border-gray-700';
const ICON_BUTTON = 'w-11 h-11 shrink-0 rounded-xl inline-flex items-center justify-center text-[#004E98] dark:text-[#A9CEF5] hover:bg-[#EAF1F9] dark:hover:bg-gray-700 transition-colors disabled:opacity-30 disabled:hover:bg-transparent';
const INCOME = 'bg-[#004E98] dark:bg-[#3987E5]';
const EXPENSE = 'bg-[#F0A24A] dark:bg-[#C98500]';
const CHART_HEIGHT = 110;

const money = (value: number): string => `${value < 0 ? '−' : ''}${formatSom(Math.abs(value))}`;
const barHeight = (value: number, max: number): number => (value > 0 ? Math.max(3, Math.round((value / max) * CHART_HEIGHT)) : 0);

export default function Reports() {
  const [month, setMonth] = useState<string | null>(null);
  const [report, setReport] = useState<MonthlyReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [exporting, setExporting] = useState(false);
  const requestRef = useRef(0);

  useEffect(() => {
    const request = ++requestRef.current;
    setLoading(true);
    setFailed(false);
    apiClient.get<MonthlyReport>('/reports/monthly', { params: month ? { month } : {} })
      .then(({ data }) => { if (request === requestRef.current) setReport(data); })
      .catch(() => {
        if (request !== requestRef.current) return;
        // Boshqa oyning raqamlari tanlangan oy nomi ostida qolib ketmasin
        setReport(null);
        setFailed(true);
      })
      .finally(() => { if (request === requestRef.current) setLoading(false); });
  }, [month, attempt]);

  const download = async () => {
    if (!report) return;
    setExporting(true);
    try {
      const { data } = await apiClient.get<MonthRow[]>('/reports/monthly/transactions', { params: { month: report.month } });
      if (data.length === 0) toast.error("Bu oyda amal yo'q");
      else await exportMonth(report.month, data);
    } catch {
      toast.error("Excel faylni yuklab bo'lmadi");
    } finally {
      setExporting(false);
    }
  };

  if (!report) {
    return (
      <div className="flex flex-col gap-4 text-[#151A22] dark:text-gray-100">
        <h1 className="m-0 text-[26px] leading-8 font-bold tracking-tight">Hisobot</h1>
        {failed && !loading ? (
          <div role="alert" className={`${CARD} p-6 flex flex-col items-center gap-3 text-center`}>
            <p className="m-0 text-[15px]">Hisobotni yuklab bo'lmadi</p>
            <button type="button" onClick={() => setAttempt((n) => n + 1)} className="h-11 px-4 rounded-xl text-sm font-semibold text-[#FFFFFF] bg-[#004E98] dark:bg-[#1D6DBB]">Qayta urinish</button>
          </div>
        ) : (
          <div role="status" aria-label="Yuklanmoqda" className="flex justify-center py-16"><Icon icon="solar:refresh-bold-duotone" className={`w-7 h-7 animate-spin ${MUTED}`} /></div>
        )}
      </div>
    );
  }

  const max = Math.max(1, ...report.months.flatMap((m) => [m.income, m.expense]));
  const topCategory = Math.max(1, report.categories[0]?.amount ?? 0);
  // Tugma bosilishi bilan oy nomi almashadi, raqamlar kelguncha xira turadi
  const shown = month ?? report.month;

  return (
    <div className="flex flex-col gap-3.5 pb-10 text-[#151A22] dark:text-gray-100">
      <div className="flex items-center justify-between gap-3">
        <h1 className="m-0 text-[26px] leading-8 font-bold tracking-tight">Hisobot</h1>
        <button type="button" onClick={download} disabled={exporting || loading} className="h-11 px-4 inline-flex items-center gap-2 rounded-xl text-sm font-semibold bg-[#EAF1F9] text-[#004E98] dark:bg-gray-700 dark:text-[#A9CEF5] hover:bg-[#DCE8F5] dark:hover:bg-gray-600 transition-colors disabled:opacity-50">
          <Icon icon={exporting ? 'solar:refresh-bold-duotone' : 'solar:download-minimalistic-bold-duotone'} className={`w-5 h-5 ${exporting ? 'animate-spin' : ''}`} />
          Excel
        </button>
      </div>

      <div className={`${CARD} h-12 px-0.5 flex items-center justify-between md:w-80`}>
        <button type="button" aria-label="Oldingi oy" onClick={() => setMonth(shiftMonth(shown, -1))} className={ICON_BUTTON}><Icon icon="solar:alt-arrow-left-bold-duotone" className="w-5 h-5" /></button>
        <span aria-live="polite" className="text-base font-bold">{monthTitle(shown)}</span>
        <button type="button" aria-label="Keyingi oy" disabled={shown >= report.currentMonth} onClick={() => setMonth(shiftMonth(shown, 1))} className={ICON_BUTTON}><Icon icon="solar:alt-arrow-right-bold-duotone" className="w-5 h-5" /></button>
      </div>

      <div aria-busy={loading} className={`grid gap-3.5 items-start lg:grid-cols-2 transition-opacity ${loading ? 'opacity-50' : ''}`}>
        <section className={`${CARD} p-4`}>
          <div className={`text-[15px] ${MUTED}`}>{report.profit < 0 ? 'Zarar' : 'Sof foyda'}</div>
          <div className={`mt-0.5 text-4xl leading-[44px] font-bold tracking-tight ${report.profit < 0 ? 'text-[#B42318] dark:text-red-400' : ''}`}>{shortSom(report.profit)} so'm</div>
          <div className={`text-[13px] ${MUTED}`}>{money(report.profit)} so'm</div>

          <div className="mt-3.5 grid grid-cols-2 gap-3">
            {([['Tushum', report.income, INCOME], ['Xarajat', report.expense, EXPENSE]] as const).map(([label, value, color]) => (
              <div key={label}>
                <div className={`flex items-center gap-1.5 text-sm ${MUTED}`}><span className={`w-2.5 h-2.5 rounded-[3px] ${color}`} />{label}</div>
                <div className="mt-0.5 text-lg leading-6 font-bold">{shortSom(value)}</div>
                <div className={`text-[13px] ${MUTED}`}>{money(value)}</div>
              </div>
            ))}
          </div>
          {report.skipped > 0 && <p className="mt-3 mb-0 text-[13px] leading-[18px] text-[#B42318] dark:text-red-400">{report.skipped} ta amal hisobga kirmadi: valyuta kursi kiritilmagan.</p>}

          <div className={`mt-4 pt-3.5 border-t ${LINE} grid grid-cols-6 gap-1`}>
            {report.months.map((m) => {
              const active = m.month === shown;
              const text = `${monthTitle(m.month)}: tushum ${money(m.income)}, xarajat ${money(m.expense)} so'm`;
              return (
                <button key={m.month} type="button" title={text} aria-label={text} aria-pressed={active} onClick={() => setMonth(m.month)} className={`pt-2 pb-1.5 rounded-xl flex flex-col items-center gap-2 transition-colors ${active ? 'bg-[#EAF1F9] dark:bg-gray-700' : 'hover:bg-[#F4F6F9] dark:hover:bg-gray-700/50'}`}>
                  <span className="flex items-end gap-1" style={{ height: CHART_HEIGHT }}>
                    <span className={`w-3.5 rounded-t ${INCOME}`} style={{ height: barHeight(m.income, max) }} />
                    <span className={`w-3.5 rounded-t ${EXPENSE}`} style={{ height: barHeight(m.expense, max) }} />
                  </span>
                  <span className={`text-[13px] ${active ? 'font-bold' : MUTED}`}>{monthShort(m.month)}</span>
                </button>
              );
            })}
          </div>
        </section>

        <div className="flex flex-col gap-3.5 min-w-0">
          <section className={`${CARD} px-4 pt-3.5 pb-1.5`}>
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="m-0 text-[15px] leading-5 font-bold">Xarajat nimaga ketdi</h2>
              <span className={`text-[13px] ${MUTED}`}>{shortSom(report.expense)}</span>
            </div>
            {report.categories.length === 0 ? (
              <p className={`my-0 py-5 text-[15px] ${MUTED}`}>Bu oyda xarajat yo'q</p>
            ) : (
              <ul className="mt-1">
                {report.categories.map((c, i) => (
                  <li key={c.name} className={`py-[11px] ${i > 0 ? `border-t ${LINE}` : ''}`}>
                    <div className="flex justify-between gap-3 text-[15px] leading-5">
                      <span className="min-w-0 [overflow-wrap:anywhere]">{c.name}</span>
                      <span title={`${money(c.amount)} so'm`} className="shrink-0 font-bold tabular-nums">{shortSom(c.amount)}</span>
                    </div>
                    <div className="mt-[7px] h-1.5 rounded-full bg-[#EDF0F4] dark:bg-gray-700">
                      <div className={`h-1.5 rounded-full ${EXPENSE}`} style={{ width: `${Math.max(0, (c.amount / topCategory) * 100)}%` }} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className={`${CARD} px-4 pt-3.5 pb-1.5`}>
            <h2 className="m-0 text-[15px] leading-5 font-bold">Oylar bo'yicha</h2>
            <table className="mt-1 w-full text-sm tabular-nums">
              <thead>
                <tr className={`text-[13px] ${MUTED}`}>
                  <th scope="col" className="py-2 text-left font-normal">Oy</th>
                  <th scope="col" className="py-2 text-right font-normal">Tushum</th>
                  <th scope="col" className="py-2 text-right font-normal">Xarajat</th>
                  <th scope="col" className="py-2 text-right font-normal">Foyda</th>
                </tr>
              </thead>
              <tbody>
                {[...report.months].reverse().map((m) => (
                  <tr key={m.month} className={`border-t ${LINE} ${m.month === shown ? 'font-bold' : ''}`}>
                    <th scope="row" className={`py-2.5 text-left ${m.month === shown ? 'font-bold' : 'font-normal'}`}>{monthName(m.month)}</th>
                    <td className="py-2.5 text-right whitespace-nowrap">{shortSom(m.income)}</td>
                    <td className="py-2.5 text-right whitespace-nowrap">{shortSom(m.expense)}</td>
                    <td className={`py-2.5 text-right whitespace-nowrap ${m.income < m.expense ? 'text-[#B42318] dark:text-red-400' : ''}`}>{shortSom(m.income - m.expense)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </div>
      </div>
    </div>
  );
}
