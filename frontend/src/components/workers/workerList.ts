import { money, type Currency } from '../profile/profileText';
import type { EditableWorker } from './WorkerWindow';

export interface WorkerRow extends EditableWorker {
  active: boolean;
  /** Mavsum boshidan qolgan haq, `salaryCurrency` da. null: server hisoblay olmadi */
  left: number | null;
  salaryCurrency: Currency;
}

export type WorkerSort = 'name-asc' | 'name-desc' | 'left-desc' | 'left-asc';
export const SORTS: { value: WorkerSort; label: string }[] = [
  { value: 'left-desc', label: "Qolgan haqi ko'pi birinchi" },
  { value: 'left-asc', label: 'Qolgan haqi kami birinchi' },
  { value: 'name-asc', label: 'Ismi: A dan Z ga' },
  { value: 'name-desc', label: 'Ismi: Z dan A ga' },
];

/** Ro'yxat holati: xodimni ochib qaytganda o'z joyida turadi (Mijozlar va Lidlar bilan bir xil) */
export interface WorkerView { search: string; archived: boolean; role: string; sort: WorkerSort }
const DEFAULT_VIEW: WorkerView = { search: '', archived: false, role: '', sort: 'left-desc' };
const STORAGE_KEY = 'workers_view';
export const loadView = (): WorkerView => {
  try {
    return { ...DEFAULT_VIEW, ...(JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? '{}') as Partial<WorkerView>) };
  } catch {
    return DEFAULT_VIEW;
  }
};
export const saveView = (view: WorkerView): void => sessionStorage.setItem(STORAGE_KEY, JSON.stringify(view));

/** Filiali yozilmagan xodim hamma filialni ko'radi: "—" buni yashirib qo'yardi */
export const branchLabel = ({ branch }: EditableWorker): string => branch?.name ?? 'Barcha filiallar';

const plain = (text: string): string => text.toLowerCase().replace(/['‘’ʻʼ`]/g, '');
const digits = (text: string): string => text.replace(/\D/g, '');

const matches = (worker: WorkerRow, search: string): boolean => {
  const text = plain(`${worker.name} ${branchLabel(worker)}`);
  const number = digits(search);
  // "90 123-45-67" ham, "+998901234567" ham topadi; ism ichidagi bitta-ikkita raqam telefon emas
  if (number.length >= 3 && /^[\d\s()+-]+$/.test(search.trim())) return digits(worker.phone ?? '').includes(number);
  return plain(search).split(/\s+/).filter(Boolean).every((word) => text.includes(word));
};

export const findWorkers = (workers: WorkerRow[], { search, archived, role }: Omit<WorkerView, 'sort'>): WorkerRow[] =>
  workers.filter((worker) => worker.active !== archived && (!role || worker.role === role) && matches(worker, search));

/** Faqat tartib uchun: dollar va so'mdagi haq taxminiy kursda solishtiriladi, ko'rsatiladigan summaga ta'sir qilmaydi */
const weight = ({ left, salaryCurrency }: WorkerRow): number | null => (left === null ? null : salaryCurrency === 'USD' ? left * 12_000 : left);

export function sortWorkers(workers: WorkerRow[], sort: WorkerSort): WorkerRow[] {
  const [field, order] = sort.split('-');
  const sign = order === 'asc' ? 1 : -1;
  const byName = (a: WorkerRow, b: WorkerRow) => a.name.localeCompare(b.name);
  return [...workers].sort((a, b) => {
    if (field === 'name') return sign * byName(a, b);
    const [x, y] = [weight(a), weight(b)];
    // Hisoblanmagani tartibga qaramay oxirida
    if (x === null || y === null) return Number(x === null) - Number(y === null) || byName(a, b);
    return sign * (x - y) || byName(a, b);
  });
}

const CURRENCIES: Currency[] = ['UZS', 'USD'];
/** Valyutalar qo'shilmaydi: "3 000 000 so'm va 200 $" */
const sums = (workers: WorkerRow[]): string =>
  CURRENCIES
    .map((currency) => ({ currency, sum: workers.reduce((total, w) => (w.salaryCurrency === currency ? total + Math.abs(w.left ?? 0) : total), 0) }))
    .filter(({ sum }) => sum > 0)
    .map(({ sum, currency }) => money(sum, currency))
    .join(' va ') || money(0);

/** Kimga qancha to'lash kerak. Arxivdagi xodimning haqi ham kiradi: ishdan chiqqani qarzni yopmaydi */
export function payables(workers: WorkerRow[]) {
  const owed = workers.filter(({ left }) => left !== null && left > 0);
  const archived = owed.filter(({ active }) => !active);
  const overpaid = workers.filter(({ left }) => left !== null && left < 0);
  return {
    total: sums(owed),
    count: owed.length,
    archived: archived.length > 0 ? { total: sums(archived), count: archived.length } : null,
    overpaid: overpaid.length > 0 ? { total: sums(overpaid), count: overpaid.length } : null,
    unknown: workers.filter(({ left }) => left === null).length,
  };
}
