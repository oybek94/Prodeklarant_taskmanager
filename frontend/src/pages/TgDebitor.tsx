import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { loadFont, loadTelegramSdk, readInitData, systemScheme, tgFetch, useTelegramScheme, type Scheme } from './tgShell';
import { Icon } from './TgCargoControls';
import { formatDay, formatMoment, formatMoney, isZeroMoney } from './tgDebitorFormat';
import './TgCargo.css';
import './TgDebitor.css';

// Telegram Mini App: mijoz korxonalarining E-Contract'dagi debitor qarzi. Guruhda /debitor tugmasi orqali ochiladi.
// Backend saqlangan natijani darhol beradi va kerak bo'lsa fonda yangilaydi; `refreshing` tugaguncha qayta so'raymiz.

interface Debt { currency: string; total: string; overdue: string }
interface ContractDebt { idn: string; number: string; date: string | null; buyer: string; debts: Debt[] }
interface Account {
  id: number;
  companyName: string;
  companyInn: string | null;
  error: 'AUTH' | 'UNAVAILABLE' | null;
  refreshing: boolean;
  progress: { done: number; total: number } | null;
  fetchedAt: string | null;
  totals: Debt[];
  contracts: ContractDebt[] | null;
}
interface View { clientName: string; accounts: Account[]; totals: Debt[]; complete: boolean; refreshing: boolean }
interface Movement { date: string | null; amount: string; currency: string }
interface Detail { totals: Array<{ currency: string; shipped: string; paid: string }>; shipments: Movement[]; payments: Movement[] }

const POLL_MS = 4000;
const messageOf = (e: unknown) => (e instanceof Error ? e.message : "Yuklab bo'lmadi");
const progressText = (a: Account) => (a.progress && a.progress.total > 0 ? `${a.progress.done} / ${a.progress.total} shartnoma` : '');
const isOverdue = (debts: Debt[]) => debts.some((d) => !isZeroMoney(d.overdue));

function Amounts({ debts, field = 'total' }: { debts: Debt[]; field?: 'total' | 'overdue' }) {
  if (debts.length === 0) return <span className="tgd-sum">0.00</span>;
  return (
    <span className="tgd-sums">
      {debts.map((d) => (
        <span key={d.currency} className="tgd-sum">{formatMoney(d[field])} <small>{d.currency}</small></span>
      ))}
    </span>
  );
}

function TotalCard({ debts, note }: { debts: Debt[]; note?: string }) {
  const late = debts.filter((d) => !isZeroMoney(d.overdue));
  return (
    <section className="tgd-total">
      <span className="tgd-total-label">Jami qarz{note ? ` (${note})` : ''}</span>
      <Amounts debts={debts} />
      <div className={`tgd-late${late.length > 0 ? ' tgd-late-on' : ''}`}>
        <span>Muddati o'tgan</span>
        {late.length > 0 ? <Amounts debts={late} field="overdue" /> : <span>yo'q</span>}
      </div>
    </section>
  );
}

function AccountNotice({ account }: { account: Account }) {
  if (account.error === 'AUTH') {
    return <p className="tgd-notice">E-Contract ulanishi uzilgan: login yoki parol o'zgargan. Prodeklarant bilan bog'laning.{account.contracts ? ' Quyida oxirgi saqlangan natija.' : ''}</p>;
  }
  // Qayta urinish ketayotganda eski xatoni ko'rsatish chalg'itadi
  if (account.error === 'UNAVAILABLE' && !account.refreshing) {
    return <p className="tgd-notice">E-Contract'dan yangi ma'lumot olib bo'lmadi.{account.contracts ? ' Quyida oxirgi saqlangan natija.' : " Birozdan keyin qayta urinib ko'ring."}</p>;
  }
  return null;
}

function Movements({ title, rows }: { title: string; rows: Movement[] }) {
  return (
    <section className="tgd-card">
      <h2 className="tgd-card-title">{title}</h2>
      {rows.length === 0 ? <p className="tgd-empty">Yo'q</p> : (
        <ul className="tgd-moves">
          {rows.map((r, i) => (
            <li key={i}><span>{formatDay(r.date)}</span><span className="tgd-sum">{formatMoney(r.amount)} <small>{r.currency}</small></span></li>
          ))}
        </ul>
      )}
    </section>
  );
}

function ContractPage({ initData, accountId, contract }: { initData: string; accountId: number; contract: ContractDebt }) {
  const [detail, setDetail] = useState<Detail | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setError('');
    tgFetch<Detail>(`/debitor/${accountId}/contracts/${encodeURIComponent(contract.idn)}`, initData)
      .then((d) => { if (!cancelled) setDetail(d); })
      .catch((e: unknown) => { if (!cancelled) setError(messageOf(e)); });
    return () => { cancelled = true; };
  }, [accountId, contract.idn, initData, attempt]);

  return (
    <>
      <div className="tgc-top">
        <h1 className="tgc-title">Shartnoma № {contract.number}</h1>
        <p className="tgc-client">{[contract.buyer, contract.date && `${formatDay(contract.date)} dan`].filter(Boolean).join(' · ')}</p>
      </div>
      <TotalCard debts={contract.debts} />
      {error && (
        <div className="tgd-notice" role="alert">
          <p>{error}</p>
          <button type="button" className="tgc-link" onClick={() => setAttempt((n) => n + 1)}>Qayta urinish</button>
        </div>
      )}
      {!detail && !error && <div className="tgd-wait" role="status"><div className="tgc-spinner" aria-hidden="true" />Tafsilot yuklanmoqda</div>}
      {detail && (
        <>
          <section className="tgd-card">
            {detail.totals.length === 0 && <p className="tgd-empty">Bu shartnomada hali yuklama va to'lov yo'q</p>}
            {detail.totals.map((t) => (
              <dl key={t.currency} className="tgd-pairs">
                <div><dt>Yuklangan</dt><dd className="tgd-sum">{formatMoney(t.shipped)} <small>{t.currency}</small></dd></div>
                <div><dt>To'langan</dt><dd className="tgd-sum">{formatMoney(t.paid)} <small>{t.currency}</small></dd></div>
              </dl>
            ))}
          </section>
          <Movements title="Oxirgi to'lovlar" rows={detail.payments} />
          <Movements title="Oxirgi yuklamalar" rows={detail.shipments} />
        </>
      )}
    </>
  );
}

export default function TgDebitor() {
  const [scheme, setScheme] = useState<Scheme>(systemScheme);
  const [initData, setInitData] = useState('');
  const [view, setView] = useState<View | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [accountId, setAccountId] = useState<number | null>(null);
  const [idn, setIdn] = useState<string | null>(null);
  const [showPaid, setShowPaid] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  useTelegramScheme(scheme);

  const load = useCallback(async (data: string, force: boolean) => {
    setBusy(true);
    try {
      setView(await tgFetch<View>(force ? '/debitor/refresh' : '/debitor', data, force ? {} : undefined));
      setError('');
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    loadFont();
    let cancelled = false;
    let detach: (() => void) | undefined;
    void loadTelegramSdk().then(() => {
      if (cancelled) return;
      const webApp = window.Telegram?.WebApp;
      webApp?.ready();
      webApp?.expand();
      if (webApp) {
        const sync = () => setScheme(webApp.colorScheme ?? systemScheme());
        sync();
        webApp.onEvent?.('themeChanged', sync);
        detach = () => webApp.offEvent?.('themeChanged', sync);
      }
      const data = readInitData();
      if (!data) return setError("Bu sahifa Telegram ichida ochiladi. Guruhda /debitor yozing va tugmani bosing.");
      setInitData(data);
      void load(data, false);
    });
    return () => {
      cancelled = true;
      detach?.();
    };
  }, [load]);

  // Fonda yangilanayotgan bo'lsa tugaguncha so'rab turamiz; aloqa uzilsa to'xtaydi ("Qayta urinish" chiqadi)
  useEffect(() => {
    if (!view?.refreshing || !initData || error) return;
    const timer = window.setTimeout(() => void load(initData, false), POLL_MS);
    return () => window.clearTimeout(timer);
  }, [view, initData, error, load]);

  const single = view?.accounts.length === 1;
  const account = view ? (single ? view.accounts[0] : view.accounts.find((a) => a.id === accountId) ?? null) : null;
  const contract = account?.contracts?.find((c) => c.idn === idn) ?? null;
  const canGoBack = contract !== null || (account !== null && !single);
  const inContract = contract !== null;

  useEffect(() => {
    rootRef.current?.scrollTo({ top: 0 });
    const button = window.Telegram?.WebApp?.BackButton;
    if (!canGoBack || !button) return;
    const back = () => (inContract ? setIdn(null) : setAccountId(null));
    button.show();
    button.onClick(back);
    return () => {
      button.offClick(back);
      button.hide();
    };
  }, [canGoBack, inContract, accountId, idn]);

  const shell = (children: ReactNode) => <div ref={rootRef} className="tgc tgd" lang="uz" data-theme={scheme}>{children}</div>;

  if (!view) {
    return shell(
      <div className="tgc-center" role={error ? 'alert' : 'status'}>
        {error ? (
          <>
            <h2>Ochib bo'lmadi</h2>
            <p>{error}</p>
            {initData && <button type="button" className="tgc-ghost" disabled={busy} onClick={() => void load(initData, false)}>Qayta urinish</button>}
          </>
        ) : (
          <>
            <div className="tgc-spinner" aria-hidden="true" />
            <p>Qarzdorlik yuklanmoqda</p>
          </>
        )}
      </div>
    );
  }

  const back = canGoBack && (
    <button type="button" className="tgd-back" onClick={() => (contract ? setIdn(null) : setAccountId(null))}>
      <Icon name="next" />{contract ? 'Shartnomalar' : 'Korxonalar'}
    </button>
  );

  if (contract && account) return shell(<main className="tgc-wrap">{back}<ContractPage key={contract.idn} initData={initData} accountId={account.id} contract={contract} /></main>);

  const refreshing = busy || view.refreshing;
  const refresh = (
    <button type="button" className="tgd-refresh" disabled={refreshing} onClick={() => void load(initData, true)}>
      {refreshing ? 'Yangilanmoqda…' : 'Yangilash'}
    </button>
  );
  const errorNotice = error && (
    <div className="tgd-notice" role="alert">
      <p>{error}</p>
      <button type="button" className="tgc-link" disabled={busy} onClick={() => void load(initData, false)}>Qayta urinish</button>
    </div>
  );

  if (!account) {
    return shell(
      <main className="tgc-wrap">
        <div className="tgc-top">
          <h1 className="tgc-title">Debitor qarzdorlik</h1>
          <div className="tgd-meta"><span>{view.clientName}</span>{refresh}</div>
        </div>
        {errorNotice}
        <TotalCard debts={view.totals} note={view.complete ? undefined : "to'liq emas"} />
        <ul className="tgd-list">
          {view.accounts.map((a) => (
            <li key={a.id}>
              <button type="button" className="tgd-row" onClick={() => setAccountId(a.id)}>
                <span className="tgd-row-text">
                  <b>{a.companyName}</b>
                  {a.error && !a.refreshing ? <small className="tgd-bad">Yangilab bo'lmadi</small> : isOverdue(a.totals) ? <small className="tgd-bad">Muddati o'tgan qarz bor</small> : a.fetchedAt && <small>{formatMoment(a.fetchedAt)} holatiga</small>}
                </span>
                {a.contracts ? <Amounts debts={a.totals} /> : <span className="tgd-muted">{a.refreshing ? progressText(a) || 'Yuklanmoqda…' : '—'}</span>}
                <Icon name="next" />
              </button>
            </li>
          ))}
        </ul>
      </main>
    );
  }

  const withDebt = account.contracts?.filter((c) => c.debts.length > 0) ?? [];
  const withoutDebt = account.contracts?.filter((c) => c.debts.length === 0) ?? [];
  const rows = (list: ContractDebt[]) => (
    <ul className="tgd-list">
      {list.map((c) => (
        <li key={c.idn}>
          <button type="button" className={`tgd-row${isOverdue(c.debts) ? ' tgd-row-late' : ''}`} onClick={() => setIdn(c.idn)}>
            <span className="tgd-row-text">
              <b>№ {c.number}</b>
              <small>{c.buyer}</small>
              {isOverdue(c.debts) && <small className="tgd-bad">Muddati o'tgan: {c.debts.filter((d) => !isZeroMoney(d.overdue)).map((d) => `${formatMoney(d.overdue)} ${d.currency}`).join(', ')}</small>}
            </span>
            <Amounts debts={c.debts} />
            <Icon name="next" />
          </button>
        </li>
      ))}
    </ul>
  );

  return shell(
    <main className="tgc-wrap">
      {back}
      <div className="tgc-top">
        <h1 className="tgc-title">{single ? 'Debitor qarzdorlik' : account.companyName}</h1>
        {single && <p className="tgc-client">{account.companyName}</p>}
        <div className="tgd-meta"><span>{account.fetchedAt ? `${formatMoment(account.fetchedAt)} holatiga` : ''}</span>{refresh}</div>
      </div>
      {errorNotice}
      <AccountNotice account={account} />
      {account.contracts === null ? (
        account.refreshing && <div className="tgd-wait" role="status"><div className="tgc-spinner" aria-hidden="true" />{`E-Contract'dan olinmoqda. ${progressText(account) || "Shartnoma ko'p bo'lsa bir necha daqiqa davom etadi, sahifani yopib keyinroq ochsangiz ham bo'ladi."}`}</div>
      ) : (
        <>
          <TotalCard debts={account.totals} />
          {withDebt.length > 0 ? rows(withDebt) : <p className="tgd-empty tgd-card">Qarzi bor shartnoma yo'q</p>}
          {withoutDebt.length > 0 && (
            <>
              <button type="button" className="tgc-disclosure" aria-expanded={showPaid} onClick={() => setShowPaid((v) => !v)}>
                Qarzi yo'q: {withoutDebt.length} ta shartnoma<Icon name="down" />
              </button>
              {showPaid && rows(withoutDebt)}
            </>
          )}
        </>
      )}
    </main>
  );
}
