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
  /** `false` — hujjatda yashirilgan ("ko'z"). Kaliti `layoutKey`, eski yozuvlarda `custom_<id>` */
  visible: Record<string, boolean>;
}

export const DEFAULT_FIELD_LAYOUT: FieldLayout = { order: [], placement: {}, visible: {} };

/** Standart tartib */
const BASE_FIELDS = [
  'deliveryTerms', 'vehicleNumber', 'customsAddress',
  'shipmentPlace', 'destination', 'origin', 'manufacturer', 'orderNumber', 'gln', 'temperature', 'harvestYear',
] as const;
export type BaseFieldKey = (typeof BASE_FIELDS)[number];
/** Eski saqlangan tartiblarda yo'q: ular doim ro'yxat boshida turgan */
const LEAD_FIELDS: readonly string[] = BASE_FIELDS.slice(0, 3);

export interface LayoutField {
  /** Asosiy maydon nomi, `custom_<id>` yoki `packing_<id>` — tarjima shu kalit bilan */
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
const isBoolean = (value: unknown): value is boolean => typeof value === 'boolean';

const readRecord = <T,>(value: unknown, isValid: (item: unknown) => item is T): Record<string, T> =>
  typeof value === 'object' && value !== null
    ? Object.fromEntries(Object.entries(value).filter((entry): entry is [string, T] => isValid(entry[1])))
    : {};

export interface SavedFieldLayout {
  additionalFieldsOrder?: unknown;
  fieldPlacement?: unknown;
  visibleAdditionalInfoFields?: unknown;
}

/** Invoysning additionalInfo'sidan (yoki serverdan) kelgan joylashuv; yaroqsizi tashlanadi */
export const readFieldLayout = (info: SavedFieldLayout | null | undefined): FieldLayout => {
  const { additionalFieldsOrder: order, fieldPlacement, visibleAdditionalInfoFields } = info ?? {};
  return {
    order: Array.isArray(order) ? order.filter((key): key is string => typeof key === 'string') : [],
    placement: readRecord(fieldPlacement, isPlacement),
    visible: readRecord(visibleAdditionalInfoFields, isBoolean),
  };
};

/** `readFieldLayout` ning teskarisi: invoys bilan saqlanadigan ko'rinish */
export const savedFieldLayout = ({ order, placement, visible }: FieldLayout) => ({
  additionalFieldsOrder: order,
  fieldPlacement: placement,
  visibleAdditionalInfoFields: visible,
});

/** Ikki joylashuv bir xilmi: solishtirish uchun matn. Ko'z yopib ochilsa {a: true} qoladi — ma'no o'zgarmagan */
export const fieldLayoutKey = ({ order, placement, visible }: FieldLayout): string =>
  JSON.stringify([
    order,
    Object.entries(placement).sort(([a], [b]) => (a < b ? -1 : 1)),
    Object.keys(visible).filter((key) => !visible[key]).sort(),
  ]);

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

/** Xodim maydonlarining `custom_<id>` / `packing_<id>` kalitidan joylashuv kaliti */
const ownLayoutKeys = (customFields: CustomField[], packingCustomFields: CustomField[]): Map<string, string> =>
  new Map(([['custom', customFields], ['packing', packingCustomFields]] as const).flatMap(([prefix, fields]) => {
    const keys = labelKeys(prefix, fields);
    return fields.map((field, index): [string, string] => [`${prefix}_${field.id}`, keys[index]]);
  }));

/** Maydon hujjatda ko'rinadimi. `key` — `LayoutField.key` */
export const fieldVisibility = ({ visible }: FieldLayout, customFields: CustomField[], packingCustomFields: CustomField[]) => {
  const layoutKeys = ownLayoutKeys(customFields, packingCustomFields);
  return (key: string): boolean => visible[layoutKeys.get(key) ?? key] ?? visible[key] ?? true;
};

/** "Ko'z" bosildi */
export const toggleFieldVisibility = (layout: FieldLayout, key: string, customFields: CustomField[], packingCustomFields: CustomField[]): FieldLayout => {
  const { [key]: _byId, ...others } = layout.visible;
  const layoutKey = ownLayoutKeys(customFields, packingCustomFields).get(key) ?? key;
  return { ...layout, visible: { ...others, [layoutKey]: !fieldVisibility(layout, customFields, packingCustomFields)(key) } };
};

/** Boshqa invoysga ko'chirish uchun: eski yozuvdagi id o'rniga yorliq (id u yerda boshqa); egasi topilmagani tashlanadi */
export const portableFieldLayout = (layout: FieldLayout, customFields: CustomField[], packingCustomFields: CustomField[]): FieldLayout => {
  const layoutKeys = ownLayoutKeys(customFields, packingCustomFields);
  const isById = (key: string) => /^(custom|packing)_/.test(key);
  const portable = (key: string) => layoutKeys.get(key) ?? key;
  const visible = Object.entries(layout.visible);
  return {
    ...layout,
    order: [...new Set(layout.order.map(portable))].filter((key) => !isById(key)),
    visible: Object.fromEntries(
      [...visible.filter(([key]) => isById(key)).map(([key, value]) => [portable(key), value] as const), ...visible.filter(([key]) => !isById(key))]
        .filter(([key]) => !isById(key))
    ),
  };
};

const fieldsInDefaultOrder = (form: FieldValues, customFields: CustomField[], packingCustomFields: CustomField[]): Omit<LayoutField, 'placement'>[] => {
  const layoutKeys = ownLayoutKeys(customFields, packingCustomFields);
  const own = (prefix: 'custom' | 'packing', fields: CustomField[]) => fields.map((field) => {
    const key = `${prefix}_${field.id}`;
    return { key, layoutKey: layoutKeys.get(key)!, label: field.label, value: String(field.value || '') };
  });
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
  return { ...layout, order, placement: nextPlacement };
};

const MAX_CELLS_PER_ROW = 4;
/** Bitta katakka sig'adigan matn. Uzunrog'i (to'lov sharti, manzil) shuncha marta kengroq katak oladi */
const CELL_VALUE_LENGTH = 40;
const cellSpan = (value: string, maxPerRow: number): number =>
  Math.min(maxPerRow, Math.max(1, Math.ceil(value.length / CELL_VALUE_LENGTH)));
/** Yoniga boshqa katak sig'maydi: qiymat o'zi butun qatorni oladi */
export const fillsRow = (value: string): boolean => cellSpan(value, MAX_CELLS_PER_ROW) === MAX_CELLS_PER_ROW;

/** `span` — katak necha oddiy katakning o'rnini oladi */
type Spanned<T> = T & { span: number };

/** Katakning eni. Foizda, `flex` emas: unda chet bo'shliqlari enga qo'shilib, qatorlarning chiziqlari siljiydi */
export const cellWidth = (cell: { span: number }, row: { span: number }[]): string =>
  `${(cell.span / row.reduce((sum, { span }) => sum + span, 0)) * 100}%`;

const packRows = <T extends { span: number }>(cells: T[], capacity: number): T[][] => {
  const rows: T[][] = [];
  let used = Infinity;
  for (const cell of cells) {
    if (used + cell.span > capacity) { rows.push([]); used = 0; }
    rows[rows.length - 1].push(cell);
    used += cell.span;
  }
  return rows;
};

/** Yonma-yon kataklarni eng kam qatorga, qatorlarga teng taqsimlaydi (5 ta → 3 + 2, 6 ta → 3 + 3); tartib o'zgarmaydi */
const evenRows = <T extends { span: number }>(cells: T[], maxPerRow: number): T[][] => {
  const rows: T[][] = [];
  for (let rest = cells; rest.length > 0; rest = rest.slice(rows[rows.length - 1].length)) {
    const rowCount = packRows(rest, maxPerRow).length;
    let capacity = Math.max(...rest.map((cell) => cell.span));
    while (packRows(rest, capacity).length > rowCount) capacity++;
    rows.push(packRows(rest, capacity)[0]);
  }
  return rows;
};

/** Kataklar qatorlari: "Butun qator" belgilangani alohida, qolgani yonma-yon; hammasi xodim qo'ygan tartibda */
export const goodsInfoRows = <T extends { value: string; placement?: FieldPlacement }>(cells: T[], maxPerRow = MAX_CELLS_PER_ROW): Spanned<T>[][] => {
  const rows: Spanned<T>[][] = [];
  let run: Spanned<T>[] = [];
  for (const cell of cells) {
    const spanned = { ...cell, span: cellSpan(cell.value, maxPerRow) };
    if (cell.placement !== 'row') { run.push(spanned); continue; }
    rows.push(...evenRows(run, maxPerRow), [spanned]);
    run = [];
  }
  return [...rows, ...evenRows(run, maxPerRow)];
};
