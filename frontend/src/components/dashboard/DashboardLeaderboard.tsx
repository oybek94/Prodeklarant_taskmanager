import React, { useState } from 'react';
import { Icon } from '@iconify/react';
import { getCsgoRank } from '../../utils/csgoRanks';
import { MEDAL_DETAILS, TIER_LABELS, type UserMedal } from '../../types/medals';
import type { DashboardStats, WorkerRankingRow } from '../../types/dashboard';
import { formatCount } from '../../lib/formatCount';
import { CardError, CardLoading } from './DashboardCard';
import { PeriodSwitch, type Period } from './PeriodSwitch';

interface DashboardLeaderboardProps {
  stats: DashboardStats | null;
  error: boolean;
  onRetry: () => void;
  rankingPeriod: Period;
  setRankingPeriod: (period: Period) => void;
  medalsByUserId: Map<number, UserMedal[]>;
}

/** Avval shuncha o'rin; qolgani tugma bilan ochiladi (karta ichida alohida aylanma bo'lmasin) */
const FIRST_ROWS = 5;
const MAX_ROWS = 7;
const PLACES = [
  { label: 'First Blood', number: 'text-yellow-400', badge: 'border-yellow-500/40 text-yellow-300' },
  { label: 'Silver', number: 'text-slate-200', badge: 'border-slate-400/40 text-slate-200' },
  { label: 'Bronze', number: 'text-amber-500', badge: 'border-amber-600/50 text-amber-400' },
];
const SUBTITLES: Record<Period, string> = {
  weekly: 'Dushanbadan beri',
  monthly: 'Oy boshidan beri',
  // Server: mavsum 1-maydan, medal XP faqat shu yerda qo'shiladi
  yearly: '1-maydan boshlangan mavsum, medallar bilan',
};

const Medals: React.FC<{ medals: UserMedal[] }> = ({ medals }) => (
  <span className="flex flex-wrap items-center gap-1">
    {medals.map((medal) => {
      const details = MEDAL_DETAILS[medal.medalType];
      if (!details) return null;
      const name = `${details.name} (${TIER_LABELS[details.tier]})`;
      // Izoh — brauzerniki: qatorning kesik chetida qisqarib qolmaydi
      return <img key={medal.id} src={details.image} alt={name} title={name} className="h-[18px] w-[18px] rounded-full" />;
    })}
  </span>
);

const Row: React.FC<{ worker: WorkerRankingRow; index: number; seasonXp: number; medals: UserMedal[] }> = ({ worker, index, seasonXp, medals }) => {
  const rank = getCsgoRank(seasonXp);
  const progress = rank.target ? Math.min(100, Math.max(0, (seasonXp / rank.target) * 100)) : 100;
  const errors = worker.errorCount ?? 0;
  const flawless = errors === 0 && worker.invoiceCount > 0;
  const place = PLACES[index];

  return (
    <li
      className="relative flex items-center gap-2 bg-slate-800 py-2.5 pl-3 pr-3"
      style={{ clipPath: 'polygon(14px 0, 100% 0, 100% 100%, 0 100%, 0 14px)' }}
    >
      <span aria-hidden="true" className={`absolute bottom-3 left-0 top-3 w-[3px] rounded-full bg-gradient-to-b ${rank.color}`} />
      <span className={`w-5 shrink-0 text-center text-[17px] font-black italic leading-none ${place?.number ?? 'text-slate-400'}`}>{index + 1}</span>
      <img src={rank.image} alt={rank.title} title={rank.title} className="h-auto w-12 shrink-0" />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          <span title={worker.name} className="min-w-0 truncate text-sm font-bold leading-tight text-white">{worker.name}</span>
          {flawless && (
            <span role="img" aria-label="Xatosiz" title="Xatosiz" className="shrink-0 text-amber-400">
              <Icon icon="solar:star-bold" className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
          )}
          {place && <span className={`hidden whitespace-nowrap rounded-[3px] border px-1.5 py-0.5 text-[11px] font-bold leading-none @min-[400px]/rating:inline ${place.badge}`}>{place.label}</span>}
        </div>
        {medals.length > 0 && <Medals medals={medals} />}
        <div className="flex flex-wrap gap-x-2.5 text-xs text-slate-300">
          <span title="Bitta xatoga to'g'ri keladigan ishlar">K/D <b className="text-emerald-400">{flawless ? '∞' : Math.round(worker.invoiceCount / Math.max(1, errors))}</b></span>
          <span className="whitespace-nowrap"><b className="tabular-nums text-white">{worker.invoiceCount}</b> ish</span>
          <span className="whitespace-nowrap"><b className="tabular-nums text-red-400">{errors}</b> xato</span>
        </div>
        <div className="flex items-center gap-2" title={rank.next ? `Keyingi unvon: ${rank.next}, ${formatCount(rank.target ?? 0)} XP` : 'Eng yuqori unvon'}>
          <span aria-hidden="true" className="h-1 flex-1 overflow-hidden rounded-full bg-slate-950">
            <span className={`block h-full bg-gradient-to-r ${rank.color}`} style={{ width: `${progress}%` }} />
          </span>
          <span className="shrink-0 text-[11px] text-slate-400">{rank.next ? `→ ${formatCount(rank.target ?? 0)}` : 'MAX'}</span>
        </div>
      </div>
      <span className="shrink-0 text-right leading-none">
        <span className="block text-lg font-black italic tabular-nums text-white">{formatCount(worker.completedStages)}</span>
        <span className="text-[11px] font-bold text-blue-400">XP</span>
      </span>
    </li>
  );
};

/** Reyting ataylab o'yin uslubida va doim qora — sahifadagi ikkinchi ajralib turadigan joy, shuning uchun harakatsiz. */
export const DashboardLeaderboard: React.FC<DashboardLeaderboardProps> = ({ stats, error, onRetry, rankingPeriod, setRankingPeriod, medalsByUserId }) => {
  const [showAll, setShowAll] = useState(false);
  const ranking = stats?.workerCompletionRanking;
  // Faqat natijasi borlar
  const workers = (ranking?.[rankingPeriod] ?? []).filter((w) => w.completedStages > 0).slice(0, MAX_ROWS);
  // Unvon davrdan qat'i nazar mavsum XP si bo'yicha
  const seasonXp = new Map((ranking?.yearly ?? []).map((w) => [w.userId, w.completedStages]));

  return (
    <section
      aria-label="Peshqadamlar"
      className="on-dark dark @container/rating flex h-full min-w-0 flex-col gap-4 rounded-2xl border border-slate-700 bg-[#0B1120] p-4 sm:p-5"
    >
      <div className="flex items-center gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-800 text-blue-400">
          <Icon icon="solar:cup-star-bold-duotone" className="h-5 w-5" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <h2 className="m-0 text-lg font-bold leading-tight tracking-tight text-white">Peshqadamlar</h2>
          <p className="mb-0 mt-0.5 text-xs leading-snug text-slate-300">{SUBTITLES[rankingPeriod]}</p>
        </div>
      </div>
      <PeriodSwitch label="Reyting davri" value={rankingPeriod} onChange={setRankingPeriod} labels={{ weekly: 'Hafta', monthly: 'Oy', yearly: 'Mavsum' }} onDark />
      {error && !stats ? (
        <CardError onRetry={onRetry} />
      ) : !stats ? (
        <CardLoading />
      ) : workers.length === 0 ? (
        <p className="m-0 flex min-h-[160px] flex-1 items-center justify-center text-center text-sm text-slate-300">Bu davrda hali hech kim XP olmagan</p>
      ) : (
        <>
          <ol className="m-0 flex list-none flex-col gap-1.5 p-0">
            {workers.slice(0, showAll ? MAX_ROWS : FIRST_ROWS).map((worker, index) => (
              <Row key={worker.userId} worker={worker} index={index} seasonXp={seasonXp.get(worker.userId) ?? 0} medals={medalsByUserId.get(worker.userId) ?? []} />
            ))}
          </ol>
          {workers.length > FIRST_ROWS && (
            <button
              type="button"
              aria-expanded={showAll}
              onClick={() => setShowAll(!showAll)}
              className="min-h-9 self-center rounded-lg px-3 text-sm font-semibold text-blue-400 transition-colors hover:bg-slate-800"
            >
              {showAll ? `Faqat birinchi ${FIRST_ROWS} o'rin` : `Hammasi (${workers.length})`}
            </button>
          )}
        </>
      )}
    </section>
  );
};
