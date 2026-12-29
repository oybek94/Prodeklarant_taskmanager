import { ActivityMap } from '../common/ActivityMap';
import type { HeatmapDay } from '../common/heatmap';
import { ResourceCard } from '../common/ResourceCard';
import { useResource } from '../common/useResource';

export function ActivityCard({ workerId }: { workerId: number }) {
  const resource = useResource<HeatmapDay[]>(`/workers/${workerId}/activity`);
  return (
    <ResourceCard title="Faollik" hint="So'nggi 6 oyda har kuni tugatilgan bosqichlar. Kunni bossangiz, soni chiqadi" resource={resource}>
      {(activity) => <ActivityMap activity={activity} unit="bosqich" />}
    </ResourceCard>
  );
}
