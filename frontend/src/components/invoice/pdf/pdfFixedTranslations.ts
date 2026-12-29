/**
 * Dasturning o'zi yozadigan yoki ro'yxatdan tanlanadigan matnlarning tayyor inglizchasi.
 *
 * Bular har invoysda bir xil, shuning uchun AI'ga yuborilmaydi: hujjat tezroq chiqadi va
 * atama har safar bir xil bo'ladi. Foydalanuvchi o'zi yozgan nom (masalan o'zgartirilgan
 * ustun sarlavhasi) bu yerda topilmaydi va odatdagidek AI tarjimasidan olinadi.
 */

/** Kelib chiqish maydoni bo'sh bo'lganda chiqadigan standart qiymat (ruscha PDF bilan bir xil) */
export const DEFAULT_ORIGIN_RU = 'Республика Узбекистан';

const UNITS: Record<string, string> = {
  'кг': 'kg', 'шт': 'pcs', 'шт.': 'pcs', 'л': 'L', 'пог.м': 'lin. m', 'м2': 'm2', 'м3': 'm3',
  'м': 'm', 'т': 't', 'компл': 'set', 'пар': 'pair', 'ящ.': 'crate', 'меш.': 'bag', 'бут.': 'bottle', 'банк.': 'jar',
  'кор': 'box', 'кор.': 'box', 'упак': 'pack', 'упак.': 'pack',
};

/**
 * Ustun sarlavhalari — ATAYLAB qisqa (2026-12-29 da foydalanuvchi tasdiqlagan ro'yxat):
 * jadvalda 13 tagacha ustun bor, uzun sarlavha tovar nomidan joy oladi.
 */
const COLUMNS: Record<string, string> = {
  // `unitPriceColumnLabel`: birlik bitta bo'lsa "Цена/кг"
  ...Object.fromEntries(Object.entries(UNITS).map(([ru, en]) => [`Цена/${ru}`, `Price/${en}`])),
  'Цена/шт.': 'Price/pc',
  'Цена': 'Price',
  'Цена, UZS': 'Price, UZS',

  '№': 'No.',
  'ТН ВЭД': 'HS code',
  'PLU': 'PLU',
  'Наименование': 'Description',
  'Упаковка': 'Packing',
  'Кол-во уп.': 'Packages',
  'Ед.': 'Unit',
  'Паллеты': 'Pallets',
  'шт': 'Pcs',
  'Брутто': 'Gross',
  'Нетто': 'Net',
  'Сумма с НДС': 'Total incl. VAT',
  'Сумма, USD': 'Total, USD',
  'Сумма, RUB': 'Total, RUB',
  'Сумма, EUR': 'Total, EUR',
  'Сумма, UZS': 'Total, UZS',
};

const VALUES: Record<string, string> = {
  ...UNITS,

  // Standart qadoq turlari (Sozlamalar)
  'дер.ящик': 'wooden crate',
  'пласт.ящик': 'plastic crate',
  'мешки': 'bags',
  'картон.короб.': 'cardboard box',
  'навалом': 'in bulk',

  [DEFAULT_ORIGIN_RU]: 'Republic of Uzbekistan',
};

/** Ustun sarlavhasining kaliti (`pdfTranslatableTexts.ts` dagi boshqa kalitlar bilan bir so'rovda) */
export const columnLabelKey = (columnKey: string): string => `col_${columnKey}`;

/** `key` — `i18n.t(key, source)` dagi kalit: "шт" sarlavhada "Pcs", katakda "pcs" */
export const fixedTranslation = (key: string, source: string): string | undefined => {
  const dictionary = key.startsWith('col_') ? COLUMNS : VALUES;
  const text = source.trim();
  return Object.prototype.hasOwnProperty.call(dictionary, text) ? dictionary[text] : undefined;
};
