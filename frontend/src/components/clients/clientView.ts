export type ClientSortField = 'createdAt' | 'name' | 'price' | 'debt';
export interface ClientSort { sortField: ClientSortField; sortOrder: 'asc' | 'desc' }
export type DebtFilter = '' | 'yes' | 'no';

export const DEBT_FILTERS: { value: DebtFilter; label: string }[] = [
  { value: '', label: 'Barchasi' },
  { value: 'yes', label: 'Qarzdorlar' },
  { value: 'no', label: "Qarzi yo'qlar" },
];

/** Ro'yxatning to'liq holati: boshqa sahifaga o'tib qaytganda o'z joyida turadi */
export interface ClientView extends ClientSort {
  search: string;
  debt: DebtFilter;
  owner: string;
  page: number;
}
const DEFAULT_VIEW: ClientView = { search: '', debt: '', owner: '', page: 1, sortField: 'createdAt', sortOrder: 'desc' };
const STORAGE_KEY = 'clients_view';

export const loadView = (): ClientView => {
  try {
    return { ...DEFAULT_VIEW, ...(JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? '{}') as Partial<ClientView>) };
  } catch {
    return DEFAULT_VIEW;
  }
};
export const saveView = (view: ClientView): void => sessionStorage.setItem(STORAGE_KEY, JSON.stringify(view));

/** Tor ekranda jadval sarlavhasi yo'q: tartib ro'yxatdan tanlanadi */
export const SORT_OPTIONS: { value: `${ClientSortField}-${ClientSort['sortOrder']}`; label: string; money?: boolean }[] = [
  { value: 'createdAt-desc', label: 'Yangilari birinchi' },
  { value: 'name-asc', label: "Nomi bo'yicha" },
  { value: 'debt-desc', label: "Qarzi ko'pi birinchi", money: true },
  { value: 'price-desc', label: 'Narxi balandi birinchi', money: true },
];
