import { useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { formatCount } from '../../lib/formatCount';
import { ResourceCard } from '../common/ResourceCard';
import { LINK, MUTED } from '../common/ui';
import { useResource } from '../common/useResource';
import { isStorySeen, reviewSeason } from './slides';
import { useReviewOpen } from './useReviewOpen';

/** Kimga qaysi havola: direktorga tayyorlash sahifasi, xodimga ochilgach istoriyasi */
function useYearLink() {
  const { user } = useAuth();
  const year = reviewSeason(new Date());
  const { open, justOpened } = useReviewOpen(user ? year : null);
  if (!user || year === null || open === undefined) return null;
  const admin = user.role === 'ADMIN';
  if (!admin && !open) return null;
  return { year, open, justOpened, admin, name: user.name, to: admin ? '/yil-yakuni' : '/yilim' };
}

const GOLD = 'flex h-12 flex-none items-center justify-center rounded-xl bg-[#FFCB57] px-6 font-bold text-[#062B52] no-underline transition-colors hover:bg-[#FFD980]';

/** Direktor boshlagan zahoti ochiq turgan har qanday sahifada chiqadi. Xodim yozayotgan ishini yo'qotmasligi uchun o'zi o'tib ketmaydi */
function JustOpened({ year, name }: { year: number; name: string }) {
  const [closed, setClosed] = useState(false);
  if (closed) return null;
  const close = () => setClosed(true);
  return createPortal(
    <div role="status" className="year-opened fixed inset-x-4 bottom-4 z-[60] mx-auto flex max-w-xl flex-wrap items-center gap-x-5 gap-y-4 rounded-2xl bg-[#062B52] p-5 text-[#FFFFFF] shadow-2xl">
      <div className="min-w-0 flex-1 basis-56">
        <p className="m-0 text-xl leading-7 font-bold [overflow-wrap:anywhere]">{name}, {year}-yilingiz tayyor</p>
        <p className="m-0 mt-0.5 text-[#DCE9F7]">Bir necha qisqa istoriya, bir daqiqada ko'rib chiqasiz.</p>
      </div>
      <div className="flex flex-wrap gap-2.5 max-sm:w-full">
        <Link to="/yilim" onClick={close} className={`${GOLD} max-sm:flex-1`}>Ko'rish</Link>
        <button type="button" onClick={close} className="h-12 cursor-pointer rounded-xl border border-[#5B7FA6] px-5 font-semibold text-[#FFFFFF] transition-colors hover:bg-[#0B3766]">Keyinroq</button>
      </div>
    </div>,
    document.body,
  );
}

/** Yuqoridagi doiracha, istoriyadagidek: ko'rilmagan bo'lsa sariq, ko'rilgach kulrang */
export function YearRing() {
  const link = useYearLink();
  if (!link) return null;
  const seen = isStorySeen(link.year);
  const label = link.admin ? `${link.year}-yil yakuni` : `${link.year}-yilingizni ko'rish`;
  return (
    <>
      <Link to={link.to} aria-label={label} title={label} className={`flex h-11 w-11 flex-none items-center justify-center rounded-full border-[3px] p-0.5 no-underline ${seen ? 'border-[#B6BEC9] dark:border-gray-600' : 'border-[#F5B52E]'}`}>
        <span className="flex h-full w-full items-center justify-center rounded-full bg-[#004E98] text-[11px] font-bold text-[#FFFFFF]">{link.year}</span>
      </Link>
      {link.justOpened && !link.admin && <JustOpened year={link.year} name={link.name} />}
    </>
  );
}

/** Dashboard tepasidagi lenta */
export function YearBanner() {
  const link = useYearLink();
  // Ochilgach direktorda qiladigan ish qolmaydi
  if (!link || (link.admin && link.open)) return null;
  return (
    <section aria-label={`${link.year}-yil yakuni`} className="flex flex-wrap items-center gap-x-6 gap-y-4 rounded-2xl bg-[#062B52] px-6 py-5 text-[#FFFFFF]">
      <span aria-hidden="true" className="flex h-[76px] w-[76px] flex-none rounded-full border-4 border-[#FFCB57] p-1">
        <span className="flex flex-1 items-center justify-center rounded-full bg-[#004E98] text-[17px] font-bold">{link.year}</span>
      </span>
      <div className="min-w-0 flex-1 basis-64">
        <h2 className="m-0 text-[22px] leading-7 font-bold tracking-tight [overflow-wrap:anywhere]">{link.admin ? 'Yil yakunini tayyorlang' : `${link.name}, ${link.year}-yilingiz tayyor`}</h2>
        <p className="m-0 mt-0.5 text-[#DCE9F7]">{link.admin ? "Xodimlarga rahmat yozing va hamma yig'ilganda boshlang." : "Bir necha qisqa istoriya, bir daqiqada ko'rib chiqasiz."}</p>
      </div>
      <Link to={link.to} className={`${GOLD} max-sm:w-full`}>{link.admin ? 'Tayyorlash' : "Yilimni ko'rish"}</Link>
    </section>
  );
}

interface Goal { year: number; unit: 'FURA' | 'CALL'; goal: number; done: number }

/** Profilda: xodim istoriyada tanlagan maqsad. Tanlamagan bo'lsa karta yo'q */
export function GoalCard({ workerId, own }: { workerId: number; own: boolean }) {
  const resource = useResource<Goal | null>(`/year-review/${workerId}/goal`);
  if (resource.status !== 'error' && !resource.data) return null;
  return (
    <ResourceCard title="Yil maqsadi" resource={resource}>
      {(data) => {
        if (!data) return null;
        const { year, unit, goal, done } = data;
        const left = goal - done;
        const what = unit === 'CALL' ? 'mijoz' : 'fura';
        return (
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-baseline justify-between gap-x-5 gap-y-1">
              <p className={`m-0 text-sm ${MUTED}`}>{year}-yil</p>
              <p className="m-0 text-xl font-bold tabular-nums">{formatCount(done)} / {formatCount(goal)} {what}</p>
            </div>
            <progress max={goal} value={Math.min(done, goal)} aria-label={`${year}-yil maqsadi`} className="year-goal h-3 w-full" />
            <div className="flex flex-wrap items-center justify-between gap-x-5">
              <p className={`m-0 text-sm ${MUTED}`}>{left > 0 ? `Yana ${formatCount(left)} ta ${what} qoldi` : 'Maqsadga yetildi'}</p>
              {/* Dekabrda /yilim yangi yil haqida bo'ladi */}
              {own && reviewSeason(new Date()) !== year && <Link to="/yilim" className={`flex min-h-11 items-center text-sm font-semibold ${LINK}`}>{year - 1}-yilimni ko'rish</Link>}
            </div>
          </div>
        );
      }}
    </ResourceCard>
  );
}
