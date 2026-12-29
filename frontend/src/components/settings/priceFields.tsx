import type { ReactNode } from 'react';
import DateInput from '../DateInput';
import { groupMoney } from '../clients/clientMoney';
import { Field } from '../common/formFields';
import { INPUT, MUTED } from '../common/ui';
import { today } from './priceFormat';

export function MoneyField({ label, hint, error, value, onChange, autoFocus }: {
  label: string;
  hint?: ReactNode;
  error?: string;
  value: string;
  onChange: (value: string) => void;
  autoFocus?: boolean;
}) {
  return (
    <Field label={label} hint={hint} error={error} required>
      {(ids) => <input {...ids} autoFocus={autoFocus} required inputMode="decimal" autoComplete="off" value={value} onChange={(e) => onChange(groupMoney(e.target.value))} className={`${INPUT} tabular-nums`} />}
    </Field>
  );
}

/** Yangi narx qachondan amal qiladi va nega o'zgargani */
export function SinceFields({ date, note, error, currentSince, onChange }: {
  date: string;
  note: string;
  error?: string;
  /** Amaldagi qiymat boshlangan kun: undan oldingi sanaga yozilsa hozirgi narx o'zgarmaydi */
  currentSince?: string;
  onChange: (patch: { date?: string; note?: string }) => void;
}) {
  const hint = !date ? undefined
    : currentSince && date < currentSince ? "Hozirgi qiymat bundan keyin boshlangan, shuning uchun u o'zgarmaydi"
      : date > today() ? 'Shu kungacha hozirgi qiymat amal qiladi' : undefined;
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Qachondan" required error={error} hint={hint}>
        {(ids) => <DateInput id={ids.id} errorId={ids['aria-invalid'] && ids['aria-describedby']} required className={INPUT} value={date} onChange={(next) => onChange({ date: next })} />}
      </Field>
      <Field label={<>Izoh <span className={`font-normal ${MUTED}`}>(ixtiyoriy)</span></>}>
        {(ids) => <input {...ids} autoComplete="off" maxLength={500} value={note} onChange={(e) => onChange({ note: e.target.value })} className={INPUT} />}
      </Field>
    </div>
  );
}
