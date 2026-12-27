import { useState, type FormEvent } from 'react';
import { Button } from '../common/Button';
import { BOUNTY_UZS_PER_POINT, MAX_ERROR_RATING, parseErrorRating } from '../../lib/errorBounty';
import { formatCount } from '../../lib/formatCount';

interface ErrorRatingFormProps {
  /** Xatoni topgan xodim — mukofot shunga yoziladi */
  finder?: string;
  /** Xato qilgan xodim — XP shundan ayriladi */
  culprit?: string;
  onSave: (rating: number) => Promise<void>;
  onCancel: () => void;
}

/** Xatoni baholash. Baho pul va XP yozadi, shuning uchun oqibati saqlashdan oldin ko'rsatiladi. */
export function ErrorRatingForm({ finder, culprit, onSave, onCancel }: ErrorRatingFormProps) {
  const [text, setText] = useState('');
  const [saving, setSaving] = useState(false);
  const rating = parseErrorRating(text);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (rating === null || saving) return;
    setSaving(true);
    try {
      await onSave(rating);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-2.5 rounded-lg bg-gray-50 p-3 dark:bg-gray-700">
      <label className="flex items-center gap-2 text-sm font-semibold text-gray-800 dark:text-gray-200">
        Baho (0–{MAX_ERROR_RATING})
        <input
          autoFocus
          type="text"
          inputMode="numeric"
          value={text}
          onChange={(e) => setText(e.target.value)}
          aria-invalid={text !== '' && rating === null}
          className="h-9 w-16 rounded-lg border border-gray-300 bg-white px-2 text-center text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
        />
      </label>
      <p className="m-0 text-xs leading-relaxed text-gray-600 dark:text-gray-300" aria-live="polite">
        {rating === null
          ? `Har bir ball — ${formatCount(BOUNTY_UZS_PER_POINT)} so'm mukofot va 1 XP.`
          : finder && finder === culprit
            ? <><b>{culprit}</b> o'z xatosini aytgan: {rating} XP ayriladi, mukofot {formatCount(rating * BOUNTY_UZS_PER_POINT)} so'm.</>
            : <><b>{finder ?? 'Topgan xodim'}</b>: +{formatCount(rating * BOUNTY_UZS_PER_POINT)} so'm va +{rating} XP. <b>{culprit ?? 'Xato qilgan xodim'}</b>: −{rating} XP.</>}
      </p>
      <div className="flex justify-end gap-2">
        <Button type="button" size="sm" variant="secondary" className="min-h-9" onClick={onCancel} disabled={saving}>Bekor qilish</Button>
        <Button type="submit" size="sm" className="min-h-9" disabled={rating === null} isLoading={saving}>Saqlash</Button>
      </div>
    </form>
  );
}
