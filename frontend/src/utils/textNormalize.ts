// Matn normalizatsiyasi — eksport hujjatlari (PDF/Excel) uchun.
//
// Muammo: foydalanuvchi maydonlariga (masalan, "Номер автотранспорта") ba'zan
// ko'rinishidan oddiy lotin/kirill harfiga o'xshash, lekin boshqa Unicode
// belgilar tushadi (fullwidth «Ｈ», matematik stilizatsiya qilingan harflar,
// ko'rinmas/nazorat belgilari va h.k.). Bunday belgilar ekranda tizim shrifti
// bilan ko'rinadi, lekin PDF'ga faqat Roboto joylanadi va @react-pdf glifi
// yo'q belgini JIMGINA TASHLAB YUBORADI — natijada harf hujjatda yo'qoladi.
//
// `normalizeText` Unicode muvofiqlik normalizatsiyasini (NFKC) qo'llaydi —
// fullwidth/stilizatsiya qilingan variantlar standart ASCII/asosiy harfga
// aylanadi — va ko'rinmas/nazorat belgilarni olib tashlaydi.
//
// MUHIM: NFKC "juda ishtiyoqli" — u shriftda MAVJUD bo'lgan belgilarni ham
// buzadi: «№» -> «No», «м²» -> «м2», uzilmas bo'shliq -> oddiy bo'shliq
// (natijada jadvalda "229 800" ikki qatorga bo'linib ketishi mumkin). Bunday
// o'zgarish bojxona hujjatida YANGI xato bo'lardi. Shuning uchun qoida:
//
//     PDF shrifti CHIZA OLADIGAN belgiga TEGILMAYDI — faqat chizilmaydigan
//     (glifi yo'q) belgi NFKC bilan haqiqiy harfga aylantiriladi.
//
// `PRESERVED_RANGES` — aynan shu "NFKC buzadi, lekin shrift chiza oladi"
// belgilar ro'yxati; u `frontend/public/fonts/{Roboto,NotoSans}-Regular.ttf`
// dan O'LCHAB olingan. Shriftlar almashtirilsa ro'yxat eskiradi — buni
// `backend/src/__tests__/text-normalize.test.ts` avtomatik ushlaydi va ro'yxatni
// qanday qayta hosil qilish kerakligini ko'rsatadi.
//
// Belgi sinflari kod-nuqtalardan quriladi, shunda fayl manbasida hech qanday
// literal ko'rinmas/nazorat bayt bo'lmaydi (toza ASCII).

const cp = String.fromCodePoint;

/** NFKC o'zgartiradi, LEKIN PDF shriftida glifi bor belgilar (o'lchangan) */
const PRESERVED_RANGES = [
  '00A0 00A8 00AA 00AF 00B2-00B5 00B8-00BA 00BC-00BE 0132-0133 013F-0140 0149 017F 01C4-01CC',
  '01F1-01F3 02B0-02B8 02D8-02DD 02E0-02E4 0340-0341 0343-0344 0374 037A 037E 0384-0385 0387',
  '03D0-03D6 03F0-03F2 03F4-03F5 03F9 1D2C-1D2E 1D30-1D3A 1D3C-1D4D 1D4F-1D6A 1D78 1D9B-1DBF',
  '1E9A-1E9B 1F71 1F73 1F75 1F77 1F79 1F7B 1F7D 1FBB 1FBD-1FC1 1FC9 1FCB 1FCD-1FCF 1FD3 1FDB',
  '1FDD-1FDF 1FE3 1FEB 1FED-1FEF 1FF9 1FFB 1FFD-1FFE 2000-200A 2011 2017 2024-2026 202F',
  '2033-2034 2036-2037 203C 203E 2047-2049 2057 205F 2070-2071 2074-208E 2090-209C 20A8',
  '2100-2103 2105-2107 2109-2113 2115-2116 2119-211D 2120-2122 2124 2126 2128 212A-212D',
  '212F-2131 2133-2139 213B-2140 2145-2149 2150-215F 2189 2C7C-2C7D A69C-A69D A770 A7F8-A7F9',
  'AB5C-AB5F AB69 FB00-FB06',
].join(' ');

export const PRESERVED_CODE_POINTS: ReadonlySet<number> = new Set(
  PRESERVED_RANGES.split(/\s+/).flatMap((token) => {
    const [from, to] = token.split('-').map((h) => parseInt(h, 16));
    const end = to ?? from;
    const out: number[] = [];
    for (let c = from; c <= end; c++) out.push(c);
    return out;
  }),
);

// Ko'rinmas belgilar: soft hyphen (U+00AD), zero-width (U+200B–200F),
// yo'nalish belgilari (U+202A–202E), word joiner (U+2060), BOM (U+FEFF).
const INVISIBLE_CHARS = new RegExp(
  '[' + cp(0x00ad) + cp(0x200b) + '-' + cp(0x200f) + cp(0x202a) + '-' + cp(0x202e) + cp(0x2060) + cp(0xfeff) + ']',
  'g',
);

// Nazorat belgilari, lekin \t (U+0009), \n (U+000A), \r (U+000D) saqlanadi.
const CONTROL_CHARS = new RegExp(
  '[' + cp(0x0000) + '-' + cp(0x0008) + cp(0x000b) + cp(0x000c) + cp(0x000e) + '-' + cp(0x001f) + cp(0x007f) + ']',
  'g',
);

/**
 * Matnni eksport uchun xavfsiz holatga keltiradi: ko'rinmas/nazorat belgilarni
 * olib tashlaydi va PDF shrifti chiza olmaydigan belgilarni NFKC bilan haqiqiy
 * harfga aylantiradi. Shrift chiza oladigan belgilarga TEGILMAYDI.
 * Bo'sh/undefined/null qiymatlar o'zgarmasdan qaytadi.
 */
export function normalizeText(value: string): string;
export function normalizeText(value: string | undefined | null): string | undefined | null;
export function normalizeText(value: string | undefined | null): string | undefined | null {
  if (!value) return value;

  const stripped = value.replace(INVISIBLE_CHARS, '').replace(CONTROL_CHARS, '');

  // Saqlanadigan belgilar bo'yicha bo'laklarga ajratamiz. Har bir bo'lak
  // BUTUNLIGICHA NFKC qilinadi (belgi-ma-belgi emas) — shunda ajratilgan
  // diakritika ham to'g'ri birlashadi ("e" + U+0301 -> "é").
  let result = '';
  let segment = '';
  for (const char of stripped) {
    if (PRESERVED_CODE_POINTS.has(char.codePointAt(0) as number)) {
      result += segment.normalize('NFKC') + char;
      segment = '';
    } else {
      segment += char;
    }
  }
  return result + segment.normalize('NFKC');
}

// ---------------------------------------------------------------------------
// Rekursiv normallashtirish
//
// PDF/eksport quvuriga ketayotgan butun props obyektini bir joyda tozalash
// uchun. Har bir komponentda alohida `normalizeText` chaqirish mo'rt: yangi
// maydon qo'shilganda unutiladi va harf yana jimgina yo'qoladi.
// ---------------------------------------------------------------------------

/** Rekursiyada ichiga kirilmaydigan qiymatlar (React element, Date, Blob, ...) */
const isPlainContainer = (v: unknown): v is Record<string, unknown> => {
  if (v === null || typeof v !== 'object') return false;
  if (Array.isArray(v)) return true;
  const proto = Object.getPrototypeOf(v);
  return proto === Object.prototype || proto === null;
};

/**
 * Obyekt/massivni rekursiv aylanib, barcha `string` qiymatlarni `normalizeText`
 * dan o'tkazadi. Yangi qiymat qaytaradi — kirish obyekti o'zgarmaydi.
 * `Date`, `Blob`, `File`, React element va sinf nusxalari o'zgarishsiz qoladi.
 */
export function deepNormalizeStrings<T>(value: T): T {
  if (typeof value === 'string') return normalizeText(value) as unknown as T;
  if (Array.isArray(value)) return value.map(deepNormalizeStrings) as unknown as T;
  if (!isPlainContainer(value)) return value;

  const out: Record<string, unknown> = {};
  for (const key of Object.keys(value)) out[key] = deepNormalizeStrings(value[key]);
  return out as unknown as T;
}

export interface CollectedString {
  /** Qiymatning props ichidagi yo'li, masalan `selectedContract.sellerName` yoki `items[3].name` */
  path: string;
  text: string;
}

/**
 * Obyektdagi barcha bo'sh bo'lmagan `string` qiymatlarni yo'li bilan yig'adi.
 * `deepNormalizeStrings` bilan bir xil qoidalar bo'yicha ichiga kiradi, shunda
 * tekshiruv aynan chiziladigan matnni ko'radi.
 */
export function collectStrings(value: unknown, path = ''): CollectedString[] {
  if (typeof value === 'string') return value ? [{ path, text: value }] : [];
  if (Array.isArray(value)) {
    return value.flatMap((item, i) => collectStrings(item, `${path}[${i}]`));
  }
  if (!isPlainContainer(value)) return [];

  return Object.keys(value).flatMap((key) =>
    collectStrings(value[key], path ? `${path}.${key}` : key),
  );
}
