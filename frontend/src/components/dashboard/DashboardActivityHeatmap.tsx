import type { PremiumStats } from '../../types/dashboard';
import { ActivityMap } from '../common/ActivityMap';
import { CardError, CardLoading, DashboardCard } from './DashboardCard';

export function DashboardActivityHeatmap({ premiumStats, error, onRetry }: { premiumStats: PremiumStats | null; error: boolean; onRetry: () => void }) {
  return (
    <DashboardCard title="Umumiy faollik" subtitle="Kuniga nechta yangi ish ochilgan · so'nggi 6 oy" icon="solar:calendar-bold-duotone">
      {premiumStats ? <ActivityMap activity={premiumStats.githubActivity ?? []} unit="ish" /> : error ? <CardError onRetry={onRetry} /> : <CardLoading />}
    </DashboardCard>
  );
}
