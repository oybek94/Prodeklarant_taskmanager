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

const MAX_ENTRIES = 1000;
/** Avto-saqlash har necha soniyada ishlaydi: ketma-ket tahrir bitta yozuvga yig'iladi (jurnalda esa har biri qoladi) */
const MERGE_WINDOW_MS = 10 * 60 * 1000;
const MAX_VALUE_LENGTH = 300;

const HEADER_LABELS = {
  invoiceNumber: 'Invoice raqami',
  currency: 'Valyuta',
  contractNumber: 'Shartnoma raqami',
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
};

const ITEM_TEXT_LABELS = {
  tnvedCode: 'Код ТН ВЭД',
  pluCode: 'PLU',
  name: 'Наименование товара',
  packageType: 'Вид упаковки',
  unit: 'Ед. изм.',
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

type Row = Partial<Record<keyof typeof ITEM_TEXT_LABELS | keyof typeof ITEM_NUMBER_LABELS, unknown>> & { orderIndex?: number };
export interface InvoiceSnapshot extends Partial<Record<keyof typeof HEADER_LABELS, unknown>> {
  date?: Date | string | null;
  additionalInfo?: unknown;
  items?: Row[];
}

const text = (value: unknown): string => (value == null ? '' : String(value).trim().slice(0, MAX_VALUE_LENGTH));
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

/** `next` da undefined bo'lgan maydon saqlashda ham o'zgarmaydi — solishtirilmaydi. */
export function diffInvoice(prev: InvoiceSnapshot, next: InvoiceSnapshot): InvoiceChange[] {
  const changes: InvoiceChange[] = [];
  const compare = (fieldLabel: string, before: string, after: string): void => {
    if (before !== after) changes.push({ fieldLabel, oldValue: before || '—', newValue: after || '—' });
  };

  if (next.date != null) compare('Sana', dateKey(prev.date), dateKey(next.date));
  for (const [key, label] of Object.entries(HEADER_LABELS) as [keyof typeof HEADER_LABELS, string][]) {
    if (next[key] === undefined) continue;
    if (key === 'totalAmount') compare(label, amount(prev[key], 2), amount(next[key], 2));
    else compare(label, text(prev[key]), text(next[key]));
  }
  const prevInfo = asRecord(prev.additionalInfo);
  const nextInfo = asRecord(next.additionalInfo);
  for (const [key, label] of Object.entries(INFO_LABELS)) {
    if (nextInfo[key] !== undefined) compare(label, text(prevInfo[key]), text(nextInfo[key]));
  }

  const before = prev.items ?? [];
  const after = (next.items ?? []).map((row, index) => ({ row, order: row.orderIndex ?? index })).sort((a, b) => a.order - b.order).map(({ row }) => row);
  for (let i = 0; i < Math.max(before.length, after.length); i++) {
    const title = `Tovar ${i + 1}`;
    const [was, now] = [before[i], after[i]];
    if (!was) { changes.push({ fieldLabel: title, oldValue: '—', newValue: `Qo'shildi: ${text(now.name)}` }); continue; }
    if (!now) { changes.push({ fieldLabel: title, oldValue: text(was.name) || '—', newValue: "O'chirildi" }); continue; }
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
  for (const change of changes) {
    let index = -1;
    for (let i = log.length - 1; i >= 0 && index < 0; i--) {
      if (asRecord(log[i]).fieldLabel === change.fieldLabel) index = i;
    }
    const last = asRecord(log[index]);
    const mergeable =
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
    else log.push(entry);
  }
  return log.slice(-MAX_ENTRIES);
}
