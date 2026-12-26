import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Icon } from '@iconify/react';
import axios from 'axios';
import { API_BASE_URL } from '../lib/session';

interface SharedData {
  title: string;
  expiresAt: string;
  documents: { key: string; name: string; size: number | null; viewable: boolean }[];
}

const TEXT = {
  uz: { heading: 'Hujjatlar', until: 'Link amal qiladi:', view: "Ko'rish", download: 'Yuklab olish', all: 'Hammasini yuklab olish (ZIP)', empty: 'Hujjatlar topilmadi', loading: 'Yuklanmoqda...',
    expired: 'Link muddati tugagan', expiredHint: "Yangi link olish uchun hujjatni yuborgan xodimga murojaat qiling.", invalid: "Link noto'g'ri", failed: "Yuklab bo'lmadi. Birozdan keyin qayta urinib ko'ring." },
  ru: { heading: 'Документы', until: 'Ссылка действует до:', view: 'Открыть', download: 'Скачать', all: 'Скачать все (ZIP)', empty: 'Документы не найдены', loading: 'Загрузка...',
    expired: 'Срок действия ссылки истёк', expiredHint: 'Чтобы получить новую ссылку, обратитесь к сотруднику, который её отправил.', invalid: 'Неверная ссылка', failed: 'Не удалось загрузить. Попробуйте позже.' },
} as const;

const formatSize = (bytes: number): string => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

/** Loginsiz sahifa: xodim bergan 24 soatlik link orqali vazifa hujjatlari */
export default function SharedDocuments() {
  const { token = '' } = useParams();
  const [data, setData] = useState<SharedData | null>(null);
  const [problem, setProblem] = useState<'expired' | 'invalid' | 'failed' | null>(null);
  const [lang, setLang] = useState<'uz' | 'ru'>(() => (navigator.language.toLowerCase().startsWith('ru') ? 'ru' : 'uz'));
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

  const button = 'h-11 px-4 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors';
  // body aylanmaydi (index.css: overflow hidden) — sahifa o'zi aylanadi
  return (
    <main className="h-screen h-[100dvh] overflow-y-auto bg-gray-50 dark:bg-slate-900 text-gray-900 dark:text-gray-100 px-4 py-8">
      <div className="mx-auto max-w-2xl flex flex-col gap-5">
        <header className="flex items-center justify-between gap-3">
          <span className="flex items-center gap-2 font-bold"><img src="/favicon.png" alt="" className="w-6 h-6" />ProDeklarant</span>
          <button type="button" onClick={() => setLang(lang === 'uz' ? 'ru' : 'uz')} className="h-11 px-3 text-sm font-semibold text-indigo-700 dark:text-indigo-300">
            {lang === 'uz' ? 'Русский' : "O'zbekcha"}
          </button>
        </header>

        {problem && (
          <section role="alert" className="rounded-2xl border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-8 text-center">
            <h1 className="text-xl font-bold">{t[problem]}</h1>
            {problem !== 'failed' && <p className="mt-2 text-sm text-gray-600 dark:text-gray-400">{t.expiredHint}</p>}
          </section>
        )}
        {!problem && !data && <p role="status" className="text-sm text-gray-600 dark:text-gray-400">{t.loading}</p>}

        {data && (
          <>
            <section>
              <h1 className="text-2xl font-bold break-words">{data.title}</h1>
              <p className="mt-1.5 text-sm text-gray-600 dark:text-gray-400">
                {t.until} {new Date(data.expiresAt).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
              </p>
            </section>
            {data.documents.length === 0 ? <p className="text-sm">{t.empty}</p> : (
              <>
                <ul aria-label={t.heading} className="rounded-2xl border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800 divide-y divide-gray-200 dark:divide-slate-700">
                  {data.documents.map((doc) => (
                    <li key={doc.key} className="p-4 flex flex-col sm:flex-row sm:items-center gap-3">
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-semibold break-words">{doc.name}</div>
                        {doc.size !== null && <div className="text-xs text-gray-500 dark:text-gray-400">{formatSize(doc.size)}</div>}
                      </div>
                      <div className="flex gap-2">
                        {doc.viewable && (
                          <a href={`${base}/file/${doc.key}?view=1`} target="_blank" rel="noopener noreferrer" className={`${button} flex-1 border border-gray-300 dark:border-slate-600 hover:bg-gray-50 dark:hover:bg-slate-700`}>
                            <Icon icon="solar:eye-bold-duotone" className="w-4 h-4" />{t.view}
                          </a>
                        )}
                        <a href={`${base}/file/${doc.key}`} className={`${button} flex-1 bg-indigo-600 text-white hover:bg-indigo-700`}>
                          <Icon icon="solar:download-bold-duotone" className="w-4 h-4" />{t.download}
                        </a>
                      </div>
                    </li>
                  ))}
                </ul>
                {data.documents.length > 1 && (
                  <a href={`${base}/zip`} className={`${button} border border-gray-300 dark:border-slate-600 bg-white dark:bg-slate-800 hover:bg-gray-50 dark:hover:bg-slate-700`}>{t.all}</a>
                )}
              </>
            )}
          </>
        )}
      </div>
    </main>
  );
}
