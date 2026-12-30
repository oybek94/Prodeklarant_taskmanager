import { useState } from 'react';
import { Icon } from '@iconify/react';
import toast from 'react-hot-toast';
import apiClient from '../../lib/api';
import { formatCount } from '../../lib/formatCount';
import { apiErrorMessage } from '../../utils/apiErrorMessage';
import type { YearReview } from './slides';

const MAX_GOAL = 9999;
const ROUND = 'flex h-[min(64px,17cqh)] w-[min(64px,17cqh)] flex-none cursor-pointer items-center justify-center rounded-full bg-[#062B52] text-[#FFFFFF] transition-colors hover:bg-[#004E98] disabled:cursor-default disabled:opacity-60';

interface Props {
  review: YearReview;
  userId: number;
  /** Direktor oldindan ko'ryapti: maqsadni xodimning o'zi tanlaydi */
  preview: boolean;
  onSaved: (goal: number) => void;
  onDone: () => void;
}

/** Oxirgi istoriya: xodim keyingi yil maqsadini tanlaydi */
export function StoryGoal({ review, userId, preview, onSaved, onDone }: Props) {
  const clients = review.unit === 'CALL';
  const [goal, setGoal] = useState(review.goal ?? review.suggestedGoal ?? (clients ? 10 : 100));
  const [saving, setSaving] = useState(false);
  const saved = review.goal === goal;
  const step = clients || goal < 50 ? 1 : 10;
  const change = (value: number) => setGoal(Math.max(0, Math.min(MAX_GOAL, value)));

  const save = async () => {
    setSaving(true);
    try {
      await apiClient.put(`/year-review/${userId}/goal`, { goal });
      onSaved(goal);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Maqsad saqlanmadi'));
    } finally {
      setSaving(false);
    }
  };

  const perMonth = goal / 12;
  return (
    <>
      <div className="story-rise flex flex-none flex-col gap-[min(14px,1.6cqh)] px-5">
        <h1 className="m-0 text-[max(26px,min(11.8cqw,5.45cqh))] leading-[1.06] font-bold tracking-[-0.03em]">{review.year + 1}-yilda nechta {clients ? 'mijoz' : 'fura'}?</h1>
        <p className="m-0 text-[max(15px,min(4.87cqw,2.25cqh))] text-pretty">{preview ? "Xodim maqsadini shu yerda o'zi tanlaydi." : "Maqsadni o'zingiz tanlaysiz."} U ish haqiga ta'sir qilmaydi.</p>
      </div>
      <div className="story-rise story-rise-late relative z-[3] my-auto flex flex-col gap-[min(16px,2cqh)] px-5">
        <div className="flex items-center gap-2">
          <button type="button" aria-label={`${step} taga kamaytirish`} disabled={preview || goal <= 1} onClick={() => change(goal - step)} className={ROUND}><Icon icon="solar:minus-circle-bold" className="h-9 w-9" aria-hidden="true" /></button>
          <input
            type="text"
            inputMode="numeric"
            aria-label={`${review.year + 1}-yil maqsadi`}
            readOnly={preview}
            value={goal || ''}
            onChange={(e) => change(Number(e.target.value.replace(/\D/g, '').slice(0, 4)))}
            className={`h-[min(112px,17cqh)] w-full min-w-0 flex-1 rounded-2xl border-0 bg-transparent p-0 text-center font-bold tracking-[-0.05em] text-[#062B52] tabular-nums ${goal > 999 ? 'text-[min(17cqw,17cqh)]' : 'text-[min(23cqw,92px,17cqh)]'}`}
          />
          <button type="button" aria-label={`${step} taga ko'paytirish`} disabled={preview || goal >= MAX_GOAL} onClick={() => change(goal + step)} className={ROUND}><Icon icon="solar:add-circle-bold" className="h-9 w-9" aria-hidden="true" /></button>
        </div>
        <p role="status" className="m-0 text-center text-[max(14px,min(17px,3cqh))] leading-[1.4] text-pretty">
          {saved && !preview ? "Maqsad saqlandi. Yo'lini profilingizda ko'rib borasiz." : (
            <>
              {perMonth >= 1 && `Oyiga taxminan ${formatCount(perMonth)} ta.`}
              {review.monthlyAverage ? ` ${review.year}-yilda oyiga o'rtacha ${formatCount(review.monthlyAverage)} ta edi.` : ''}
            </>
          )}
        </p>
      </div>
      <div className="relative z-[3] flex-none px-5">
        <button
          type="button"
          disabled={saving || (!saved && !preview && goal < 1)}
          onClick={() => (preview || saved ? onDone() : void save())}
          className="h-[max(46px,min(58px,7cqh))] w-full cursor-pointer rounded-2xl bg-[#062B52] text-lg font-bold text-[#FFFFFF] transition-colors hover:bg-[#004E98] disabled:opacity-60"
        >
          {preview || saved ? 'Yopish' : saving ? 'Saqlanmoqda…' : 'Maqsadni saqlash'}
        </button>
      </div>
    </>
  );
}
