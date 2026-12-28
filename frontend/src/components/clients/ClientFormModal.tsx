import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Icon } from '@iconify/react';
import toast from 'react-hot-toast';
import apiClient from '../../lib/api';
import { apiErrorMessage } from '../../utils/apiErrorMessage';
import DateInput from '../DateInput';
import { Modal } from '../common/Modal';
import { DANGER, FIELD, MUTED, PRIMARY, SECONDARY } from '../common/ui';
import { formErrors, formFrom, payloadFor, type ClientForm, type ClientFormErrors } from './clientForm';
import { groupMoney } from './clientMoney';
import { SERVICE_PAYMENTS, type Client, type Currency } from './clientTypes';

const INPUT = `${FIELD} aria-invalid:border-[#B42318]`;
const LABEL = 'text-sm font-medium text-[#151A22] dark:text-gray-300';
const CURRENCIES: { value: Currency; label: string }[] = [{ value: 'UZS', label: "So'm" }, { value: 'USD', label: 'Dollar' }];

interface FieldIds { id: string; 'aria-invalid'?: true; 'aria-describedby'?: string }

function Field({ label, error, children }: { label: ReactNode; error?: string; children: (props: FieldIds) => ReactNode }) {
  const id = useId();
  return (
    <div className="min-w-0">
      <label htmlFor={id} className={`mb-1 block ${LABEL}`}>{label}</label>
      {children({ id, ...(error ? { 'aria-invalid': true, 'aria-describedby': `${id}-error` } : {}) })}
      {error && <p id={`${id}-error`} role="alert" className={`mb-0 mt-1 text-[13px] ${DANGER}`}>{error}</p>}
    </div>
  );
}

/** Bittasi tanlanadigan katakchalar: haqiqiy radio, klaviaturada strelkalar bilan ham yuradi */
function Choices<T extends string>({ label, options, value, onChange, className = 'grid gap-2 sm:grid-cols-2' }: {
  label: string;
  options: { value: T; label: string; hint?: string }[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
}) {
  const name = useId();
  return (
    <fieldset className="m-0 min-w-0 border-0 p-0">
      <legend className={`mb-1 p-0 ${LABEL}`}>{label}</legend>
      <div className={className}>
        {options.map((option) => (
          <label
            key={option.value}
            className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-xl border border-[#D5D9E0] px-3 py-2 transition-colors hover:bg-[#F4F6F9] has-checked:border-[#004E98] has-checked:bg-[#EAF2FA] dark:border-gray-700 dark:hover:bg-gray-700 dark:has-checked:border-[#8FBFEA] dark:has-checked:bg-[#1D3A57]"
          >
            <input type="radio" name={name} checked={value === option.value} onChange={() => onChange(option.value)} className="h-4 w-4 shrink-0 accent-[#004E98]" />
            <span className="min-w-0 text-sm font-medium text-[#151A22] dark:text-gray-100">
              {option.label}
              {option.hint && <span className={`block text-xs font-normal ${MUTED}`}>{option.hint}</span>}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function MoneyField({ label, amount, currency, error, onAmount, onCurrency }: {
  label: string;
  amount: string;
  currency: Currency;
  error?: string;
  onAmount: (value: string) => void;
  onCurrency: (value: Currency) => void;
}) {
  return (
    <Field label={label} error={error}>
      {(props) => (
        <div className="flex gap-2">
          <input {...props} className={`${INPUT} min-w-0 flex-1 tabular-nums`} inputMode="decimal" autoComplete="off" placeholder="0" value={amount} onChange={(e) => onAmount(groupMoney(e.target.value))} />
          <select aria-label={`${label}: valyuta`} className={`${INPUT} w-28! shrink-0`} value={currency} onChange={(e) => onCurrency(e.target.value as Currency)}>
            {CURRENCIES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
          </select>
        </div>
      )}
    </Field>
  );
}

interface Props {
  /** Berilsa — tahrirlash; oyna mijozning hozirgi qiymatlari bilan ochiladi */
  client?: Client;
  /** Yangi mijoz: lid kartasidan kelgan ma'lumot */
  prefill?: Partial<ClientForm>;
  onClose: () => void;
  onSaved: (client: Client) => void | Promise<void>;
}

export default function ClientFormModal({ client, prefill, onClose, onSaved }: Props) {
  const formId = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const [initial] = useState(() => formFrom(client ?? null, prefill));
  const [form, setForm] = useState(initial);
  const [attempted, setAttempted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [users, setUsers] = useState<{ id: number; name: string }[]>([]);
  const errors: ClientFormErrors = attempted ? formErrors(form) : {};
  const set = <K extends keyof ClientForm>(key: K, value: ClientForm[K]) => setForm((prev) => ({ ...prev, [key]: value }));

  useEffect(() => {
    apiClient.get('/users?selectList=true')
      .then(({ data }) => setUsers(Array.isArray(data) ? data : []))
      .catch(() => { /* ro'yxat kelmasa, hozirgi mas'ul o'zgarmay turadi */ });
  }, []);
  const current = client?.assignedUser;
  const owners = current && !users.some(({ id }) => id === current.id) ? [current, ...users] : users;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;
    if (Object.keys(formErrors(form)).length > 0) {
      setAttempted(true);
      // Xato maydon yopiq bo'limda bo'lsa ham ko'rinsin
      requestAnimationFrame(() => {
        const invalid = formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
        invalid?.closest('details')?.setAttribute('open', '');
        invalid?.focus();
      });
      return;
    }
    setSaving(true);
    try {
      const { data } = client
        ? await apiClient.patch<Client>(`/clients/${client.id}`, payloadFor(form, initial))
        : await apiClient.post<Client>('/clients', payloadFor(form, null));
      toast.success(client ? "Ma'lumotlar saqlandi" : "Mijoz qo'shildi");
      await onSaved(data);
    } catch (err) {
      toast.error(apiErrorMessage(err, client ? "Ma'lumotlar saqlanmadi" : "Mijoz qo'shilmadi"));
    } finally {
      setSaving(false);
    }
  };

  const text = (key: 'phone' | 'inn', label: string, props: React.InputHTMLAttributes<HTMLInputElement>) => (
    <Field label={label}>
      {(ids) => <input {...ids} className={INPUT} autoComplete="off" value={form[key]} onChange={(e) => set(key, e.target.value)} {...props} />}
    </Field>
  );

  return (
    <Modal
      title={client ? 'Mijozni tahrirlash' : 'Yangi mijoz'}
      icon="solar:user-id-bold-duotone"
      size="lg"
      onClose={onClose}
      dismissible={!saving}
      guardInput
      footer={(
        <>
          <button type="button" onClick={onClose} disabled={saving} className={SECONDARY}>Bekor qilish</button>
          <button type="submit" form={formId} disabled={saving} className={PRIMARY}>
            {saving && <Icon icon="solar:refresh-bold-duotone" className="h-4 w-4 animate-spin" aria-hidden="true" />}
            {client ? 'Saqlash' : "Mijoz qo'shish"}
          </button>
        </>
      )}
    >
      <form ref={formRef} id={formId} noValidate onSubmit={handleSubmit} className="flex flex-col gap-4">
        <Field label={<>Mijoz nomi <span className={DANGER} aria-hidden="true">*</span></>} error={errors.name}>
          {(ids) => <input {...ids} autoFocus={!client} required className={INPUT} placeholder="Sharq Logistik MChJ" value={form.name} onChange={(e) => set('name', e.target.value)} />}
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          {text('phone', 'Telefon', { type: 'tel', placeholder: '+998 90 123 45 67' })}
          {text('inn', 'STIR', { inputMode: 'numeric', placeholder: '123456789' })}
          <MoneyField label="Bir ish narxi" amount={form.dealAmount} currency={form.dealAmountCurrency} error={errors.dealAmount} onAmount={(v) => set('dealAmount', v)} onCurrency={(v) => set('dealAmountCurrency', v)} />
          <Field label="Mas'ul xodim">
            {(ids) => (
              <select {...ids} className={INPUT} value={form.assignedUserId} onChange={(e) => set('assignedUserId', e.target.value)}>
                <option value="">Admin (biriktirilmagan)</option>
                {owners.map((user) => <option key={user.id} value={user.id}>{user.name}</option>)}
              </select>
            )}
          </Field>
        </div>
        <Choices label="Xizmat haqi qanday to'lanadi" options={SERVICE_PAYMENTS} value={form.contractPaymentType} onChange={(v) => set('contractPaymentType', v)} />
        {form.contractPaymentType === 'MIXED' && (
          <Field label="Perechisleniya qismi, so'm">
            {(ids) => <input {...ids} className={`${INPUT} tabular-nums`} inputMode="decimal" autoComplete="off" placeholder="0" value={form.serviceFeeTransferUzs} onChange={(e) => set('serviceFeeTransferUzs', groupMoney(e.target.value))} />}
          </Field>
        )}

        <details open={client !== undefined} className="group rounded-xl border border-[#E3E6EB] dark:border-gray-700">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 rounded-xl px-3.5 text-sm font-semibold text-[#151A22] dark:text-gray-100 [&::-webkit-details-marker]:hidden">
            Eski qarz, nasiya va boshqalar
            <Icon icon="solar:alt-arrow-down-bold-duotone" className={`h-5 w-5 transition-transform group-open:rotate-180 ${MUTED}`} aria-hidden="true" />
          </summary>
          <div className="flex flex-col gap-4 px-3.5 pb-4 pt-1">
            <MoneyField label="Eski qarz (dasturgacha bo'lgan)" amount={form.initialDebt} currency={form.initialDebtCurrency} error={errors.initialDebt} onAmount={(v) => set('initialDebt', v)} onCurrency={(v) => set('initialDebtCurrency', v)} />
            <Choices
              label="Ish vaqtidan tashqari to'lovni kim to'laydi"
              options={[{ value: 'CLIENT', label: "Mijoz to'laydi" }, { value: 'COMPANY', label: "Kompaniya to'laydi" }]}
              value={form.defaultAfterHoursPayer}
              onChange={(v) => set('defaultAfterHoursPayer', v)}
            />
            <Choices
              label="Nasiya"
              className="grid gap-2 sm:grid-cols-3"
              options={[{ value: '', label: "Nasiya yo'q" }, { value: 'TASK_COUNT', label: 'Ish soni bilan' }, { value: 'AMOUNT', label: 'Summa bilan' }]}
              value={form.creditType}
              onChange={(v) => set('creditType', v)}
            />
            {form.creditType && (
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label={form.creditType === 'TASK_COUNT' ? 'Nechta ishgacha' : 'Limit, dollarda'} error={errors.creditLimit}>
                  {(ids) => <input {...ids} className={`${INPUT} tabular-nums`} inputMode={form.creditType === 'TASK_COUNT' ? 'numeric' : 'decimal'} autoComplete="off" placeholder={form.creditType === 'TASK_COUNT' ? '5' : '1 000'} value={form.creditLimit} onChange={(e) => set('creditLimit', groupMoney(e.target.value))} />}
                </Field>
                <Field label="Nasiya boshlangan sana" error={errors.creditStartDate}>
                  {(ids) => <DateInput id={ids.id} errorId={ids['aria-describedby']} className={INPUT} value={form.creditStartDate} onChange={(v) => set('creditStartDate', v)} />}
                </Field>
              </div>
            )}
            <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm font-medium text-[#151A22] dark:text-gray-300">
              <input type="checkbox" className="h-5 w-5 shrink-0 accent-[#004E98]" checked={form.emailSubjectInvoiceOnly} onChange={(e) => set('emailSubjectInvoiceOnly', e.target.checked)} />
              <span>
                Email mavzusida faqat invoys raqami bo'lsin
                <span className={`block text-xs font-normal ${MUTED}`}>Hujjatlar yuborilganda mavzu: DZA-123</span>
              </span>
            </label>
          </div>
        </details>
      </form>
    </Modal>
  );
}
