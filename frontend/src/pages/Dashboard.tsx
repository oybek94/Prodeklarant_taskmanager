import { useState, useMemo, useCallback, useRef } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useIsMobile } from '../utils/useIsMobile';
import DashboardNotes from '../components/dashboard/DashboardNotes';
import DashboardFumigation from '../components/dashboard/DashboardFumigation';
import { UnratedErrorsModal } from '../components/dashboard/UnratedErrorsModal';
import { useDashboardStats } from '../hooks/useDashboardStats';
import { useUnfinishedTasks } from '../hooks/useUnfinishedTasks';

// Child Components
import { DashboardHeader } from '../components/dashboard/DashboardHeader';
import { DashboardSummaryCards } from '../components/dashboard/DashboardSummaryCards';
import { DashboardActivityHeatmap } from '../components/dashboard/DashboardActivityHeatmap';
import { DashboardMainChart } from '../components/dashboard/DashboardMainChart';
import { DashboardBranchChart } from '../components/dashboard/DashboardBranchChart';
import { DashboardLeaderboard } from '../components/dashboard/DashboardLeaderboard';
import { DashboardYearlyGoal } from '../components/dashboard/DashboardYearlyGoal';
import { DashboardProcessTimes } from '../components/dashboard/DashboardProcessTimes';
import { DashboardTopClients } from '../components/dashboard/DashboardTopClients';
import { DashboardActiveTasks } from '../components/dashboard/DashboardActiveTasks';
import { DashboardUnfinishedTasks, type UnfinishedFilter } from '../components/dashboard/DashboardUnfinishedTasks';
import { YearBanner } from '../components/year/YearLinks';
import type { UserMedal } from '../types/medals';

const Dashboard = () => {
  const isMobile = useIsMobile();
  const { user } = useAuth();

  const [period, setPeriod] = useState<'weekly' | 'monthly' | 'yearly'>('monthly');
  const [rankingPeriod, setRankingPeriod] = useState<'weekly' | 'monthly' | 'yearly'>('weekly');

  const [showUnratedModal, setShowUnratedModal] = useState(false);

  const handleCloseUnratedModal = useCallback(() => setShowUnratedModal(false), []);

  const unfinished = useUnfinishedTasks();

  const [taskFilter, setTaskFilter] = useState<UnfinishedFilter>('all');
  const tasksRef = useRef<HTMLDivElement>(null);
  const showTasks = useCallback((filter: UnfinishedFilter) => {
    setTaskFilter(filter);
    const list = tasksRef.current?.querySelector<HTMLElement>('section');
    // Fokus ham o'tadi: klaviatura va ekran o'quvchi ro'yxatdan davom etadi
    list?.focus({ preventScroll: true });
    list?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
  }, []);

  const {
    stats,
    statsError,
    reloadStats,
    chartData,
    chartError,
    reloadChart,
    premiumStats,
    premiumError,
    reloadPremium,
    completedSummary,
    summaryError,
    reloadSummary,
    allMedals,
    unratedErrors,
    loadUnratedErrors,
    pendingDeleteErrors,
    loadPendingDeleteErrors
  } = useDashboardStats(period);
  const premium = { premiumStats, error: premiumError, onRetry: reloadPremium };

  const medalsByUserId = useMemo(() => {
    const map = new Map<number, UserMedal[]>();
    for (const medal of allMedals) {
      const existing = map.get(medal.userId);
      if (existing) existing.push(medal);
      else map.set(medal.userId, [medal]);
    }
    return map;
  }, [allMedals]);

  const unfinishedTasks = (
    <div ref={tasksRef} className="min-w-0 scroll-mt-4">
      <DashboardUnfinishedTasks unfinished={unfinished} filter={taskFilter} onFilterChange={setTaskFilter} pageSize={isMobile ? 5 : 9} />
    </div>
  );

  // Ustunlar soni oynaga emas, sahifaga qolgan joyga qarab tanlanadi (@container): yon menyu ochiq
  // noutbukda uchta karta yonma-yon sig'masdi
  return (
    <div className="px-2 pb-8 pt-4 sm:px-6 lg:px-8">
      <div className="@container mx-auto max-w-[1600px]">
        <div className="flex flex-col gap-4 sm:gap-6">
          <YearBanner />
          <div className="grid gap-4 sm:gap-6 @min-[680px]:grid-cols-2 @min-[1240px]:grid-cols-3">
            <div className="min-w-0 @min-[680px]:col-span-2 @min-[1240px]:col-span-1">
              <DashboardHeader
                user={user}
                unratedErrors={unratedErrors}
                pendingDeleteErrors={pendingDeleteErrors}
                loadPendingDeleteErrors={loadPendingDeleteErrors}
                setShowUnratedModal={setShowUnratedModal}
                unfinished={unfinished}
                todayCount={completedSummary?.today.count ?? null}
                onShowTasks={showTasks}
              />
            </div>
            {/* Telefonda shoshilinch ishlar uchta blokdan keyin emas, darrov salomlashuvdan keyin */}
            {isMobile && unfinishedTasks}
            <DashboardFumigation />
            <DashboardNotes />
          </div>

          {!isMobile && unfinishedTasks}

          <div className="grid gap-4 sm:gap-6 @min-[900px]:grid-cols-2">
            <DashboardSummaryCards completedSummary={completedSummary} error={summaryError} onRetry={reloadSummary} />
            <DashboardActivityHeatmap {...premium} />
          </div>

          <div className="grid gap-4 sm:gap-6 @min-[900px]:grid-cols-3">
            <div className="min-w-0 @min-[900px]:col-span-2">
              <DashboardMainChart chartData={chartData} error={chartError} onRetry={reloadChart} period={period} setPeriod={setPeriod} />
            </div>
            <DashboardBranchChart stats={stats} error={statsError} onRetry={reloadStats} />
          </div>

          <div className="grid gap-4 sm:gap-6 @min-[680px]:grid-cols-2 @min-[1240px]:grid-cols-3">
            <DashboardYearlyGoal
              stats={stats}
              completedSummary={completedSummary}
              error={statsError || summaryError}
              onRetry={() => { if (statsError) reloadStats(); if (summaryError) reloadSummary(); }}
            />
            <DashboardLeaderboard
              stats={stats}
              error={statsError}
              onRetry={reloadStats}
              rankingPeriod={rankingPeriod}
              setRankingPeriod={setRankingPeriod}
              medalsByUserId={medalsByUserId}
            />
            <DashboardProcessTimes {...premium} />
            <DashboardTopClients {...premium} />
            <div className="min-w-0 @min-[680px]:col-span-2">
              <DashboardActiveTasks {...premium} />
            </div>
          </div>
        </div>
      </div>

      {/* @container tashqarisida: aks holda oyna butun ekranga emas, sahifa ustuniga nisbatan joylashardi */}
      <UnratedErrorsModal
        show={showUnratedModal}
        onClose={handleCloseUnratedModal}
        errors={unratedErrors}
        onRateSuccess={loadUnratedErrors}
      />
    </div>
  );
};

export default Dashboard;
