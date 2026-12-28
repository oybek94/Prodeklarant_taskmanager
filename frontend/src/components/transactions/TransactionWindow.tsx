import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Icon } from '@iconify/react';
import toast from 'react-hot-toast';
import apiClient from '../../lib/api';
import { apiErrorMessage } from '../../utils/apiErrorMessage';
import { useLeaveGuard } from '../../utils/useLeaveGuard';
import { groupMoney } from '../clients/clientMoney';
import ClientPicker from '../common/ClientPicker';
import { Choices, Field } from '../common/formFields';
import { Modal, ModalCancelButton } from '../common/Modal';
import { FIELD_LABEL, INPUT, MUTED, PRIMARY, SECONDARY, choice } from '../common/ui';
import DateInput from '../DateInput';
import { PAYMENT_LABEL, TYPE_META, VIRTUAL_CARDS, formatSom, typeLabel } from './format';
import { canEditTransaction, localIsoDate, shiftDays } from './formHelpers';
import { buildPayload, emptyForm, formErrors, formOf, type TransactionFormData } from './transactionForm';
import type { SalarySource, Transaction, TransactionPayload } from './types';
import type { Workers } from './useWorkers';
import { WorkerSelect } from './WorkerSelect';

interface Props {
  isAdmin: boolean;
  userId: number;
  workers: Workers;
  onClose: () => void;
  onSaved: () => void;
}

const DEFAULT_CATEGORIES = ['Transport', 'Ofis', 'Boshqa', 'ST-1', 'FITO', 'AKT'];
const MAX_CATEGORIES = 10;
const TYPES = (['INCOME', 'EXPENSE', 'SALARY'] as const).map((value) => ({ value, label: TYPE_META[value].label }));
const METHODS = (['CASH', 'CARD'] as const).map((value) => ({ value, label: PAYMENT_LABEL[value] }));

/** Yozuvni tuzatish: ro'yxatdagi nusxa eskirgan bo'lishi mumkin, shuning uchun yangisi olinadi */
export function EditTransactionWindow({ id, ...props }: Props & { id: number }) {
  const [record, setRecord] = useState<Transaction | null>(null);
  const [error, setError] = useState('');
  const [attempts, setAttempts] = useState(0);

  useEffect(() => {
    let stale = false;
    setError('');
    apiClient.get<Transaction>(`/transactions/${id}`)
      .then(({ data }) => { if (!stale) setRecord(data); })
      .catch((err: { response?: { status?: number } }) => {
        if (!stale) setError(err.response?.status === 404 ? "Bu yozuv o'chirilgan" : apiErrorMessage(err, 'Yozuv ochilmadi'));
      });
    return () => { stale = true; };
  }, [id, attempts]);

  if (record && canEditTransaction(record, true)) return <TransactionWindow {...props} record={record} />;
  return (
    <Modal title="Yozuvni tahrirlash" icon="solar:pen-bold-duotone" onClose={props.onClose}>
      <div role={error ? 'alert' : 'status'} className={`flex flex-col items-center gap-3 py-10 text-center text-sm ${MUTED}`}>
        {record ? <p className="m-0">Dollardagi eski yozuv tahrirlanmaydi: to'lovlar faqat so'mda yuritiladi.</p>
          : error ? <><p className="m-0">{error}</p><button type="button" onClick={() => setAttempts((n) => n + 1)} className={SECONDARY}>Qayta urinish</button></>
            : <Icon icon="solar:refresh-bold-duotone" aria-label="Yuklanmoqda" className="h-7 w-7 animate-spin" />}
      </div>
    </Modal>
  );
}

/** Yangi yozuv yoki `record` ni tuzatish. Admin bo'lmagan xodim faqat o'zi olgan pulni yozadi */
export default function TransactionWindow({ isAdmin, userId, workers, record, onClose, onSaved }: Props & { record?: Transaction }) {
  const id = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const [initial] = useState(() => (record ? formOf(record) : emptyForm(isAdmin)));
  const [form, setForm] = useState<TransactionFormData>(initial);
  const [attempted, setAttempted] = useState(false);
  const [saving, setSaving] = useState(false);
  const set = (patch: Partial<TransactionFormData>) => setForm((prev) => ({ ...prev, ...patch }));
  const errors = attempted ? formErrors(form, isAdmin) : {};
  const dirty = JSON.stringify(form) !== JSON.stringify(initial);
  const allowLeave = useLeaveGuard(dirty, 'Kiritilgan yozuv saqlanmagan');
  const today = localIsoDate();
  const yesterday = shiftDays(today, -1);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;
    if (Object.keys(formErrors(form, isAdmin)).length > 0) {
      setAttempted(true);
      requestAnimationFrame(() => formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return;
    }
    setSaving(true);
    const payload = buildPayload(form, isAdmin, userId, record);
    try {
      const { data } = record
        ? await apiClient.put<{ workerPaymentWarning?: string }>(`/transactions/${record.id}`, payload)
        : await apiClient.post<{ workerPaymentWarning?: string }>('/transactions', payload);
      if (data.workerPaymentWarning) toast.error(data.workerPaymentWarning, { duration: 8000 });
      else toast.success(record ? 'Yozuv saqlandi' : `${typeLabel(payload)} qo'shildi`);
      allowLeave();
      onSaved();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Yozuv saqlanmadi'));
      setSaving(false);
    }
  };

  return (
    <Modal
      title={record ? 'Yozuvni tahrirlash' : isAdmin ? 'Yangi tranzaksiya' : 'Olgan pulni yozish'}
      subtitle={isAdmin ? undefined : 'Ish haqingizdan olingan pul sifatida yoziladi'}
      icon={record ? 'solar:pen-bold-duotone' : 'solar:wallet-money-bold-duotone'}
      onClose={() => { allowLeave(); onClose(); }}
      dismissible={!saving}
      dirty={dirty}
      footer={(
        <>
          <ModalCancelButton disabled={saving} />
          <button type="submit" form={`${id}-form`} disabled={saving} className={PRIMARY}>
            {saving && <Icon icon="solar:refresh-bold-duotone" className="h-4 w-4 animate-spin" aria-hidden="true" />}
            {record ? 'Saqlash' : "Qo'shish"}
          </button>
        </>
      )}
    >
      <form id={`${id}-form`} ref={formRef} noValidate onSubmit={handleSubmit} className="flex flex-col gap-4">
        {isAdmin && <Options label="Turi" options={TYPES} value={form.type} onChange={(type) => set({ type })} className="grid-cols-3" />}

        <Field label="Summa, so'm" required error={errors.amount}>
          {(ids) => (
            <input
              {...ids}
              autoFocus
              required
              inputMode="decimal"
              autoComplete="off"
              placeholder="0"
              value={form.amount}
              onChange={(e) => set({ amount: groupMoney(e.target.value) })}
              className={`${INPUT} text-xl! font-semibold tabular-nums`}
            />
          )}
        </Field>

        {isAdmin && form.type === 'INCOME' && (
          <Field label="Mijoz" required error={errors.clientId}>
            {(ids) => <ClientPicker {...ids} value={form.clientId} fallbackName={record?.client?.name} onPick={(client) => set({ clientId: client.id })} />}
          </Field>
        )}
        {isAdmin && form.type === 'EXPENSE' && <CategoryField value={form.expenseCategory} error={errors.expenseCategory} onChange={(expenseCategory) => set({ expenseCategory })} />}
        {isAdmin && form.type === 'SALARY' && (
          <SalaryFields
            workers={workers}
            current={record?.worker}
            workerId={form.workerId}
            source={form.salarySource}
            error={errors.workerId}
            onChange={set}
          />
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex min-w-0 flex-col gap-2">
            <Field label="Sana" required error={errors.date}>
              {(ids) => <DateInput id={ids.id} errorId={ids['aria-describedby']} required className={INPUT} value={form.date} onChange={(date) => set({ date })} />}
            </Field>
            <div role="group" aria-label="Tez tanlash" className="grid grid-cols-2 gap-2">
              {[{ day: today, label: 'Bugun' }, { day: yesterday, label: 'Kecha' }].map(({ day, label }) => (
                <button key={label} type="button" aria-pressed={form.date === day} onClick={() => set({ date: day })} className={choice(form.date === day)}>{label}</button>
              ))}
            </div>
          </div>
          <Options label="To'lov usuli" options={METHODS} value={form.paymentMethod} onChange={(paymentMethod) => set({ paymentMethod })} className="grid-cols-2" />
        </div>

        {isAdmin && form.type !== 'INCOME' && (
          <Field label={<>Virtual karta <span className={`font-normal ${MUTED}`}>(ixtiyoriy)</span></>}>
            {(ids) => (
              <select {...ids} value={form.virtualCardId} onChange={(e) => set({ virtualCardId: e.target.value })} className={INPUT}>
                <option value="">Tanlanmagan</option>
                {VIRTUAL_CARDS.map(({ value, label }) => <option key={value} value={value}>{value}-karta: {label}</option>)}
              </select>
            )}
          </Field>
        )}

        <Field label={<>Izoh <span className={`font-normal ${MUTED}`}>(ixtiyoriy)</span></>}>
          {(ids) => <textarea {...ids} rows={2} value={form.comment} onChange={(e) => set({ comment: e.target.value })} className={`${INPUT} h-auto! py-2.5`} />}
        </Field>
      </form>
    </Modal>
  );
}

/** Bittasi tanlanadigan tugmalar qatori: tanlangani ekran o'quvchiga ham aytiladi */
function Options<T extends string>({ label, options, value, onChange, className }: {
  label: string;
  options: { value: T; label: string }[];
  value: T | '';
  onChange: (value: T) => void;
  className: string;
}) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={id} className="min-w-0">
      <span id={id} className={`mb-1 block ${FIELD_LABEL}`}>{label}</span>
      <div className={`grid gap-2 ${className}`}>
        {options.map((option) => (
          <button key={option.value} type="button" aria-pressed={value === option.value} onClick={() => onChange(option.value)} className={`${choice(value === option.value)} px-2!`}>{option.label}</button>
        ))}
      </div>
    </div>
  );
}

/** Nomi to'g'ridan yoziladi, pastdagi tayyor nomlar yozilganiga qarab saralanadi */
function CategoryField({ value, error, onChange }: { value: string; error?: string; onChange: (value: string) => void }) {
  const [categories, setCategories] = useState(DEFAULT_CATEGORIES);
  useEffect(() => {
    apiClient.get<string[]>('/transactions/expense-categories')
      .then(({ data }) => setCategories([...new Set([...data, ...DEFAULT_CATEGORIES])]))
      .catch(() => { /* odatiy kategoriyalar qoladi, yangisini yozish ham mumkin */ });
  }, []);
  const typed = value.trim().toLowerCase();
  const exact = categories.some((name) => name.toLowerCase() === typed);
  const shown = categories.filter((name) => exact || name.toLowerCase().includes(typed)).slice(0, MAX_CATEGORIES);
  return (
    <div className="flex flex-col gap-2">
      <Field label="Kategoriya" required error={error}>
        {(ids) => <input {...ids} required autoComplete="off" placeholder="Tanlang yoki yangi nom yozing" value={value} onChange={(e) => onChange(e.target.value)} className={INPUT} />}
      </Field>
      {shown.length > 0 && (
        <div role="group" aria-label="Tayyor kategoriyalar" className="flex flex-wrap gap-2">
          {shown.map((name) => {
            const active = name.toLowerCase() === typed;
            return <button key={name} type="button" aria-pressed={active} onClick={() => onChange(name)} className={`${choice(active)} h-9! px-3!`}>{name}</button>;
          })}
        </div>
      )}
    </div>
  );
}

interface Balance { earned: number; left: number }

/** Xodim va pul qaysi hisobdan berilishi: bonus qoldig'i bor xodimda tanlanadi */
function SalaryFields({ workers, current, workerId, source, error, onChange }: {
  workers: Workers;
  current: Transaction['worker'];
  workerId: string;
  source: SalarySource;
  error?: string;
  onChange: (patch: Pick<TransactionFormData, 'salarySource'> & Partial<TransactionFormData>) => void;
}) {
  const [bonus, setBonus] = useState<{ workerId: string; client: Balance | null; medal: Balance | null } | null>(null);
  useEffect(() => {
    if (!workerId) return;
    let stale = false;
    const load = (url: string, read: (data: Record<string, unknown>) => Balance) =>
      apiClient.get<Record<string, unknown>>(url).then(({ data }) => read(data)).catch(() => null);
    void Promise.all([
      load(`/workers/${workerId}/client-bonuses`, (d) => ({ earned: Number(d.totalBonusUzs ?? 0), left: Number(d.balanceBonusUzs ?? 0) })),
      load(`/medals/user/${workerId}/bonus`, (d) => ({ earned: Number(d.earnedUzs ?? 0), left: Number(d.balanceUzs ?? 0) })),
    ]).then(([client, medal]) => { if (!stale) setBonus({ workerId, client, medal }); });
    return () => { stale = true; };
  }, [workerId]);

  const loaded = bonus?.workerId === workerId ? bonus : null;
  const offered = (value: SalarySource, balance: Balance | null | undefined) => Boolean(balance?.earned) || source === value;
  const hint = (balance: Balance | null | undefined) => (balance ? `Qoldiq: ${formatSom(balance.left)} so'm` : undefined);
  const options: { value: SalarySource; label: string; hint?: string }[] = [
    { value: 'SALARY', label: 'Ish haqi' },
    ...(offered('CLIENT_BONUS', loaded?.client) ? [{ value: 'CLIENT_BONUS' as const, label: 'Biriktirilgan mijoz bonusi', hint: hint(loaded?.client) }] : []),
    ...(offered('MEDAL_BONUS', loaded?.medal) ? [{ value: 'MEDAL_BONUS' as const, label: 'Medal bonusi', hint: hint(loaded?.medal) }] : []),
  ];

  return (
    <>
      <WorkerSelect
        workers={workers}
        current={current}
        value={workerId}
        emptyLabel="Tanlang"
        required
        error={error}
        hint={loaded && !(loaded.client && loaded.medal) ? "Bonus qoldig'ini yuklab bo'lmadi, xodimni qayta tanlab ko'ring" : undefined}
        onChange={(next) => onChange({ workerId: next, salarySource: 'SALARY' })}
      />
      {options.length > 1 && <Choices label="Qaysi hisobdan" options={options} value={source} onChange={(salarySource) => onChange({ salarySource })} />}
    </>
  );
}
