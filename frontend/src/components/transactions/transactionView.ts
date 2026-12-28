import type { PaymentMethod, TransactionType } from './types';

export const PAGE_SIZE = 50;

/** Ro'yxat holati: boshqa bo'limga o'tib qaytganda o'z joyida turadi */
export interface TransactionView {
  search: string;
  type: '' | TransactionType;
  clientId: string;
  workerId: string;
  paymentMethod: '' | PaymentMethod;
  startDate: string;
  endDate: string;
  page: number;
}
export const EMPTY_VIEW: TransactionView = { search: '', type: '', clientId: '', workerId: '', paymentMethod: '', startDate: '', endDate: '', page: 1 };
const STORAGE_KEY = 'transactions_view';

export const loadView = (): TransactionView => {
  try {
    return { ...EMPTY_VIEW, ...(JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? '{}') as Partial<TransactionView>) };
  } catch {
    return EMPTY_VIEW;
  }
};
export const saveView = (view: TransactionView): void => sessionStorage.setItem(STORAGE_KEY, JSON.stringify(view));

/** So'rov parametrlari: faqat to'ldirilgan filtrlar */
export const listParams = ({ page, ...filters }: TransactionView): Record<string, string | number> => ({
  page,
  limit: PAGE_SIZE,
  ...Object.fromEntries(Object.entries(filters).filter(([, value]) => value !== '')),
});

/** Telefonda "Filtr" tugmasi ortida turgan filtrlardan nechtasi tanlangan */
export const panelFilterCount = ({ clientId, workerId, paymentMethod, startDate, endDate }: TransactionView): number =>
  [clientId, workerId, paymentMethod, startDate, endDate].filter(Boolean).length;
