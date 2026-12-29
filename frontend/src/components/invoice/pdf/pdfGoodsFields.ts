/**
 * "Дополнительная информация" maydonlari sahifada ham, PDF'da ham ikki joyga bo'linadi: jo'natma
 * haqidagisi (shartlar, manzillar, harorat) jadval TEPASIDA ro'yxat bo'lib,
 * tovar haqidagisi (Урожай va xodim qo'shgan Калибр, Квант...) jadval OSTIDA
 * kataklarda chiqadi (`InvoiceGoodsInfo`, `PdfGoodsInfo`).
 */
const SHIPMENT_FIELDS = ['shipmentPlace', 'destination', 'origin', 'manufacturer', 'orderNumber', 'gln', 'temperature'];
export const HARVEST_FIELD = 'harvestYear';

/** Saqlangan tartib; unda yo'q maydonlar o'z o'rnida, oxirida */
const inSavedOrder = (keys: string[], saved: string[] | undefined): string[] => {
  const known = (saved ?? []).filter((key) => keys.includes(key));
  return [...known, ...keys.filter((key) => !known.includes(key))];
};

export const shipmentFieldOrder = (saved?: string[]): string[] => inSavedOrder(SHIPMENT_FIELDS, saved);

export interface GoodsInfoCell {
  /** `harvestYear` yoki `custom_<id>` */
  key: string;
  label: string;
  value: string;
}

/** Ko'rinadigan va to'ldirilgan tovar maydonlari (ruscha), saqlangan tartibda */
export const goodsInfoCells = (
  harvestYear: string | undefined,
  customFields: { id: string; label: string; value: string }[],
  isVisible: (key: string) => boolean,
  saved?: string[],
): GoodsInfoCell[] => {
  const cells = [
    { key: HARVEST_FIELD, label: 'Урожай', value: String(harvestYear || '') },
    ...customFields.map((field) => ({ key: `custom_${field.id}`, label: field.label, value: String(field.value || '') })),
  ];
  return inSavedOrder(cells.map((cell) => cell.key), saved)
    .map((key) => cells.find((cell) => cell.key === key)!)
    .filter((cell) => cell.value && isVisible(cell.key));
};

const MAX_CELLS_PER_ROW = 4;
/** Bundan uzun qiymat (masalan manzil) tor katakda ko'p qatorga bo'linib ketadi — u butun qatorni oladi */
const LONG_VALUE = 40;

/** Kataklarni qatorlarga teng taqsimlaydi: 5 ta → 3 + 2, 6 ta → 3 + 3 */
export const goodsInfoRows = <T extends { value: string }>(cells: T[], maxPerRow = MAX_CELLS_PER_ROW): T[][] => {
  const short = cells.filter((cell) => cell.value.length <= LONG_VALUE);
  const rowCount = Math.ceil(short.length / maxPerRow);
  const rows: T[][] = [];
  for (let row = 0, start = 0; row < rowCount; row++) {
    const size = Math.ceil((short.length - start) / (rowCount - row));
    rows.push(short.slice(start, start + size));
    start += size;
  }
  return [...rows, ...cells.filter((cell) => cell.value.length > LONG_VALUE).map((cell) => [cell])];
};
