import type { LeadSort, SortField } from './LeadTable';
import { STAGES, type LeadStage } from './leadStages';

/** Tablar: bosqichlar va "Bugun qo'ng'iroq" (bugungi hamda kechikkan qo'ng'iroqlar) */
export type LeadTab = LeadStage | 'ALL' | 'DUE';
export const TABS: { key: LeadTab; label: string }[] = [
  { key: 'ALL', label: 'Barchasi' },
  { key: 'DUE', label: "Bugun qo'ng'iroq" },
  ...STAGES,
];
export const isTab = (value: unknown): value is LeadTab => TABS.some((tab) => tab.key === value);

/** Matnli filtrlar: yozish to'xtagach qo'llanadi */
export const TEXT_FILTERS = ['search', 'country', 'partners'] as const;
export type TextFilters = Record<(typeof TEXT_FILTERS)[number], string>;

export interface LeadFilters extends TextFilters {
  seller: string;
  region: string;
  volume: string;
}
export const NO_FILTERS: LeadFilters = { search: '', country: '', partners: '', seller: '', region: '', volume: '' };

/** Ro'yxatning to'liq holati: lid ichiga kirib qaytganda o'z joyida turadi */
export interface LeadView extends LeadFilters, LeadSort {
  tab: LeadTab;
  page: number;
  limit: number;
}
const DEFAULT_VIEW: LeadView = { ...NO_FILTERS, tab: 'ALL', page: 1, limit: 25, sortField: '', sortOrder: 'asc' };
const SORT_FIELDS: SortField[] = ['companyName', 'region', 'estimatedExportVolume', 'stage', 'nextCallAt'];
const STORAGE_KEY = 'leads_view';

/** `linked` — havoladagi bosqich (CRM voronkasi): oldingi filtrlar aralashmaydi, aks holda son mos kelmaydi */
export const loadView = (linked: string | null): LeadView => {
  if (isTab(linked)) return { ...DEFAULT_VIEW, tab: linked };
  try {
    const saved = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? '{}') as Partial<LeadView>;
    return {
      ...DEFAULT_VIEW,
      ...saved,
      tab: isTab(saved.tab) ? saved.tab : 'ALL',
      sortField: SORT_FIELDS.find((field) => field === saved.sortField) ?? '',
    };
  } catch {
    return DEFAULT_VIEW;
  }
};
export const saveView = (view: LeadView): void => sessionStorage.setItem(STORAGE_KEY, JSON.stringify(view));

/** Ro'yxat va tablardagi sonlar uchun bitta filtr */
export const filterParams = (view: LeadFilters): Record<string, string> => {
  const params = {
    search: view.search, assignedToId: view.seller, region: view.region,
    exportVolume: view.volume, exportedCountries: view.country, partners: view.partners,
  };
  return Object.fromEntries(Object.entries(params).filter(([, value]) => value.trim()));
};
