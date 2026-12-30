import { Link } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { formatCount } from '../../lib/formatCount';
import { ResourceCard } from '../common/ResourceCard';
import { LINK, MUTED } from '../common/ui';
import { useResource } from '../common/useResource';
import { isStorySeen, reviewSeason } from './slides';

/** Kimga qaysi havola: direktorga tayyorlash sahifasi, xodimga ochilgach istoriyasi */
function useYearLink() {
  const { user } = useAuth();
  const season = reviewSeason(new Date());
  if (!user || !season) return null;
  const admin = user.role === 'ADMIN';
  if (!admin && !season.open) return null;
  return { ...season, admin, name: user.name, to: admin ? '/yil-yakuni' : '/yilim' };
}

/** Yuqoridagi doiracha, istoriyadagidek: ko'rilmagan bo'lsa sariq, ko'rilgach kulrang */
export function YearRing() {
  const link = useYearLink();
  if (!link) return null;
  const seen = isStorySeen(link.year);
  const label = link.admin ? `${link.year}-yil yakuni` : `${link.year}-yilingizni ko'rish`;
  return (
    <Link to={link.to} aria-label={label} title={label} className={`flex h-11 w-11 flex-none items-center justify-center rounded-full border-[3px] p-0.5 no-underline ${seen ? 'border-[#B6BEC9] dark:border-gray-600' : 'border-[#F5B52E]'}`}>
      <span className="flex h-full w-full items-center justify-center rounded-full bg-[#004E98] text-[11px] font-bold text-[#FFFFFF]">{link.year}</span>
    </Link>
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
        <h2 className="m-0 text-[22px] leading-7 font-bold tracking-tight [overflow-wrap:anywhere]">{link.admin ? 'Xodimlarga rahmat yozing' : `${link.name}, ${link.year}-yilingiz tayyor`}</h2>
        <p className="m-0 mt-0.5 text-[#DCE9F7]">{link.admin ? 'Yil yakuni istoriyasi ularga 1-yanvar soat 08:00 da ochiladi.' : "Bir necha qisqa istoriya, bir daqiqada ko'rib chiqasiz."}</p>
      </div>
      <Link to={link.to} className="flex h-12 flex-none items-center justify-center rounded-xl bg-[#FFCB57] px-6 font-bold text-[#062B52] no-underline transition-colors hover:bg-[#FFD980] max-sm:w-full">{link.admin ? 'Yozish' : "Yilimni ko'rish"}</Link>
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
              {own && !(reviewSeason(new Date())?.open === false) && <Link to="/yilim" className={`flex min-h-11 items-center text-sm font-semibold ${LINK}`}>{year - 1}-yilimni ko'rish</Link>}
            </div>
          </div>
        );
      }}
    </ResourceCard>
  );
}
