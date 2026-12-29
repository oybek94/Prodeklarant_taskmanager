import { storableText } from '../utils/storable-json';
import { tashkentDateKey, tashkentParts } from '../utils/tashkent-time';

/** `additionalInfo.changeLog` yozuvi. Faqat server yozadi — brauzerdan kelgani e'tiborga olinmaydi. */
export interface InvoiceChange {
  fieldLabel: string;
  oldValue: string;
  newValue: string;
}
export interface InvoiceChangeEntry extends InvoiceChange {
  changedAt: string;
  at: string;
  by: string;
  userId: number;
}

/** Avto-saqlash har necha soniyada ishlaydi: ketma-ket tahrir bitta yozuvga yig'iladi (jurnalda esa har biri qoladi) */
const MERGE_WINDOW_MS = 10 * 60 * 1000;
const MAX_VALUE_LENGTH = 300;
const MAX_LABEL_LENGTH = 60;
/** Bitta saqlashdan tarixga tushadigan yozuvlar; ortig'i soni bilan belgilanadi (to'liq ro'yxat jurnalda) */
const MAX_ENTRIES_PER_SAVE = 300;

const HEADER_LABELS = {
  invoiceNumber: 'Invoice raqami',
  currency: 'Valyuta',
  contractNumber: 'Shartnoma raqami',
  contractId: 'Shartnoma (ID)',
  totalAmount: 'Jami summa',
  notes: 'Izohlar',
} as const;

const INFO_LABELS: Record<string, string> = {
  paymentTerms: "To'lov shartlari",
  dueDate: 'Muddat',
  poNumber: 'Buyurtma raqami (PO)',
  deliveryTerms: 'Yetkazib berish shartlari',
  vehicleNumber: 'Avtomobil raqami',
  vehicleWeight: "Avtomobil og'irligi",
  loaderWeight: "Yuk tortuvchi og'irligi",
  trailerWeight: "Pritsep og'irligi",
  palletWeight: "Poddon og'irligi",
  trailerNumber: 'Pritsep raqami',
  smrNumber: 'SMR №',
  tirNumber: 'TIR №',
  carrier: 'Tashuvchi',
  shipmentPlace: 'Yuk ortish joyi',
  destination: 'Yetkazib berish manzili',
  origin: 'Kelib chiqishi',
  manufacturer: 'Ishlab chiqaruvchi',
  orderNumber: 'Buyurtma raqami',
  gln: 'GLN',
  harvestYear: 'Hosil yili',
  temperature: 'Harorat',
  documents: 'Hujjatlar',
  customsAddress: "Bo'jxona manzili",
  terms: 'Shartlar',
  tax: 'Soliq',
  discount: 'Chegirma',
  shipping: 'Yetkazish narxi',
  amountPaid: "To'langan summa",
  paymentMethod: "To'lov usuli",
  freightCost: 'Fraxt narxi',
  usdToRubRate: 'USD/RUB kursi',
  customFields: "Qo'shimcha maydonlar",
  specCustomFields: "Spetsifikatsiya qo'shimcha maydonlari",
  packingCustomFields: "Upakovka qo'shimcha maydonlari",
  packagingTypeCodes: 'Qadoq kodlari',
  columnLabels: 'Ustun nomlari',
  visibleColumns: "Ko'rinadigan ustunlar",
  columnOrder: 'Ustunlar tartibi',
  customColumns: "Qo'shimcha ustunlar",
  visibleAdditionalInfoFields: "Ko'rinadigan maydonlar",
  additionalFieldsOrder: 'Maydonlar tartibi',
  fieldPlacement: 'Maydonlar joylashuvi',
  pdfFontSizes: "PDF shrift o'lchamlari",
};

const ITEM_TEXT_LABELS = {
  tnvedCode: 'Код ТН ВЭД',
  pluCode: 'PLU',
  name: 'Наименование товара',
  nameEn: 'Inglizcha nomi',
  packageType: 'Вид упаковки',
  unit: 'Ед. изм.',
  customFields: "Qo'shimcha ustunlar",
} as const;
/** Yorliq va bazadagi kasr aniqligi (schema.prisma) — yaxlitlash farqi o'zgarish deb yozilmasin */
const ITEM_NUMBER_LABELS = {
  quantity: ['Паллеты', 2],
  packagesCount: ['Кол-во упаковки', 2],
  grossWeight: ['Брутто (кг)', 2],
  netWeight: ['Нетто (кг)', 2],
  unitPrice: ['Цена за ед.изм.', 3],
  totalPrice: ['Сумма с НДС', 2],
} as const;

/**
 * Qisqartirilgan standart ustun nomlari (frontend `LEGACY_COLUMN_LABELS`). Eski invoys ochilganda nomni
 * dasturning o'zi almashtiradi — qayta saqlagan xodimning tahriri bo'lib tarixga tushmasin.
 */
const RENAMED_COLUMN_LABELS: Record<string, string> = {
  'Код ТН ВЭД': 'ТН ВЭД',
  'Код PLU': 'PLU',
  'Наименование товара': 'Наименование',
  'Вид упаковки': 'Упаковка',
  'Кол-во упаковки': 'Кол-во уп.',
  'Ед. изм.': 'Ед.',
  'Брутто (кг)': 'Брутто',
  'Нетто (кг)': 'Нетто',
  'Мест': 'Паллеты',
  'Цена за ед.изм.': 'Цена',
};

type Row = Partial<Record<keyof typeof ITEM_TEXT_LABELS | keyof typeof ITEM_NUMBER_LABELS, unknown>> & { orderIndex?: number };
export interface InvoiceSnapshot extends Partial<Record<keyof typeof HEADER_LABELS, unknown>> {
  date?: Date | string | null;
  additionalInfo?: unknown;
  items?: Row[];
}

/** Kalitlar tartiblanadi (jsonb tartibni saqlamaydi), ichki bo'sh qiymatlar tashlanadi */
const canonical = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(canonical);
  if (typeof value !== 'object' || value === null) return value;
  return Object.fromEntries(
    Object.entries(value).filter(([, inner]) => inner != null).sort(([a], [b]) => (a < b ? -1 : 1)).map(([key, inner]) => [key, canonical(inner)]),
  );
};
/** To'liq matn: qisqartirish faqat ko'rsatishda, aks holda uzun matn oxiridagi o'zgarish sezilmay qolardi */
const text = (value: unknown): string => {
  if (value == null || value === 0) return '';
  if (typeof value !== 'object') return String(value).trim();
  const json = JSON.stringify(canonical(value));
  return json === '[]' || json === '{}' ? '' : json;
};
/** Uzun qiymatdan aynan farq boshlangan joyni ko'rsatadi */
const excerpt = (value: string, other: string): string => {
  if (value.length <= MAX_VALUE_LENGTH) return value || '—';
  let start = 0;
  while (start < value.length && value[start] === other[start]) start++;
  start = Math.max(0, Math.min(start - 40, value.length - MAX_VALUE_LENGTH));
  // Kesish emoji o'rtasiga tushsa, invoys saqlanmay qolmasin
  return `${start > 0 ? '…' : ''}${storableText(value.slice(start, start + MAX_VALUE_LENGTH))}${start + MAX_VALUE_LENGTH < value.length ? '…' : ''}`;
};
/** Bo'sh va 0 bir xil: og'irlik kiritilmasa bazada null, formada 0 */
const amount = (value: unknown, scale: number): string => {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) && parsed !== 0 ? String(Number(parsed.toFixed(scale))) : '';
};
const dateKey = (value: unknown): string => {
  const parsed = new Date(value as string | Date);
  return Number.isNaN(parsed.getTime()) ? '' : tashkentDateKey(parsed);
};
const asRecord = (value: unknown): Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {};

const currentColumnLabels = (value: unknown): Record<string, unknown> =>
  Object.fromEntries(Object.entries(asRecord(value)).map(([key, label]) => [key, RENAMED_COLUMN_LABELS[String(label).trim()] ?? label]));

/** Qo'shilgan yoki o'chirilgan tovar: narx va og'irligi ham izda qolsin */
const describe = (row: Row): string =>
  [excerpt(text(row.name), ''), `нетто ${amount(row.netWeight, 2) || 0}`, `цена ${amount(row.unitPrice, 3) || 0}`, `сумма ${amount(row.totalPrice, 2) || 0}`].join(', ');

/** `next` da undefined bo'lgan maydon saqlashda ham o'zgarmaydi — solishtirilmaydi. */
export function diffInvoice(prev: InvoiceSnapshot, next: InvoiceSnapshot): InvoiceChange[] {
  const changes: InvoiceChange[] = [];
  const compare = (fieldLabel: string, before: string, after: string): void => {
    if (before !== after) changes.push({ fieldLabel, oldValue: excerpt(before, after), newValue: excerpt(after, before) });
  };

  if (next.date != null) compare('Sana', dateKey(prev.date), dateKey(next.date));
  for (const [key, label] of Object.entries(HEADER_LABELS) as [keyof typeof HEADER_LABELS, string][]) {
    if (next[key] === undefined) continue;
    if (key === 'totalAmount') compare(label, amount(prev[key], 2), amount(next[key], 2));
    else compare(label, text(prev[key]), text(next[key]));
  }
  const prevInfo = asRecord(prev.additionalInfo);
  const nextInfo = asRecord(next.additionalInfo);
  // Ro'yxatda yo'q kalit ham (schema passthrough) yoziladi. Old qo'shimcha: brauzer kalitni
  // "Jami summa" deb nomlab, haqiqiy maydon yozuviga aralashtira olmasin
  for (const key of Object.keys(nextInfo)) {
    if (key === 'changeLog' || nextInfo[key] === undefined) continue;
    const label = Object.prototype.hasOwnProperty.call(INFO_LABELS, key) ? INFO_LABELS[key] : `Boshqa maydon: ${storableText(key.slice(0, MAX_LABEL_LENGTH))}`;
    if (key === 'columnLabels') compare(label, text(currentColumnLabels(prevInfo[key])), text(currentColumnLabels(nextInfo[key])));
    else compare(label, text(prevInfo[key]), text(nextInfo[key]));
  }

  const before = prev.items ?? [];
  const after = (next.items ?? []).map((row, index) => ({ row, order: row.orderIndex ?? index })).sort((a, b) => a.order - b.order).map(({ row }) => row);
  for (let i = 0; i < Math.max(before.length, after.length); i++) {
    const title = `Tovar ${i + 1}`;
    const [was, now] = [before[i], after[i]];
    if (!was) { changes.push({ fieldLabel: title, oldValue: '—', newValue: `Qo'shildi: ${describe(now)}` }); continue; }
    if (!now) { changes.push({ fieldLabel: title, oldValue: describe(was), newValue: "O'chirildi" }); continue; }
    for (const [key, label] of Object.entries(ITEM_TEXT_LABELS) as [keyof typeof ITEM_TEXT_LABELS, string][]) {
      compare(`${title} — ${label}`, text(was[key]), text(now[key]));
    }
    for (const [key, [label, scale]] of Object.entries(ITEM_NUMBER_LABELS) as [keyof typeof ITEM_NUMBER_LABELS, readonly [string, number]][]) {
      compare(`${title} — ${label}`, amount(was[key], scale), amount(now[key], scale));
    }
  }
  return changes;
}

const two = (value: number): string => String(value).padStart(2, '0');
const formatTashkent = (at: Date): string => {
  const p = tashkentParts(at);
  return `${two(p.day)}.${two(p.month + 1)}.${p.year} ${two(p.hour)}:${two(at.getUTCMinutes())}`;
};

/** Mavjud (bazadagi) tarixga yangi o'zgarishlarni qo'shadi; oldingi yozuvlar hech qachon o'chirilmaydi. */
export function appendInvoiceChanges(
  existing: unknown,
  changes: InvoiceChange[],
  actor: { id: number; name: string },
  now: Date = new Date(),
): unknown[] {
  const log: unknown[] = Array.isArray(existing) ? [...existing] : [];
  const lastIndex = new Map<unknown, number>(log.map((entry, index) => [asRecord(entry).fieldLabel, index]));
  const recorded = changes.slice(0, MAX_ENTRIES_PER_SAVE);
  if (changes.length > recorded.length) {
    recorded.push({ fieldLabel: "Boshqa o'zgarishlar", oldValue: '—', newValue: `yana ${changes.length - recorded.length} ta (to'liq ro'yxat: Sozlamalar → Jurnal)` });
  }
  for (const change of recorded) {
    const index = lastIndex.get(change.fieldLabel) ?? -1;
    const last = asRecord(log[index]);
    const mergeable =
      // Qisqartirilgan qiymatlar birlashtirilmaydi: parchalar turli joydan olingan bo'lishi mumkin
      change.oldValue.length < MAX_VALUE_LENGTH && change.newValue.length < MAX_VALUE_LENGTH &&
      last.userId === actor.id && last.newValue === change.oldValue && last.oldValue !== change.newValue &&
      typeof last.at === 'string' && now.getTime() - new Date(last.at).getTime() <= MERGE_WINDOW_MS;
    const entry: InvoiceChangeEntry = {
      ...change,
      oldValue: mergeable ? String(last.oldValue) : change.oldValue,
      changedAt: formatTashkent(now),
      at: mergeable ? String(last.at) : now.toISOString(),
      by: actor.name,
      userId: actor.id,
    };
    if (mergeable) log[index] = entry;
    else lastIndex.set(change.fieldLabel, log.push(entry) - 1);
  }
  return log;
}
