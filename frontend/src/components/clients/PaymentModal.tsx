import { useId, useRef, useState, type FormEvent } from 'react';
import { Icon } from '@iconify/react';
import toast from 'react-hot-toast';
import apiClient from '../../lib/api';
import { apiErrorMessage } from '../../utils/apiErrorMessage';
import { formatAmount } from '../../utils/currencyFormatting';
import DateInput from '../DateInput';
import { Modal } from '../common/Modal';
import { DANGER, FIELD, MUTED, PRIMARY, SECONDARY, choice } from '../common/ui';
import { formatAmountInput, localIsoDate } from '../transactions/formHelpers';
import { PAYMENT_LABEL } from '../transactions/format';
import { debtState } from './clientMoney';
import type { ClientDetail } from './clientTypes';

const LABEL = 'mb-1 block text-sm font-medium text-[#151A22] dark:text-gray-300';

interface Props { client: ClientDetail; onClose: () => void; onSaved: () => void }

/** Mijozdan kelgan to'lov. Server faqat so'm qabul qiladi, shuning uchun valyuta tanlanmaydi */
export default function PaymentModal({ client, onClose, onSaved }: Props) {
  const id = useId();
  const amountRef = useRef<HTMLInputElement>(null);
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<'CASH' | 'CARD'>('CASH');
  const [date, setDate] = useState(() => localIsoDate());
  const [comment, setComment] = useState('');
  const [attempted, setAttempted] = useState(false);
  const [saving, setSaving] = useState(false);
  const value = Number(amount.replace(/\s/g, ''));
  const amountError = attempted && !(value > 0);
  const dateError = attempted && !date;
  const debt = debtState(client.stats.balance);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setAttempted(true);
    if (!(value > 0) || !date) {
      if (!(value > 0)) amountRef.current?.focus();
      return;
    }
    setSaving(true);
    try {
      await apiClient.post('/transactions', { type: 'INCOME', clientId: client.id, amount: value, currency: 'UZS', date: new Date(date), comment: comment.trim(), paymentMethod: method });
      toast.success("To'lov qabul qilindi");
      onSaved();
      onClose();
    } catch (err) {
      toast.error(apiErrorMessage(err, "To'lov saqlanmadi"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title="To'lov qabul qilish"
      subtitle={`${client.name}. ${debt.kind === 'none' ? debt.label : `${debt.label}: ${formatAmount(debt.amount, client.balanceCurrency)}`}`}
      icon="solar:wallet-money-bold-duotone"
      onClose={onClose}
      dismissible={!saving}
      guardInput
      footer={(
        <>
          <button type="button" onClick={onClose} disabled={saving} className={SECONDARY}>Bekor qilish</button>
          <button type="submit" form={`${id}-form`} disabled={saving} className={PRIMARY}>
            {saving && <Icon icon="solar:refresh-bold-duotone" className="h-4 w-4 animate-spin" aria-hidden="true" />}
            Qabul qilish
          </button>
        </>
      )}
    >
      <form id={`${id}-form`} noValidate onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div>
          <label htmlFor={`${id}-amount`} className={LABEL}>Summa, so'm <span className={DANGER} aria-hidden="true">*</span></label>
          <input
            ref={amountRef}
            id={`${id}-amount`}
            autoFocus
            required
            inputMode="numeric"
            autoComplete="off"
            placeholder="0"
            aria-invalid={amountError}
            aria-describedby={amountError ? `${id}-amount-error` : client.balanceCurrency === 'USD' ? `${id}-amount-hint` : undefined}
            className={`${FIELD} text-xl! font-semibold tabular-nums aria-invalid:border-[#B42318]`}
            value={amount}
            onChange={(e) => setAmount(formatAmountInput(e.target.value))}
          />
          {amountError && <p id={`${id}-amount-error`} role="alert" className={`mb-0 mt-1 text-[13px] ${DANGER}`}>Summani yozing</p>}
          {client.balanceCurrency === 'USD' && <p id={`${id}-amount-hint`} className={`mb-0 mt-1 text-[13px] ${MUTED}`}>Dollardagi qarzdan to'lov sanasidagi kurs bo'yicha ayiriladi.</p>}
        </div>
        <div role="group" aria-label="To'lov usuli" className="grid grid-cols-2 gap-2">
          {(['CASH', 'CARD'] as const).map((item) => (
            <button key={item} type="button" aria-pressed={method === item} onClick={() => setMethod(item)} className={choice(method === item)}>{PAYMENT_LABEL[item]}</button>
          ))}
        </div>
        <div>
          <label htmlFor={`${id}-date`} className={LABEL}>Sana</label>
          <DateInput id={`${id}-date`} required className={FIELD} value={date} onChange={setDate} errorId={dateError ? `${id}-date-error` : undefined} />
          {dateError && <p id={`${id}-date-error`} role="alert" className={`mb-0 mt-1 text-[13px] ${DANGER}`}>Sanani tanlang</p>}
        </div>
        <div>
          <label htmlFor={`${id}-comment`} className={LABEL}>Izoh <span className={`font-normal ${MUTED}`}>(ixtiyoriy)</span></label>
          <textarea id={`${id}-comment`} rows={2} className={`${FIELD} h-auto! py-2.5`} value={comment} onChange={(e) => setComment(e.target.value)} />
        </div>
      </form>
    </Modal>
  );
}
