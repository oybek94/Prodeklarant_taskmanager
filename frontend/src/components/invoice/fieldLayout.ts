import { normalizeText } from '../../utils/textNormalize';
import { DEFAULT_ORIGIN_RU } from './pdf/pdfFixedTranslations';
import { PDF_LABELS } from './pdf/pdfI18n';
import type { CustomField, ViewTab } from './types';

/**
 * "Дополнительная информация" maydonlari hujjatda qayerda va qanday chiqishi. Sahifa, PDF (ruscha,
 * inglizcha, botniki) va sozlash oynasi — hammasi shu yerdan oladi.
 *
 * Joyi xodim belgilagan bo'lsa o'sha, bo'lmasa standart: Урожай va xodim qo'shgan maydonlar
 * (Калибр, Квант...) tovarlar jadvali OSTIDA kataklarda, qolgani TEPASIDA ro'yxatda.
 */
export type FieldPlacement =
  /** Jadval tepasidagi ro'yxat */
  | 'top'
  /** Jadval ostidagi katak */
  | 'cell'
  /** Jadval ostida, butun qatorni egallagan katak */
  | 'row';

export interface FieldLayout {
  /** Maydonlar tartibi (`layoutKey`); eski invoyslarda `custom_<id>` ham uchraydi */
  order: string[];
  /** Faqat standart joyidan ko'chirilganlari */
  placement: Record<string, FieldPlacement>;
}

export const DEFAULT_FIELD_LAYOUT: FieldLayout = { order: [], placement: {} };

/** Standart tartib */
const BASE_FIELDS = [
  'deliveryTerms', 'vehicleNumber', 'customsAddress',
  'shipmentPlace', 'destination', 'origin', 'manufacturer', 'orderNumber', 'gln', 'temperature', 'harvestYear',
] as const;
export type BaseFieldKey = (typeof BASE_FIELDS)[number];
/** Eski saqlangan tartiblarda yo'q: ular doim ro'yxat boshida turgan */
const LEAD_FIELDS: readonly string[] = BASE_FIELDS.slice(0, 3);

export interface LayoutField {
  /** Asosiy maydon nomi, `custom_<id>` yoki `packing_<id>` — "ko'z" belgisi va tarjima shu kalit bilan */
  key: string;
  /** Joylashuv kaliti. Xodim maydonida id emas, YORLIQ: id har invoysda boshqa, joylashuv esa shartnoma bo'yicha eslanadi */
  layoutKey: string;
  /** Ruscha */
  label: string;
  value: string;
  placement: FieldPlacement;
}

type FieldValues = Partial<Record<BaseFieldKey, string | null>>;

const isPlacement = (value: unknown): value is FieldPlacement => value === 'top' || value === 'cell' || value === 'row';

/** Invoysning additionalInfo'sidan (yoki serverdan) kelgan joylashuv; yaroqsizi tashlanadi */
export const readFieldLayout = (info: { additionalFieldsOrder?: unknown; fieldPlacement?: unknown } | null | undefined): FieldLayout => {
  const { additionalFieldsOrder: order, fieldPlacement: placement } = info ?? {};
  return {
    order: Array.isArray(order) ? order.filter((key): key is string => typeof key === 'string') : [],
    placement: typeof placement === 'object' && placement !== null
      ? Object.fromEntries(Object.entries(placement).filter((entry): entry is [string, FieldPlacement] => isPlacement(entry[1])))
      : {},
  };
};

/** Ikki joylashuv bir xilmi: solishtirish uchun matn */
export const fieldLayoutKey = ({ order, placement }: FieldLayout): string =>
  JSON.stringify([order, Object.entries(placement).sort(([a], [b]) => (a < b ? -1 : 1))]);

const defaultPlacement = (key: string): FieldPlacement =>
  key === 'harvestYear' || key.startsWith('custom_') ? 'cell' : 'top';

/** Yorliqdan joylashuv kaliti; bir xil yorliqli ikkinchi maydon alohida kalit oladi */
const labelKeys = (prefix: 'custom' | 'packing', fields: CustomField[]): string[] => {
  const seen = new Map<string, number>();
  return fields.map(({ label }) => {
    const key = `${prefix}:${normalizeText(label ?? '').trim().toLowerCase()}`;
    const count = (seen.get(key) ?? 0) + 1;
    seen.set(key, count);
    return count === 1 ? key : `${key}#${count}`;
  });
};

const fieldsInDefaultOrder = (form: FieldValues, customFields: CustomField[], packingCustomFields: CustomField[]): Omit<LayoutField, 'placement'>[] => {
  const own = (prefix: 'custom' | 'packing', fields: CustomField[]) => {
    const keys = labelKeys(prefix, fields);
    return fields.map((field, index) => ({
      key: `${prefix}_${field.id}`, layoutKey: keys[index], label: field.label, value: String(field.value || ''),
    }));
  };
  return [
    ...BASE_FIELDS.map((key) => ({
      key, layoutKey: key, label: PDF_LABELS.ru[key],
      // Kelib chiqish bo'sh bo'lsa ham hujjatda standart qiymat chiqadi
      value: String(form[key] || (key === 'origin' ? DEFAULT_ORIGIN_RU : '')),
    })),
    ...own('custom', customFields),
    ...own('packing', packingCustomFields),
  ];
};

/**
 * To'liq tartib: saqlangani + unda yo'q maydonlar standart joyida. Shu invoysda yo'q yorliqlar ham
 * qoladi — shartnomaning boshqa invoysida o'sha maydon yana qo'shilsa, o'z o'rniga tushadi.
 */
const fullOrder = (fields: { key: string; layoutKey: string }[], saved: string[]): string[] => {
  const known = [...new Set(saved.map((key) => fields.find((field) => field.key === key)?.layoutKey ?? key))]
    .filter((key) => !key.startsWith('custom_'));
  const missing = fields.map((field) => field.layoutKey).filter((key) => !known.includes(key));
  return [
    ...missing.filter((key) => LEAD_FIELDS.includes(key)),
    ...known,
    ...missing.filter((key) => !LEAD_FIELDS.includes(key)),
  ];
};

interface LayoutSource {
  form: FieldValues;
  customFields: CustomField[];
  packingCustomFields: CustomField[];
  layout?: FieldLayout;
}

/** Hamma maydon (bo'shi va yashirilgani ham), tartibi va joyi bilan */
export const layoutFields = ({ form, customFields, packingCustomFields, layout = DEFAULT_FIELD_LAYOUT }: LayoutSource): LayoutField[] => {
  const fields = fieldsInDefaultOrder(form, customFields, packingCustomFields);
  return fullOrder(fields, layout.order).flatMap((layoutKey) =>
    fields
      .filter((field) => field.layoutKey === layoutKey)
      .map((field) => ({ ...field, placement: layout.placement[layoutKey] ?? defaultPlacement(field.key) })));
};

export interface DocumentFields {
  /** Jadval tepasidagi ro'yxat */
  top: LayoutField[];
  /** Jadval ostidagi kataklar */
  cells: LayoutField[];
}

/** Hujjatda chiqadigan (to'ldirilgan va yashirilmagan) maydonlar */
export const documentFields = ({ viewTab, isVisible, ...source }: LayoutSource & {
  viewTab: ViewTab;
  isVisible: (key: string) => boolean;
}): DocumentFields => {
  // Упаковочный лист maydonlari — faqat shu tabda
  const drawn = layoutFields({ ...source, packingCustomFields: viewTab === 'packing' ? source.packingCustomFields : [] })
    .filter((field) => field.value && isVisible(field.key));
  return {
    top: drawn.filter((field) => field.placement === 'top'),
    cells: drawn.filter((field) => field.placement !== 'top'),
  };
};

/**
 * Maydonni ko'chiradi: joyini va (berilsa) `target` ga nisbatan o'rnini o'zgartiradi.
 * `fields` — `layoutFields` natijasi.
 */
export const moveField = (
  layout: FieldLayout,
  fields: LayoutField[],
  moved: LayoutField,
  placement: FieldPlacement,
  target?: { layoutKey: string; side: 'before' | 'after' },
): FieldLayout => {
  const { [moved.layoutKey]: _previous, ...others } = layout.placement;
  const nextPlacement = placement === defaultPlacement(moved.key) ? others : { ...others, [moved.layoutKey]: placement };
  if (!target || target.layoutKey === moved.layoutKey) return { ...layout, placement: nextPlacement };

  const order = fullOrder(fields, layout.order).filter((key) => key !== moved.layoutKey);
  order.splice(order.indexOf(target.layoutKey) + (target.side === 'after' ? 1 : 0), 0, moved.layoutKey);
  return { order, placement: nextPlacement };
};

const MAX_CELLS_PER_ROW = 4;
/** Bundan uzun qiymat (masalan manzil) tor katakda ko'p qatorga bo'linib ketadi — u o'zi butun qatorni oladi */
const LONG_VALUE = 40;
export const isLongValue = (value: string): boolean => value.length > LONG_VALUE;

/** Yonma-yon kataklarni qatorlarga teng taqsimlaydi (5 ta → 3 + 2, 6 ta → 3 + 3), uzunlari oxirida alohida */
const evenRows = <T extends { value: string }>(cells: T[], maxPerRow: number): T[][] => {
  const short = cells.filter((cell) => !isLongValue(cell.value));
  const rowCount = Math.ceil(short.length / maxPerRow);
  const rows: T[][] = [];
  for (let row = 0, start = 0; row < rowCount; row++) {
    const size = Math.ceil((short.length - start) / (rowCount - row));
    rows.push(short.slice(start, start + size));
    start += size;
  }
  return [...rows, ...cells.filter((cell) => isLongValue(cell.value)).map((cell) => [cell])];
};

/** Kataklar qatorlari: "Butun qator" belgilangani aynan o'z o'rnida, qolgani yonma-yon */
export const goodsInfoRows = <T extends { value: string; placement?: FieldPlacement }>(cells: T[], maxPerRow = MAX_CELLS_PER_ROW): T[][] => {
  const rows: T[][] = [];
  let run: T[] = [];
  for (const cell of cells) {
    if (cell.placement !== 'row') { run.push(cell); continue; }
    rows.push(...evenRows(run, maxPerRow), [cell]);
    run = [];
  }
  return [...rows, ...evenRows(run, maxPerRow)];
};
