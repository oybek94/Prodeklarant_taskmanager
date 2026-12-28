import { groupMoney, parseMoney } from '../clients/clientMoney';
import { dayKey } from './format';
import { localIsoDate } from './formHelpers';
import type { PaymentMethod, SalarySource, Transaction, TransactionPayload, TransactionType } from './types';

export interface TransactionFormData {
  type: TransactionType;
  amount: string;
  paymentMethod: '' | PaymentMethod;
  comment: string;
  date: string;
  clientId: number;
  workerId: string;
  expenseCategory: string;
  virtualCardId: string;
  salarySource: SalarySource;
}
export type TransactionErrors = Partial<Record<'amount' | 'clientId' | 'expenseCategory' | 'workerId' | 'date', string>>;

/** Admin bo'lmagan xodim faqat o'zi olgan pulni yozadi */
export const emptyForm = (isAdmin: boolean): TransactionFormData => ({
  type: isAdmin ? 'INCOME' : 'SALARY', amount: '', paymentMethod: 'CASH', comment: '', date: localIsoDate(),
  clientId: 0, workerId: '', expenseCategory: '', virtualCardId: '', salarySource: 'SALARY',
});

export const formOf = (t: Transaction): TransactionFormData => ({
  type: t.type,
  amount: groupMoney(String(t.amount)),
  paymentMethod: t.paymentMethod ?? '',
  comment: t.comment ?? '',
  date: dayKey(t.date),
  clientId: t.client?.id ?? 0,
  workerId: t.worker ? String(t.worker.id) : '',
  expenseCategory: t.expenseCategory ?? '',
  virtualCardId: t.virtualCardId ? String(t.virtualCardId) : '',
  salarySource: t.salarySource ?? 'SALARY',
});

export function formErrors(form: TransactionFormData, isAdmin: boolean, today = localIsoDate()): TransactionErrors {
  const errors: TransactionErrors = {};
  if (!((parseMoney(form.amount) ?? 0) > 0)) errors.amount = 'Summani yozing';
  if (!form.date) errors.date = 'Sanani tanlang';
  else if (!isAdmin && form.date > today) errors.date = "Kelajakdagi sanaga yozib bo'lmaydi";
  if (!isAdmin) return errors;
  if (form.type === 'INCOME' && !form.clientId) errors.clientId = 'Mijozni tanlang';
  if (form.type === 'EXPENSE' && !form.expenseCategory.trim()) errors.expenseCategory = 'Kategoriyani tanlang yoki yozing';
  if (form.type === 'SALARY' && !form.workerId) errors.workerId = 'Xodimni tanlang';
  return errors;
}

/** Faqat xatosiz forma uchun. `original` — tuzatilayotgan yozuv: kuni o'zgarmagan bo'lsa soati ham o'z holicha qaytadi */
export function buildPayload(form: TransactionFormData, isAdmin: boolean, userId: number, original?: Transaction): TransactionPayload {
  const payload: TransactionPayload = {
    type: isAdmin ? form.type : 'SALARY',
    amount: parseMoney(form.amount) ?? 0,
    currency: 'UZS',
    comment: form.comment.trim(),
    date: original && form.date === dayKey(original.date) ? original.date : form.date,
    ...(form.paymentMethod && { paymentMethod: form.paymentMethod }),
  };
  if (!isAdmin) return { ...payload, workerId: userId };
  if (form.type === 'INCOME') return { ...payload, clientId: form.clientId };
  return {
    ...payload,
    ...(form.type === 'EXPENSE' ? { expenseCategory: form.expenseCategory.trim() } : { workerId: Number(form.workerId), salarySource: form.salarySource }),
    ...(form.virtualCardId && { virtualCardId: Number(form.virtualCardId) }),
  };
}
