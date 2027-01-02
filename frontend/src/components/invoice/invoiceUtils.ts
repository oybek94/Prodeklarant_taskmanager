// Invoice moduli uchun utility funksiyalar

import type { InvoiceItem, SpecRow } from './types';
import type { PackagingTypeItem } from '../../types/settings';

// --- Sana formatlash ---

/** Sana formatlash funksiyasi (DD.MM.YYYY) */
export const formatDate = (dateString: string): string => {
  if (!dateString) return '';
  const date = new Date(dateString);
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = date.getFullYear();
  return `${day}.${month}.${year}`;
};

// --- Raqam yaxlitlash ---

/**
 * Faktura qiymatini matematik qoida bo'yicha 2 kasr belgigacha yaxlitlaydi
 * (0.5 va undan katta — yuqoriga, manfiy sonlar noldan uzoqlashadi).
 *
 * `toPrecision(12)` float artefaktlarini tozalaydi: 1.005 * 100 = 100.49999999999999
 * bo'lgani uchun oddiy `Math.round` 1.00 berardi, endi to'g'ri 1.01 chiqadi.
 */
export const round2 = (value?: number | string | null): number => {
  const num = typeof value === 'string' ? Number(value) : value;
  if (num === null || num === undefined || !Number.isFinite(num)) return 0;
  const sign = num < 0 ? -1 : 1;
  const scaled = Number((Math.abs(num) * 100).toPrecision(12));
  return (sign * Math.round(scaled)) / 100;
};

/** Barcha qatorlar bo'yicha umumiy faktura qiymati (har bir qator ham, yig'indi ham yaxlitlangan) */
export const sumItemTotals = (items: Array<{ totalPrice?: number }>): number =>
  round2(items.reduce((sum, item) => sum + round2(item.totalPrice), 0));

// --- Raqam formatlash ---

/** Inglizcha PDF'dan boshqa hamma joyda sonlar ruscha yoziladi */
export type NumberLocale = 'ru-RU' | 'en-US';

/** Raqamni rus formatida chiqarish (vergul separator, 0-2 kasr) */
export const formatNumber = (value?: number, locale: NumberLocale = 'ru-RU'): string =>
  value !== undefined && value !== null && !Number.isNaN(value)
    ? value.toLocaleString(locale, {
        minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
        maximumFractionDigits: 2,
      })
    : '';

/**
 * Narxni rus formatida chiqarish — har doim kamida 2 kasr: 1 → "1,00", 0,1 → "0,10".
 * Uch kasrli narxlar (1,234) o'zgarishsiz qoladi.
 */
export const formatUnitPrice = (value?: number, locale: NumberLocale = 'ru-RU'): string =>
  value !== undefined && value !== null && !Number.isNaN(value)
    ? value.toLocaleString(locale, {
        minimumFractionDigits: 2,
        maximumFractionDigits: 3,
      })
    : '';

/**
 * Narx inputi (`type="number"`) uchun qiymat — har doim kamida 2 kasr: 1 → "1.00".
 * Uch kasrli narx saqlanadi (1.234). Input talabiga ko'ra ajratkich — nuqta.
 */
export const formatPriceInputValue = (value?: number | null): string => {
  if (value === null || value === undefined || !Number.isFinite(value) || value === 0) return '';
  const rounded = Math.round(value * 1000) / 1000;
  const hasThirdDecimal = Math.abs(rounded * 100 - Math.round(rounded * 100)) > 1e-9;
  return hasThirdDecimal ? rounded.toFixed(3) : rounded.toFixed(2);
};

/** Faktura qiymatini rus formatida chiqarish — har doim 2 kasr: "1,00", "0,10" */
export const formatNumberFixed = (value?: number, locale: NumberLocale = 'ru-RU'): string =>
  value !== undefined && value !== null && !Number.isNaN(value)
    ? round2(value).toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    : '';

/** Valyuta ramzini olish */
export const getCurrencySymbol = (currency?: string): string => {
  const cur = (currency || '').toUpperCase();
  if (cur === 'USD') return '$';
  if (cur === 'EUR') return '€';
  if (cur === 'RUB') return '₽';
  return '';
};

// --- Item operations ---

/** InvoiceItem maydonlarini normalizatsiya qilish (null -> undefined, string -> number) */
export const normalizeItem = (item: InvoiceItem): InvoiceItem => ({
  ...item,
  tnvedCode: item.tnvedCode ?? undefined,
  pluCode: item.pluCode ?? undefined,
  packageType: item.packageType ?? undefined,
  quantity: item.customFields?._quantityStr ?? (item.quantity === '-' || item.quantity === '' ? item.quantity : (item.quantity != null ? Number(item.quantity) : 0)),
  packagesCount:
    item.packagesCount != null && Number(item.packagesCount) !== 0 ? Number(item.packagesCount) : undefined,
  grossWeight: item.grossWeight != null ? Number(item.grossWeight) : undefined,
  netWeight: item.netWeight != null ? Number(item.netWeight) : undefined,
  unitPrice: item.unitPrice != null ? Number(item.unitPrice) : 0,
  // Faktura qiymati bazaga ham, hujjatlarga ham 2 kasr aniqlikda tushadi
  totalPrice: round2(item.totalPrice),
});

/**
 * Qatorni backendga yuborish shakliga keltiradi.
 * Мест uchun manba — faqat item.quantity (foydalanuvchi kiritgani). Bazadan kelgan
 * customFields._quantityStr hisobga olinmaydi: aks holda "-" bilan saqlangan qatorda
 * Мест o'zgartirilsa ham normalizeItem eski "-" ni qaytarib, o'zgarish yo'qolardi.
 */
export const toSaveItem = (item: InvoiceItem, index: number) => {
  const { _quantityStr: _stale, ...restCustomFields } = (item.customFields ?? {}) as Record<string, unknown>;
  const normalized = normalizeItem({ ...item, customFields: restCustomFields });
  const qty = normalized.quantity === '-' ? 0 : (normalized.quantity != null ? Number(normalized.quantity) : 0);
  const pkgCount = normalized.packagesCount != null ? Number(normalized.packagesCount) : undefined;

  const customFields: Record<string, unknown> = { ...restCustomFields };
  if (normalized.quantity === '-' || normalized.quantity === '') {
    customFields._quantityStr = normalized.quantity;
  }

  return {
    ...normalized,
    customFields,
    quantity: isNaN(qty) ? 0 : qty,
    packagesCount: pkgCount,
    unitPrice: Number(normalized.unitPrice) || 0,
    totalPrice: round2(normalized.totalPrice),
    orderIndex: index,
  };
};

/** Shartnoma spetsifikatsiyasidagi nom va boshqa maydonlarni invoys qatorlariga (indeks bo'yicha) yozadi. */
export const syncItemsFromSpec = (currentItems: InvoiceItem[], spec: SpecRow[]): InvoiceItem[] =>
  currentItems.map((item, i) => {
    const row = spec[i];
    if (!row) return item;
    const next = { ...item };
    if (row.productName != null && String(row.productName).trim() !== '') next.name = String(row.productName).trim();
    if (row.tnvedCode != null && String(row.tnvedCode).trim() !== '') next.tnvedCode = String(row.tnvedCode).trim();
    if (row.unitPrice != null) next.unitPrice = Number(row.unitPrice);
    if (row.totalPrice != null) next.totalPrice = round2(row.totalPrice);
    return next;
  });

// --- Tara tekshiruvi ---
// Diapazonlar bazadan keladi (PackagingType.tareMin/tareMax) — kodda qotirilmagan.
// Mantiq backenddagi src/services/packaging-tare.ts bilan bir xil bo'lishi shart.

/** Nomlarni solishtirish uchun normallashtirish: "Пласт. Ящик" -> "пласт.ящик" */
export const normalizePackagingName = (name: string): string =>
  (name || '').trim().toLowerCase().replace(/\s+/g, '');

/** Qadoq turi bo'yicha tara (кг) oralig'i. Belgilanmagan bo'lsa null. */
export const getTareRange = (
  packageType: string,
  types: PackagingTypeItem[]
): { min: number; max: number } | null => {
  const key = normalizePackagingName(packageType);
  if (!key || !Array.isArray(types)) return null;
  const found = types.find((t) => normalizePackagingName(t.name) === key);
  if (!found || found.tareMin == null || found.tareMax == null) return null;
  return { min: Number(found.tareMin), max: Number(found.tareMax) };
};

/** Tara oralig'ida yoki yo'qligini tekshirish. Diapazon yo'q bo'lsa — har doim true. */
export const isTareInRange = (
  tareKg: number,
  packageType: string,
  types: PackagingTypeItem[]
): boolean => {
  const range = getTareRange(packageType, types);
  if (!range) return true;
  // навалом (0/0): qadoq yo'q, tara aniq nol bo'lishi kerak
  if (range.min === 0 && range.max === 0) return Math.abs(tareKg) < 1e-6;
  const eps = 1e-9;
  return tareKg >= range.min - eps && tareKg <= range.max + eps;
};

/**
 * Bir qadoq tarasi (kg). Qadoq soni yoki og'irliklar bo'lmasa null.
 * packagesCount ustuvor; bo'lmasa quantity ishlatiladi (backend bilan bir xil).
 */
export const computeTarePerPackage = (item: InvoiceItem): number | null => {
  const qty = (item.packagesCount ?? Number(item.quantity)) || 0;
  if (!qty || qty <= 0) return null;
  const gross = Number(item.grossWeight);
  const net = Number(item.netWeight);
  if (!Number.isFinite(gross) || !Number.isFinite(net)) return null;
  return Math.round(((gross - net) / qty) * 1000) / 1000;
};

/** Tara qaysi boshqa qadoq turlarining oralig'iga to'g'ri keladi */
export const suggestPackagingTypes = (
  tareKg: number,
  types: PackagingTypeItem[],
  excludeName: string
): string[] => {
  const excludeKey = normalizePackagingName(excludeName);
  if (!Array.isArray(types)) return [];
  return types
    .filter((t) => t.tareMin != null && t.tareMax != null)
    .filter((t) => normalizePackagingName(t.name) !== excludeKey)
    .filter((t) => isTareInRange(tareKg, t.name, types))
    .map((t) => t.name);
};

export interface TareWarning {
  rowIndex: number;
  itemName: string;
  packageType: string;
  tarePerPkg: number;
  expectedMin: number;
  expectedMax: number;
  suggestions: string[];
}

/**
 * Qadoq turi shubhali bo'lgan qatorlarni topadi.
 * Bloklamaydi — natija foydalanuvchiga tasdiqlash modalida ko'rsatiladi.
 */
export const checkItemsTare = (
  items: InvoiceItem[],
  types: PackagingTypeItem[]
): TareWarning[] => {
  if (!Array.isArray(items) || !Array.isArray(types) || types.length === 0) return [];
  const warnings: TareWarning[] = [];

  items.forEach((item, rowIndex) => {
    const packageType = (item.packageType || '').trim();
    if (!packageType) return;

    const range = getTareRange(packageType, types);
    if (!range) return;

    const tarePerPkg = computeTarePerPackage(item);
    if (tarePerPkg === null) return;
    // Manfiy tara = netto > brutto; buni alohida bloklovchi tekshiruv ushlaydi
    if (tarePerPkg < 0) return;
    if (isTareInRange(tarePerPkg, packageType, types)) return;

    warnings.push({
      rowIndex,
      itemName: item.name?.trim() || 'Nomsiz',
      packageType,
      tarePerPkg,
      expectedMin: range.min,
      expectedMax: range.max,
      suggestions: suggestPackagingTypes(tarePerPkg, types, packageType),
    });
  });

  return warnings;
};

// --- Son -> So'z (rus tilida) ---

/** Son bilan keladigan so'zning uch shakli: [1 доллар, 2 доллара, 5 долларов] */
type RuForms = [one: string, few: string, many: string];

const RU_CURRENCY_FORMS: Record<string, { unit: RuForms; sub: RuForms }> = {
  USD: { unit: ['доллар США', 'доллара США', 'долларов США'], sub: ['цент', 'цента', 'центов'] },
  RUB: { unit: ['рубль РФ', 'рубля РФ', 'рублей РФ'], sub: ['копейка', 'копейки', 'копеек'] },
  EUR: { unit: ['евро', 'евро', 'евро'], sub: ['евроцент', 'евроцента', 'евроцентов'] },
  UZS: { unit: ['узбекский сум', 'узбекских сума', 'узбекских сум'], sub: ['тиин', 'тиин', 'тиин'] },
};

const RU_SCALES: { value: number; forms: RuForms; feminine?: boolean }[] = [
  { value: 1_000_000_000, forms: ['миллиард', 'миллиарда', 'миллиардов'] },
  { value: 1_000_000, forms: ['миллион', 'миллиона', 'миллионов'] },
  { value: 1000, forms: ['тысяча', 'тысячи', 'тысяч'], feminine: true },
];

/** Oxirgi raqamga qaraladi: 21 доллар, 22 доллара; 11–14 esa doim ko'plikda — 11 долларов */
const ruForm = (n: number, [one, few, many]: RuForms): string => {
  const lastTwo = n % 100;
  const last = n % 10;
  if (lastTwo >= 11 && lastTwo <= 14) return many;
  if (last === 1) return one;
  return last >= 2 && last <= 4 ? few : many;
};

const RU_ONES = [
  '', 'один', 'два', 'три', 'четыре', 'пять', 'шесть', 'семь', 'восемь', 'девять',
  'десять', 'одиннадцать', 'двенадцать', 'тринадцать', 'четырнадцать', 'пятнадцать',
  'шестнадцать', 'семнадцать', 'восемнадцать', 'девятнадцать',
];
const RU_TENS = ['', '', 'двадцать', 'тридцать', 'сорок', 'пятьдесят', 'шестьдесят', 'семьдесят', 'восемьдесят', 'девяносто'];
const RU_HUNDREDS = ['', 'сто', 'двести', 'триста', 'четыреста', 'пятьсот', 'шестьсот', 'семьсот', 'восемьсот', 'девятьсот'];

/** 0–999 oralig'i so'zda. `feminine` — "тысяча" uchun: одна, две */
const ruBlockWords = (n: number, feminine = false): string[] => {
  const rest = n % 100;
  const ones = rest < 20 ? rest : rest % 10;
  const onesWord = feminine && ones === 1 ? 'одна' : feminine && ones === 2 ? 'две' : RU_ONES[ones];
  return [RU_HUNDREDS[Math.floor(n / 100)], rest < 20 ? '' : RU_TENS[Math.floor(rest / 10)], onesWord].filter(Boolean);
};

/**
 * Sonni rus tilida so'z bilan yozish (valyuta bilan) — «Сумма прописью».
 * Manfiy/noto'g'ri qiymat nol deb olinadi; summa 2 kasrgacha yaxlitlanadi —
 * jadvaldagi "Всего" bilan bir xil bo'lishi uchun.
 */
export const numberToWordsRu = (num: number, currency: string): string => {
  const cur = currency && String(currency).trim() ? String(currency).trim().toUpperCase() : 'USD';
  const { unit, sub } = RU_CURRENCY_FORMS[cur] || RU_CURRENCY_FORMS.UZS;

  const safe = Number.isFinite(num) && num > 0 ? round2(num) : 0;
  const whole = Math.floor(safe);
  const dec = Math.round((safe - whole) * 100);

  const words: string[] = [];
  let rest = whole;
  for (const { value, forms, feminine } of RU_SCALES) {
    const count = Math.floor(rest / value);
    rest %= value;
    if (count > 0) words.push(...ruBlockWords(count, feminine), ruForm(count, forms));
  }
  words.push(...(whole === 0 ? ['ноль'] : ruBlockWords(rest)), ruForm(whole, unit));
  if (dec > 0) words.push(String(dec), ruForm(dec, sub));

  const result = words.join(' ');
  return result.charAt(0).toUpperCase() + result.slice(1);
};

// --- Son -> So'z (ingliz tilida) ---

/** Valyuta birligining ingliz tilidagi nomlari */
const EN_CURRENCY_UNITS: Record<string, { one: string; many: string; subOne: string; sub: string }> = {
  USD: { one: 'US Dollar', many: 'US Dollars', subOne: 'cent', sub: 'cents' },
  EUR: { one: 'Euro', many: 'Euros', subOne: 'eurocent', sub: 'eurocents' },
  RUB: { one: 'Ruble', many: 'Rubles', subOne: 'kopeck', sub: 'kopecks' },
  UZS: { one: 'Sum', many: 'Sums', subOne: 'tiyin', sub: 'tiyin' },
};

/**
 * Sonni ingliz tilida so'z bilan yozish (valyuta bilan) — inglizcha invoysdagi
 * "Amount in words" uchun. `numberToWordsRu` bilan bir xil qoidalar: manfiy/
 * noto'g'ri qiymat nol deb olinadi, summa 2 kasrgacha yaxlitlanadi (jadvaldagi
 * "Total" bilan bir xil bo'lishi uchun).
 */
export const numberToWordsEn = (num: number, currency: string): string => {
  const cur = currency && String(currency).trim() ? String(currency).trim().toUpperCase() : 'USD';
  const u = EN_CURRENCY_UNITS[cur] || EN_CURRENCY_UNITS.UZS;

  const ones = [
    '', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine',
    'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen',
    'seventeen', 'eighteen', 'nineteen',
  ];
  const tens = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

  const convert = (n: number): string => {
    if (n === 0) return '';
    if (n < 20) return ones[n];
    if (n < 100) return tens[Math.floor(n / 10)] + (n % 10 ? '-' + ones[n % 10] : '');
    if (n < 1000) return ones[Math.floor(n / 100)] + ' hundred' + (n % 100 ? ' ' + convert(n % 100) : '');
    if (n < 1_000_000) return convert(Math.floor(n / 1000)) + ' thousand' + (n % 1000 ? ' ' + convert(n % 1000) : '');
    if (n < 1_000_000_000) return convert(Math.floor(n / 1_000_000)) + ' million' + (n % 1_000_000 ? ' ' + convert(n % 1_000_000) : '');
    return convert(Math.floor(n / 1_000_000_000)) + ' billion' + (n % 1_000_000_000 ? ' ' + convert(n % 1_000_000_000) : '');
  };

  const safe = Number.isFinite(num) && num > 0 ? round2(num) : 0;
  const whole = Math.floor(safe);
  const dec = Math.round((safe - whole) * 100);

  let result = whole === 0 ? 'zero' : convert(whole);
  result += whole === 1 ? ` ${u.one}` : ` ${u.many}`;
  if (dec > 0) result += ` ${dec} ${dec === 1 ? u.subOne : u.sub}`;

  return result.charAt(0).toUpperCase() + result.slice(1);
};

// --- Download / Document helpers ---

/** Ikki requestAnimationFrame kutish (DOM paint uchun) */
export const waitForPaint = (): Promise<void> =>
  new Promise<void>((resolve) => {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => resolve());
    });
  });

/** Avtomobil raqamidan faqat birinchi plastinkani olish (slash, pastki chiziq va h.k. dan oldin) */
export const getVehiclePlate = (value?: string): string => {
  if (!value) return '';
  return value.split(/[\/_+,]/)[0].trim();
};

/** Task sarlavhasini shakllantirish: "DZA-123 АВТО 40232BAA" */
export const buildTaskTitle = (invoiceNumber?: string, vehicleNumber?: string): string => {
  const safeInvoice = invoiceNumber?.trim();
  const plate = getVehiclePlate(vehicleNumber);
  if (!safeInvoice || !plate) return '';
  return `${safeInvoice} АВТО ${plate}`;
};

/**
 * Invoys sanasi bugungi kundan keyin bo'lmasin (backend ham tekshiradi).
 * O'zgarmagan sana tekshirilmaydi — eski invoyslar tahrirda bloklanmasin.
 * @returns xato matni yoki null
 */
export const getInvoiceDateError = (date?: string, originalDate?: string | Date | null): string | null => {
  if (!date) return null;
  const originalKey = originalDate ? String(originalDate instanceof Date ? originalDate.toISOString() : originalDate).split('T')[0] : null;
  if (date === originalKey) return null;
  const now = new Date();
  const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  if (date <= todayKey) return null;
  const [y, m, d] = todayKey.split('-');
  return `Invoys sanasi bugungi sanadan (${d}.${m}.${y}) keyin bo'lishi mumkin emas`;
};

/** Fayl nomidagi taqiqlangan belgilarni tozalash */
export const sanitizeFileName = (value: string): string =>
  value.replace(/[\\/:*?"<>|]+/g, '_').trim();

/** Blob ichidan xato xabarini ajratib olish */
export const extractBlobErrorMessage = async (blob: Blob, fallback: string): Promise<string> => {
  try {
    const text = await blob.text();
    if (!text) return fallback;
    try {
      const parsed = JSON.parse(text);
      if (parsed?.error) return String(parsed.error);
    } catch {
      // Not JSON, fallback to raw text
    }
    return text;
  } catch {
    return fallback;
  }
};

/** Document response ni faylga yuklab olish */
export const downloadDocumentResponse = async (
  response: { data: Blob; status: number; headers?: any },
  fileName: string,
  fallbackError: string
): Promise<void> => {
  if (response.status >= 400) {
    const message = await extractBlobErrorMessage(response.data, fallbackError);
    throw new Error(message);
  }
  const contentType = String(response.headers?.['content-type'] || response.headers?.['Content-Type'] || '');
  if (!contentType.includes('spreadsheetml.sheet') && !contentType.includes('wordprocessingml.document') && !contentType.includes('application/pdf')) {
    const message = await extractBlobErrorMessage(response.data, fallbackError);
    throw new Error(message);
  }
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
  const isPdf = fileName.toLowerCase().endsWith('.pdf') || response.data.type === 'application/pdf';

  if (isIOS && isPdf) {
    const pdfBlob = response.data.type === 'application/pdf'
      ? response.data
      : new Blob([response.data], { type: 'application/pdf' });
    const file = new File([pdfBlob], fileName, { type: 'application/pdf' });
    if (typeof navigator.share === 'function' && navigator.canShare?.({ files: [file] })) {
      navigator.share({ files: [file], title: fileName }).catch(() => {
        const url = window.URL.createObjectURL(pdfBlob);
        window.open(url, '_blank');
        setTimeout(() => window.URL.revokeObjectURL(url), 5000);
      });
      return;
    }
    const url = window.URL.createObjectURL(pdfBlob);
    window.open(url, '_blank');
    setTimeout(() => window.URL.revokeObjectURL(url), 5000);
    return;
  }

  const url = window.URL.createObjectURL(response.data);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
};
