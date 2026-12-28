import { groupMoney, parseMoney } from './clientMoney';
import type { Client, CreditType, Currency, ServicePayment } from './clientTypes';

export interface ClientForm {
  name: string;
  phone: string;
  inn: string;
  assignedUserId: string;
  dealAmount: string;
  dealAmountCurrency: Currency;
  contractPaymentType: ServicePayment;
  serviceFeeTransferUzs: string;
  initialDebt: string;
  initialDebtCurrency: Currency;
  creditType: CreditType | '';
  creditLimit: string;
  creditStartDate: string;
  defaultAfterHoursPayer: 'CLIENT' | 'COMPANY';
  emailSubjectInvoiceOnly: boolean;
}

const EMPTY: ClientForm = {
  name: '', phone: '', inn: '', assignedUserId: '',
  dealAmount: '', dealAmountCurrency: 'UZS', contractPaymentType: 'CASH_ALL_INCLUSIVE', serviceFeeTransferUzs: '',
  initialDebt: '', initialDebtCurrency: 'UZS',
  creditType: '', creditLimit: '', creditStartDate: '',
  defaultAfterHoursPayer: 'CLIENT', emailSubjectInvoiceOnly: false,
};

const amountText = (value: number | string | null): string => (value === null || Number(value) === 0 ? '' : groupMoney(String(Number(value))));

export const formFrom = (client: Client | null, prefill: Partial<ClientForm> = {}): ClientForm => {
  if (!client) return { ...EMPTY, ...prefill };
  const deal = amountText(client.dealAmount);
  // Narx bor-u valyutasi yozilmagan eski mijoz: server uni qaysi valyutada hisoblasa, forma ham shuni ko'rsatadi
  const dealAmountCurrency = client.dealAmountCurrency ?? (deal ? client.balanceCurrency : 'UZS');
  const debt = amountText(client.initialDebt);
  return {
    name: client.name,
    phone: client.phone ?? '',
    inn: client.inn ?? '',
    assignedUserId: String(client.assignedUserId ?? ''),
    dealAmount: deal,
    dealAmountCurrency,
    contractPaymentType: client.contractPaymentType,
    serviceFeeTransferUzs: amountText(client.serviceFeeTransferUzs),
    initialDebt: debt,
    initialDebtCurrency: debt ? client.initialDebtCurrency ?? 'USD' : dealAmountCurrency,
    creditType: client.creditType ?? '',
    creditLimit: amountText(client.creditLimit),
    creditStartDate: client.creditStartDate?.slice(0, 10) ?? '',
    defaultAfterHoursPayer: client.defaultAfterHoursPayer ?? 'CLIENT',
    emailSubjectInvoiceOnly: client.emailSubjectInvoiceOnly,
  };
};

const payloadOf = (form: ClientForm) => ({
  name: form.name.trim(),
  phone: form.phone.trim() || null,
  inn: form.inn.trim() || null,
  assignedUserId: form.assignedUserId ? Number(form.assignedUserId) : null,
  dealAmount: parseMoney(form.dealAmount),
  dealAmountCurrency: form.dealAmountCurrency,
  contractPaymentType: form.contractPaymentType,
  serviceFeeTransferUzs: form.contractPaymentType === 'MIXED' ? parseMoney(form.serviceFeeTransferUzs) : null,
  initialDebt: parseMoney(form.initialDebt),
  initialDebtCurrency: form.initialDebtCurrency,
  creditType: form.creditType || null,
  creditLimit: form.creditType ? parseMoney(form.creditLimit) : null,
  creditStartDate: form.creditType ? form.creditStartDate || null : null,
  defaultAfterHoursPayer: form.defaultAfterHoursPayer,
  emailSubjectInvoiceOnly: form.emailSubjectInvoiceOnly,
});
export type ClientPayload = ReturnType<typeof payloadOf>;
type Key = keyof ClientPayload;

/** Birgalikda ma'noga ega maydonlar: bittasi o'zgarsa hammasi yuboriladi (summa valyutasiz ketmasin) */
const GROUPS: Key[][] = [
  ['dealAmount', 'dealAmountCurrency'],
  ['contractPaymentType', 'serviceFeeTransferUzs'],
  ['initialDebt', 'initialDebtCurrency'],
  ['creditType', 'creditLimit', 'creditStartDate'],
];

/** Yangi mijozda — hammasi, tahrirlashda — faqat o'zgargani: shu payt boshqa xodim yozgani ustidan yozilmaydi */
export const payloadFor = (form: ClientForm, initial: ClientForm | null): Partial<ClientPayload> => {
  const next = payloadOf(form);
  if (!initial) return next;
  const before = payloadOf(initial);
  const changed = (key: Key) => next[key] !== before[key];
  const send = (Object.keys(next) as Key[]).filter((key) => (GROUPS.find((group) => group.includes(key)) ?? [key]).some(changed));
  return Object.fromEntries(send.map((key) => [key, next[key]]));
};

/** Server chegaralari bilan bir xil (services/monetary-validation.ts, utils/client-input.ts) */
const MAX_USD_DEAL = 50_000;
const MAX_USD_DEBT = 500_000;
const WRONG_CURRENCY = "Dollar uchun juda katta summa. So'mda bo'lsa, yonidagi so'mni tanlang.";

export type ClientFormErrors = Partial<Record<'name' | 'dealAmount' | 'initialDebt' | 'creditLimit' | 'creditStartDate', string>>;

export const formErrors = (form: ClientForm): ClientFormErrors => {
  const errors: ClientFormErrors = {};
  if (!form.name.trim()) errors.name = 'Mijoz nomini yozing';
  if (form.dealAmountCurrency === 'USD' && (parseMoney(form.dealAmount) ?? 0) >= MAX_USD_DEAL) errors.dealAmount = WRONG_CURRENCY;
  if (form.initialDebtCurrency === 'USD' && (parseMoney(form.initialDebt) ?? 0) >= MAX_USD_DEBT) errors.initialDebt = WRONG_CURRENCY;
  if (form.creditType && !parseMoney(form.creditLimit)) errors.creditLimit = form.creditType === 'TASK_COUNT' ? 'Nechta ishgacha ekanini yozing' : 'Limit summasini yozing';
  if (form.creditType && !form.creditStartDate) errors.creditStartDate = 'Sanani tanlang';
  return errors;
};
