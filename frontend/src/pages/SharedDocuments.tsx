import { useEffect, useState, type ReactNode } from 'react';
import { useParams } from 'react-router-dom';
import axios from 'axios';
import { API_BASE_URL } from '../lib/session';

interface SharedData {
  title: string;
  expiresAt: string;
  documents: { key: string; name: string; size: number | null; viewable: boolean }[];
}

const TEXT = {
  uz: { heading: 'Hujjatlar', count: (n: number) => `${n} ta hujjat`, left: (h: number, m: number) => (h > 0 ? `${h} soat ${m} daqiqa qoldi` : `${m} daqiqa qoldi`), until: (d: string) => `${d} gacha`,
    view: "Ko'rish", download: 'Yuklab olish', all: 'Hammasini yuklab olish', empty: 'Hujjatlar topilmadi', loading: 'Yuklanmoqda...',
    expired: 'Link muddati tugagan', expiredHint: 'Link 24 soat ishlaydi. Yangi link olish uchun hujjatni yuborgan xodimga murojaat qiling.',
    invalid: "Link noto'g'ri", invalidHint: "Link to'liq nusxalanganini tekshiring yoki hujjatni yuborgan xodimdan yangisini so'rang.",
    failed: "Yuklab bo'lmadi", failedHint: "Internetni tekshiring va birozdan keyin sahifani qayta oching." },
  ru: { heading: 'Документы', count: (n: number) => `Документов: ${n}`, left: (h: number, m: number) => (h > 0 ? `Осталось ${h} ч ${m} мин` : `Осталось ${m} мин`), until: (d: string) => `до ${d}`,
    view: 'Открыть', download: 'Скачать', all: 'Скачать все', empty: 'Документы не найдены', loading: 'Загрузка...',
    expired: 'Срок действия ссылки истёк', expiredHint: 'Ссылка работает 24 часа. Чтобы получить новую, обратитесь к сотруднику, который её отправил.',
    invalid: 'Неверная ссылка', invalidHint: 'Проверьте, что ссылка скопирована полностью, или запросите новую у сотрудника.',
    failed: 'Не удалось загрузить', failedHint: 'Проверьте интернет и откройте страницу ещё раз чуть позже.' },
} as const;

const HOUR_MS = 60 * 60 * 1000;
const LINK_HOURS = 24;

const fileKind = (name: string): string => (/\.([a-z0-9]{1,4})$/i.exec(name)?.[1] ?? 'fayl').toUpperCase();
const kindColor = (kind: string): string => {
  if (kind === 'PDF') return 'bg-[#FDE9E7] text-[#A32018] dark:bg-[#3B2020] dark:text-[#FFB4AB]';
  if (kind.startsWith('XLS') || kind === 'CSV') return 'bg-[#E4F4EA] text-[#17633A] dark:bg-[#19322A] dark:text-[#9ADDB6]';
  return 'bg-[#E6F0FB] text-[#0B4F91] dark:bg-[#1B2E42] dark:text-[#A9CEF5]';
};

const Logo = ({ className }: { className: string }) => (
  <svg aria-hidden="true" viewBox="0 0 417 416" fill="currentColor" className={className}>
    <path d="M0 0H278L417 139V275L278 414L139 275H279V139H139ZM0 138H138V277L0 415Z" />
  </svg>
);
const Glyph = ({ children, className = 'w-5 h-5' }: { children: ReactNode; className?: string }) => (
  <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={`shrink-0 ${className}`}>{children}</svg>
);
const DownloadGlyph = () => <Glyph><path d="M12 4v11M7 10.5l5 5 5-5M5 20h14" /></Glyph>;

/** Qolgan vaqt: 24 soatdan qancha ulushi qolgani */
const TimeBar = ({ msLeft, label }: { msLeft: number; label: string }) => (
  <div role="img" aria-label={label} className="h-1.5 rounded-full overflow-hidden bg-[#3F7DB8] dark:bg-[#3C6C9C]">
    <div className="h-full rounded-full bg-[#FFFFFF]" style={{ width: `${Math.min(100, (msLeft / (LINK_HOURS * HOUR_MS)) * 100)}%` }} />
  </div>
);

const formatSize = (bytes: number): string => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

/** Loginsiz sahifa: xodim bergan 24 soatlik link orqali vazifa hujjatlari */
export default function SharedDocuments() {
  const { token = '' } = useParams();
  const [data, setData] = useState<SharedData | null>(null);
  const [problem, setProblem] = useState<'expired' | 'invalid' | 'failed' | null>(null);
  const [lang, setLang] = useState<'uz' | 'ru'>(() => (navigator.language.toLowerCase().startsWith('ru') ? 'ru' : 'uz'));
  const [now, setNow] = useState(() => Date.now());
  const t = TEXT[lang];
  const base = `${API_BASE_URL}/document-share/${encodeURIComponent(token)}`;

  useEffect(() => {
    let cancelled = false;
    axios.get<SharedData>(base)
      .then((response) => { if (!cancelled) setData(response.data); })
      .catch((error: unknown) => {
        const status = axios.isAxiosError(error) ? error.response?.status : undefined;
        if (!cancelled) setProblem(status === 410 ? 'expired' : status === 404 ? 'invalid' : 'failed');
      });
    return () => { cancelled = true; };
  }, [base]);

  // Sahifa ochiq qolib ketsa ham muddat tugashi bilan ro'yxat yopiladi
  useEffect(() => {
    if (!data) return;
    const timer = setTimeout(() => { setData(null); setProblem('expired'); }, Math.max(0, new Date(data.expiresAt).getTime() - Date.now()));
    return () => clearTimeout(timer);
  }, [data]);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);

  const topBar = (
    <div className="relative flex items-center justify-between gap-3">
      <span className="flex items-center gap-2.5 text-[17px] font-bold"><Logo className="w-[26px] h-[26px]" />ProDeklarant</span>
      <button type="button" onClick={() => setLang(lang === 'uz' ? 'ru' : 'uz')} className="h-11 px-3.5 rounded-xl border border-[#3F7DB8] text-sm font-semibold hover:bg-[#0D5CA8] transition-colors">
        {lang === 'uz' ? 'Русский' : "O'zbekcha"}
      </button>
    </div>
  );
  const shape = 'absolute pointer-events-none text-[#0D5CA8] dark:text-[#124A83]';

  // body aylanmaydi (index.css: overflow hidden) — sahifa o'zi aylanadi
  if (problem) {
    return (
      <main className="relative h-screen h-[100dvh] overflow-y-auto overflow-x-hidden bg-[#004E98] dark:bg-[#0B3D70] text-[#FFFFFF]">
        <div className="relative min-h-full overflow-hidden px-5 pt-4 pb-10 flex flex-col">
          <Logo className={`${shape} w-[460px] h-[460px] -right-[170px] top-[110px] sm:right-[4%]`} />
          {topBar}
          <div role="alert" className="relative mt-auto pt-16 max-w-xl flex flex-col gap-6">
            {problem === 'expired' && <TimeBar msLeft={0} label={t.expired} />}
            <h1 className="text-[34px] leading-10 font-bold tracking-tight">{t[problem]}</h1>
            <p className="text-[17px] leading-[26px]">{t[`${problem}Hint`]}</p>
          </div>
        </div>
      </main>
    );
  }

  const msLeft = data ? Math.max(0, new Date(data.expiresAt).getTime() - now) : 0;
  const left = t.left(Math.floor(msLeft / HOUR_MS), Math.floor((msLeft % HOUR_MS) / 60_000));
  const action = 'h-11 w-11 sm:w-auto sm:px-4 shrink-0 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2 text-[#004E98] dark:text-[#A9CEF5] transition-colors';
  const tinted = 'bg-[#EAF1F9] hover:bg-[#DAE7F5] dark:bg-[#24303D] dark:hover:bg-[#2E3D4D]';

  return (
    <main className="h-screen h-[100dvh] overflow-y-auto bg-[#F2F5F9] dark:bg-[#101418] text-[#0F1B2A] dark:text-[#EDF2F7]">
      <div className="min-h-full flex flex-col">
        <header className="relative overflow-hidden bg-[#004E98] dark:bg-[#0B3D70] text-[#FFFFFF] px-5 pt-4 pb-6 sm:px-6 sm:pt-5 sm:pb-9">
          <Logo className={`${shape} w-[230px] h-[230px] -right-[70px] top-[34px] sm:w-[380px] sm:h-[380px] sm:right-[4%] sm:-top-10`} />
          <div className="relative mx-auto max-w-[880px] flex flex-col gap-[22px] sm:gap-8">
            {topBar}
            {!data ? <p role="status" className="text-[15px]">{t.loading}</p> : (
              <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-[22px] sm:gap-12">
                <div className="min-w-0">
                  <h1 className="text-[28px] leading-[34px] sm:text-[38px] sm:leading-[46px] font-bold tracking-tight [overflow-wrap:anywhere]">{data.title}</h1>
                  <p className="mt-1 text-[15px] text-[#D3E3F4]">{t.count(data.documents.length)}</p>
                </div>
                <div className="sm:w-[360px] shrink-0 flex flex-col gap-2.5">
                  <div className="flex flex-wrap justify-between gap-x-4 gap-y-1 text-sm">
                    <span className="flex items-center gap-1.5 font-semibold"><Glyph className="w-4 h-4"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3.5 2" /></Glyph>{left}</span>
                    <span className="text-[#D3E3F4]">{t.until(new Date(data.expiresAt).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }))}</span>
                  </div>
                  <TimeBar msLeft={msLeft} label={left} />
                </div>
              </div>
            )}
          </div>
        </header>

        {data && (
          <div className="flex-1 w-full mx-auto max-w-[928px] flex flex-col sm:px-6 sm:pt-7 sm:pb-12 sm:gap-5">
            <div className="flex-1 sm:flex-none p-4 sm:p-0">
              {data.documents.length === 0 ? <p className="text-[15px]">{t.empty}</p> : (
                <ul aria-label={t.heading} className="rounded-2xl border border-[#E3E8EF] dark:border-[#2B343E] bg-[#FFFFFF] dark:bg-[#1A2027] divide-y divide-[#E3E8EF] dark:divide-[#2B343E]">
                  {data.documents.map((doc) => {
                    const kind = fileKind(doc.name);
                    return (
                      <li key={doc.key} className="flex items-center gap-3 p-3.5 sm:px-5">
                        <span aria-hidden="true" className={`w-11 h-11 shrink-0 rounded-[10px] text-xs font-bold flex items-center justify-center ${kindColor(kind)}`}>{kind}</span>
                        <div className="flex-1 min-w-0">
                          <div className="text-[15px] leading-5 font-semibold [overflow-wrap:anywhere]">{doc.name}</div>
                          {doc.size !== null && <div className="mt-0.5 text-[13px] leading-[18px] text-[#56657A] dark:text-[#A3B1C1]">{formatSize(doc.size)}</div>}
                        </div>
                        {doc.viewable && (
                          <a href={`${base}/file/${doc.key}?view=1`} target="_blank" rel="noopener noreferrer" aria-label={`${t.view}: ${doc.name}`} title={t.view} className={`${action} ${tinted}`}>
                            <Glyph><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" /><circle cx="12" cy="12" r="3" /></Glyph>
                            <span className="hidden sm:inline">{t.view}</span>
                          </a>
                        )}
                        <a href={`${base}/file/${doc.key}`} aria-label={`${t.download}: ${doc.name}`} title={t.download} className={`${action} ${tinted}`}>
                          <DownloadGlyph /><span className="hidden sm:inline">{t.download}</span>
                        </a>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
            {data.documents.length > 1 && (
              <div className="sticky bottom-0 sm:static px-4 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:p-0 sm:self-end border-t border-[#E3E8EF] dark:border-[#2B343E] sm:border-0 bg-[#FFFFFF] dark:bg-[#1A2027] sm:bg-transparent sm:dark:bg-transparent">
                <a href={`${base}/zip`} className="h-[52px] sm:px-6 rounded-[14px] text-base font-semibold flex items-center justify-center gap-2.5 text-[#FFFFFF] bg-[#004E98] hover:bg-[#004485] dark:bg-[#1D6DBB] dark:hover:bg-[#2A7BCB] transition-colors">
                  <DownloadGlyph />{t.all}
                </a>
              </div>
            )}
          </div>
        )}
      </div>
    </main>
  );
}
