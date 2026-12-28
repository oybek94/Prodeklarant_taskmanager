import { useState } from 'react';
import { Icon } from '@iconify/react';
import { formatDateTime } from './leadCall';
import type { LeadActivity } from './leadStages';
import { CARD, LINK, MUTED, SECONDARY } from '../common/ui';

/** Turi so'z bilan ham yoziladi: belgining o'zidan qo'ng'iroqmi yoki izohmi bilinmaydi */
const KINDS: Record<string, { label: string; icon: string }> = {
  call: { label: "Qo'ng'iroq", icon: 'solar:phone-bold-duotone' },
  comment: { label: 'Izoh', icon: 'solar:chat-square-bold-duotone' },
  stage_change: { label: "Bosqich o'zgardi", icon: 'solar:branching-paths-up-bold-duotone' },
  created: { label: 'Lid yaratildi', icon: 'solar:add-circle-bold-duotone' },
  import: { label: 'Fayldan import qilindi', icon: 'solar:upload-bold-duotone' },
};
/** Bu yozuvlarda matn turining o'zini takrorlaydi */
const SELF_EXPLANATORY = ['created', 'import'];
const PREVIEW = 5;

interface Props {
  activities: LeadActivity[];
  /** Berilmasa o'chirish tugmasi ko'rinmaydi */
  onDelete?: (activity: LeadActivity) => void;
}

export default function LeadHistory({ activities, onDelete }: Props) {
  const [showAll, setShowAll] = useState(false);
  const visible = showAll ? activities : activities.slice(0, PREVIEW);
  return (
    <section aria-labelledby="lead-history" className={CARD}>
      <h2 id="lead-history" className="m-0 text-[17px] font-bold">Tarix</h2>
      {activities.length === 0 ? (
        <p className={`mb-0 mt-2 text-sm ${MUTED}`}>Hali yozuv yo'q. Birinchi qo'ng'iroq natijasi shu yerda chiqadi.</p>
      ) : (
        <ul className="m-0 mt-1 list-none divide-y divide-[#E3E6EB] p-0 dark:divide-gray-700">
          {visible.map((activity) => {
            const kind = KINDS[activity.type] ?? { label: 'Yozuv', icon: 'solar:info-circle-bold-duotone' };
            const note = SELF_EXPLANATORY.includes(activity.type) ? null : activity.note?.replace(/^Bosqich: /, '');
            return (
              <li key={activity.id} className="flex items-start gap-3 py-3">
                <Icon icon={kind.icon} className={`mt-0.5 h-5 w-5 shrink-0 ${activity.type === 'call' ? LINK : MUTED}`} aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <p className="m-0 text-sm font-semibold">{kind.label}</p>
                  {note && <p className="m-0 mt-0.5 whitespace-pre-line text-sm leading-relaxed [overflow-wrap:anywhere]">{note}</p>}
                  <p className={`m-0 mt-1 text-[13px] ${MUTED}`}>{activity.user.name}, {formatDateTime(activity.createdAt)}</p>
                </div>
                {onDelete && (
                  <button type="button" onClick={() => onDelete(activity)} aria-label={`Yozuvni o'chirish: ${kind.label}, ${formatDateTime(activity.createdAt)}`} className={`-my-2 -mr-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl hover:bg-[#F4F6F9] dark:hover:bg-gray-700 ${MUTED}`}>
                    <Icon icon="solar:trash-bin-trash-bold-duotone" className="h-5 w-5" aria-hidden="true" />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {activities.length > visible.length && (
        <button type="button" onClick={() => setShowAll(true)} className={`${SECONDARY} mt-2 w-full`}>Hammasini ko'rish ({activities.length})</button>
      )}
    </section>
  );
}
