import { useState } from 'react';
import { Modal } from '../common/Modal';
import { ResourceBody } from '../common/ResourceCard';
import { MUTED, SECONDARY } from '../common/ui';
import type { Resource } from '../common/useResource';

export interface RecordItem { key: string | number; title: string; meta: string; note?: string | null; amount?: string }

const STEP = 50;

/** Raqamning ortidagi ro'yxat: har yozuv bitta qator, telefonda ham yon tomonga surilmaydi */
export function RecordsWindow<T>({ title, icon, resource, toItem, total, empty, onClose }: {
  title: string;
  icon: string;
  resource: Resource<T[]>;
  toItem: (record: T) => RecordItem;
  /** Jami summa matni; yozuvlar soni o'zi qo'shiladi */
  total?: (records: T[]) => string;
  empty: string;
  onClose: () => void;
}) {
  const [shown, setShown] = useState(STEP);
  const records = resource.status === 'error' ? undefined : resource.data;
  const subtitle = records?.length ? [`${records.length} ta`, total?.(records)].filter(Boolean).join(' · ') : undefined;
  return (
    <Modal title={title} subtitle={subtitle} icon={icon} size="lg" onClose={onClose}>
      <ResourceBody title={title} resource={resource}>
        {(list) => (list.length === 0 ? <p className={`m-0 py-6 text-center text-sm ${MUTED}`}>{empty}</p> : (
          <>
            <ul className="m-0 list-none p-0">
              {list.slice(0, shown).map(toItem).map((item) => (
                <li key={item.key} className="border-b border-[#E3E6EB] py-2.5 text-sm text-[#151A22] last:border-b-0 dark:border-gray-700 dark:text-gray-100">
                  <div className="flex items-baseline justify-between gap-4">
                    <span className="min-w-0 font-medium [overflow-wrap:anywhere]">{item.title}</span>
                    {item.amount && <span className="shrink-0 font-semibold tabular-nums">{item.amount}</span>}
                  </div>
                  <p className={`m-0 mt-0.5 text-[13px] ${MUTED}`}>{item.meta}</p>
                  {item.note && <p className="m-0 mt-1 whitespace-pre-line text-[13px] [overflow-wrap:anywhere]">{item.note}</p>}
                </li>
              ))}
            </ul>
            {list.length > shown && (
              <button type="button" onClick={() => setShown(shown + STEP)} className={`${SECONDARY} mt-3 w-full`}>
                Yana {Math.min(STEP, list.length - shown)} ta ko'rsatish (jami {list.length} ta)
              </button>
            )}
          </>
        ))}
      </ResourceBody>
    </Modal>
  );
}
