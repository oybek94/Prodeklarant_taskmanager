import type { LeadStage, Prisma } from '@prisma/client';
import { leadDueFilter } from './lead-due';

/** Sotuv bosqichlari tartibi — sahifadagi tablar bilan bir xil. Enum nomi bo'yicha alifbo tartibi foydalanuvchiga tushunarsiz edi */
const STAGE_ORDER: LeadStage[] = ['COLD', 'IN_PROGRESS', 'MEETING', 'FOLLOW_UP', 'CLOSED_WON', 'CLOSED_LOST', 'WRONG_NUMBER', 'UNREACHABLE'];

/** Xotirada saralanadigan ustunlar (bo'sh qiymat doim oxirida) */
const MEMORY_SORT = ['companyName', 'region', 'estimatedExportVolume', 'exportedCountries', 'partners', 'stage'] as const;
export type LeadSortField = (typeof MEMORY_SORT)[number];
export const isMemorySort = (field: unknown): field is LeadSortField => MEMORY_SORT.includes(field as LeadSortField);

type SortableLead = Record<Exclude<LeadSortField, 'stage'>, string | null> & { stage: LeadStage };

/** Hajm — fura soni, matn bo'lib saqlanadi (eski yozuvlarda birligi bilan): "100", "100 tonna", "1 200,5". Boshidagi son olinadi, son bo'lmasa — null */
export const parseVolume = (value: string | null): number | null => {
  const match = /^\s*(\d[\d\s]*(?:[.,]\d+)?)/.exec(value ?? '');
  return match ? Number(match[1].replace(/\s/g, '').replace(',', '.')) : null;
};

/** Filtr: low — 10 dan kam, medium — 10–30, high — 30 dan ko'p. Berilmasa hammasi o'tadi */
export const matchesVolume = (kind: unknown) => (lead: { estimatedExportVolume: string | null }): boolean => {
  if (kind !== 'low' && kind !== 'medium' && kind !== 'high') return true;
  const volume = parseVolume(lead.estimatedExportVolume);
  if (volume === null) return false;
  if (kind === 'low') return volume < 10;
  return kind === 'medium' ? volume <= 30 && volume >= 10 : volume > 30;
};

const sortKey = (lead: SortableLead, field: LeadSortField): string | number | null => {
  if (field === 'stage') return STAGE_ORDER.indexOf(lead.stage);
  if (field === 'estimatedExportVolume') return parseVolume(lead.estimatedExportVolume);
  return lead[field]?.trim().toLowerCase() || null;
};

export const compareLeads = (field: LeadSortField, order: 'asc' | 'desc') => (a: SortableLead, b: SortableLead): number => {
  const [x, y] = [sortKey(a, field), sortKey(b, field)];
  if (x === y) return 0;
  if (x === null) return 1;
  if (y === null) return -1;
  return (x < y ? -1 : 1) * (order === 'asc' ? 1 : -1);
};

const APOSTROPHES = /['’‘ʻʼ`]/g;
/** "Farg'ona" bazada turli tutuq belgisi bilan yoki umuman belgisiz ("Fargona") yozilgan bo'lishi mumkin */
export const regionVariants = (region: string): string[] => {
  const variants = ["'", '’', '‘', 'ʻ', 'ʼ', '`', ''].map((mark) => region.replace(APOSTROPHES, mark));
  return [...new Set(variants)];
};

/** Ro'yxat va tablardagi sonlar uchun bitta shart (hajm bundan tashqari — matchesVolume) */
export const leadListWhere = (query: Record<string, unknown>, now: Date): Prisma.LeadWhereInput => {
  const text = (key: string): string => (typeof query[key] === 'string' ? (query[key] as string).trim() : '');
  const like = (value: string) => ({ contains: value, mode: 'insensitive' as const });
  const and: Prisma.LeadWhereInput[] = [];

  const stage = STAGE_ORDER.find((key) => key === query.stage);
  if (stage) and.push({ stage });
  // "none" — hech kimga biriktirilmagan
  if (query.assignedToId === 'none') and.push({ assignedToId: null });
  else if (Number(query.assignedToId) > 0) and.push({ assignedToId: Number(query.assignedToId) });

  if (text('region')) and.push({ OR: regionVariants(text('region')).map((region) => ({ region: like(region) })) });
  if (text('productType')) and.push({ productType: like(text('productType')) });
  if (text('exportedCountries')) and.push({ exportedCountries: like(text('exportedCountries')) });
  if (text('partners')) and.push({ partners: like(text('partners')) });
  if (text('search')) {
    const search = like(text('search'));
    and.push({ OR: [{ companyName: search }, { inn: search }, { phone: search }, { contactPerson: search }, { region: search }, { district: search }] });
  }
  if (query.reminder === 'due' || query.reminder === 'rest') and.push(leadDueFilter(query.reminder, now));
  return { AND: and };
};
