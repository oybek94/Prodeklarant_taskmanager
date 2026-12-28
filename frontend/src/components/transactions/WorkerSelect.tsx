import { Field } from '../common/formFields';
import { INPUT, LINK } from '../common/ui';
import type { Person, Workers } from './useWorkers';

export function WorkerSelect({ workers, value, onChange, emptyLabel, current, required, error, hint }: {
  workers: Workers;
  value: string;
  onChange: (workerId: string) => void;
  /** Hech kim tanlanmagandagi qator */
  emptyLabel: string;
  /** Yozuvdagi xodim: ro'yxatda bo'lmasa ham nomi ko'rinadi */
  current?: Person | null;
  required?: boolean;
  error?: string;
  hint?: string;
}) {
  const people = current && !workers.list.some(({ id }) => id === current.id) ? [...workers.list, current] : workers.list;
  return (
    <Field
      label="Xodim"
      required={required}
      error={error}
      hint={workers.failed ? <>Xodimlar ro'yxatini yuklab bo'lmadi. <button type="button" onClick={workers.reload} className={`min-h-7 font-semibold ${LINK}`}>Qayta urinish</button></> : hint}
    >
      {(ids) => (
        <select {...ids} value={value} onChange={(e) => onChange(e.target.value)} className={INPUT}>
          <option value="">{emptyLabel}</option>
          {people.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
        </select>
      )}
    </Field>
  );
}
