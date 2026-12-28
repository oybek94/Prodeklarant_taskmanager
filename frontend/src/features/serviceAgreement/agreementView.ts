import { formatAmount } from '../../utils/currencyFormatting';
import { STATUS_LABEL, type AgreementStatus, type AgreementSummary } from './types';

export const STATUS_FILTERS: { value: '' | AgreementStatus; label: string }[] = [
  { value: '', label: 'Barchasi' },
  ...(['ACTIVE', 'DRAFT', 'TERMINATED'] as const).map((value) => ({ value, label: STATUS_LABEL[value] })),
];

/** Ro'yxat holati: shartnomani ochib qaytganda o'z joyida turadi */
export interface AgreementView { search: string; status: '' | AgreementStatus; page: number }
const DEFAULT_VIEW: AgreementView = { search: '', status: '', page: 1 };
const STORAGE_KEY = 'agreements_view';

export const loadView = (): AgreementView => {
  try {
    return { ...DEFAULT_VIEW, ...(JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? '{}') as Partial<AgreementView>) };
  } catch {
    return DEFAULT_VIEW;
  }
};
export const saveView = (view: AgreementView): void => sessionStorage.setItem(STORAGE_KEY, JSON.stringify(view));

/** Bitta BYuD narxi va, BHM hisobida bo'lsa, uning hozirgi so'mdagi qiymati */
export const tariffText = (a: AgreementSummary, bhmUzs: number): { main: string; note?: string } => {
  if (a.pricingMode === 'FIXED') return { main: a.mainTariffUzs ? formatAmount(Number(a.mainTariffUzs), 'UZS') : '—' };
  const bhm = Number(a.mainTariffBhm);
  return { main: `${bhm} BHM`, note: bhmUzs && bhm ? formatAmount(Math.round(bhm * bhmUzs), 'UZS') : undefined };
};

/** Oldindan to'lovda qarz yig'ilmaydi: eski yozuvda limit qolgan bo'lsa ham ko'rsatilmaydi */
export const limitText = (a: AgreementSummary): string | undefined =>
  a.paymentModel !== 'PREPAID' && Number(a.creditLimit) > 0 ? `Limit ${formatAmount(Number(a.creditLimit), 'UZS')}` : undefined;
