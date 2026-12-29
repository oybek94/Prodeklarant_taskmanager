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

const FIXED: Record<string, string> = {
  ...UNITS,
  // `buildEffectiveColumnLabels`: birlik bitta bo'lsa "Цена за кг"
  ...Object.fromEntries(Object.entries(UNITS).map(([ru, en]) => [`Цена за ${ru}`, `Price per ${en}`])),
  'Цена за шт.': 'Price per piece',
  'Цена за коробку': 'Price per box',
  'Цена за упаковку': 'Price per pack',
  'Цена за ед.изм.': 'Unit price',
  'Цена за ед. изм. в узбекских сумах': 'Unit price in Uzbek sums',

  '№': 'No.',
  'Код ТН ВЭД': 'HS code',
  'Код PLU': 'PLU code',
  'Наименование товара': 'Description of goods',
  'Вид упаковки': 'Type of packaging',
  'Кол-во упаковки': 'Number of packages',
  'Ед. изм.': 'Unit',
  'Паллеты': 'Pallets',
  'Брутто': 'Gross weight',
  'Нетто': 'Net weight',
  'Сумма с НДС': 'Amount incl. VAT',
  'Общая сумма в Долл. США': 'Total amount in US dollars',
  'Общая сумма Рубли РФ': 'Total amount in Russian rubles',
  'Общая сумма в Евро': 'Total amount in euros',
  'Стоимость поставки в узбекских сумах': 'Value of supply in Uzbek sums',

  // Standart qadoq turlari (Sozlamalar)
  'дер.ящик': 'wooden crate',
  'пласт.ящик': 'plastic crate',
  'мешки': 'bags',
  'картон.короб.': 'cardboard box',
  'навалом': 'in bulk',

  [DEFAULT_ORIGIN_RU]: 'Republic of Uzbekistan',
};

export const fixedTranslation = (source: string): string | undefined => {
  const text = source.trim();
  return Object.prototype.hasOwnProperty.call(FIXED, text) ? FIXED[text] : undefined;
};
