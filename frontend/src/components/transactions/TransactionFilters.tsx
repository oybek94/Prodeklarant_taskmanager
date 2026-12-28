import { useId, useState } from 'react';
import { Icon } from '@iconify/react';
import ClientPicker from '../common/ClientPicker';
import { Field } from '../common/formFields';
import { FIELD, INPUT, MUTED, SECONDARY, choice } from '../common/ui';
import DateInput from '../DateInput';
import { PAYMENT_LABEL } from './format';
import { panelFilterCount, type TransactionView } from './transactionView';
import type { Workers } from './useWorkers';
import { WorkerSelect } from './WorkerSelect';

const TYPES: { value: TransactionView['type']; label: string }[] = [
  { value: '', label: 'Hammasi' },
  { value: 'INCOME', label: 'Kirim' },
  { value: 'EXPENSE', label: 'Chiqim' },
  { value: 'SALARY', label: 'Ish haqi' },
];

interface Props {
  view: TransactionView;
  search: string;
  onSearch: (text: string) => void;
  onChange: (patch: Partial<TransactionView>) => void;
  isAdmin: boolean;
  workers: Workers;
  /** Tor ekran: qo'shimcha filtrlar tugma ortida turadi */
  compact: boolean;
}

export default function TransactionFilters({ view, search, onSearch, onChange, isAdmin, workers, compact }: Props) {
  const panelId = useId();
  const [open, setOpen] = useState(false);
  const count = panelFilterCount(view);
  const reversed = Boolean(view.startDate && view.endDate && view.endDate < view.startDate);

  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex flex-wrap gap-2.5">
        <div className="relative min-w-0 flex-1">
          <Icon icon="solar:magnifer-bold-duotone" className={`absolute top-1/2 left-3 h-5 w-5 -translate-y-1/2 ${MUTED}`} aria-hidden="true" />
          <input
            type="search"
            aria-label="Yozuv qidirish"
            placeholder={isAdmin ? 'Mijoz, xodim, kategoriya yoki izoh' : "Izohdagi so'z"}
            value={search}
            onChange={(e) => onSearch(e.target.value)}
            className={`${FIELD} pl-10`}
          />
        </div>
        {compact && (
          <button type="button" aria-expanded={open} aria-controls={panelId} onClick={() => setOpen(!open)} className={`${SECONDARY} shrink-0`}>
            <Icon icon="solar:filter-bold-duotone" className="h-5 w-5" aria-hidden="true" />
            Filtr{count > 0 && ` (${count})`}
          </button>
        )}
        {isAdmin && (
          <div role="group" aria-label="Turi bo'yicha" className="hide-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 max-lg:w-[calc(100%+2rem)] md:mx-0 md:px-0 md:max-lg:w-full">
            {TYPES.map(({ value, label }) => (
              <button key={label} type="button" aria-pressed={view.type === value} onClick={() => onChange({ type: value })} className={`${choice(view.type === value)} shrink-0`}>{label}</button>
            ))}
          </div>
        )}
      </div>

      {(!compact || open) && (
        <div id={panelId} className={`grid gap-2.5 sm:grid-cols-2 ${isAdmin ? 'lg:grid-cols-5' : 'lg:grid-cols-3'}`}>
          {isAdmin && (
            <Field label="Mijoz">
              {(ids) => <ClientPicker {...ids} allLabel="Barcha mijozlar" value={Number(view.clientId)} onPick={({ id }) => onChange({ clientId: id ? String(id) : '' })} />}
            </Field>
          )}
          {isAdmin && <WorkerSelect workers={workers} emptyLabel="Barcha xodimlar" value={view.workerId} onChange={(workerId) => onChange({ workerId })} />}
          <Field label="To'lov usuli">
            {(ids) => (
              <select {...ids} value={view.paymentMethod} onChange={(e) => onChange({ paymentMethod: e.target.value as TransactionView['paymentMethod'] })} className={INPUT}>
                <option value="">Naqd va karta</option>
                <option value="CASH">{PAYMENT_LABEL.CASH}</option>
                <option value="CARD">{PAYMENT_LABEL.CARD}</option>
              </select>
            )}
          </Field>
          <Field label="Sanadan">
            {(ids) => <DateInput id={ids.id} className={INPUT} value={view.startDate} onChange={(startDate) => onChange({ startDate })} />}
          </Field>
          <Field label="Sanagacha" error={reversed ? "Boshlanish sanasidan oldin bo'lib qoldi" : undefined}>
            {(ids) => <DateInput id={ids.id} errorId={ids['aria-describedby']} className={INPUT} value={view.endDate} onChange={(endDate) => onChange({ endDate })} />}
          </Field>
        </div>
      )}
    </div>
  );
}
