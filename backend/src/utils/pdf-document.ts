import PDFDocument from 'pdfkit';

/**
 * Backend'dagi barcha PDFKit hujjatlari shu yerdan yaratiladi (`new PDFDocument` o'rniga).
 *
 * Nima uchun: pdfkit 0.19 har shrift uchun ToUnicode CMap'ni
 *   <0000> <00XX> [<0000> <041e> …]
 * ko'rinishida yozadi, ya'ni 0-glif (.notdef) U+0000 ga bog'lanadi. ABBYY FineReader PDF 16
 * (16.0.14.6564) bunday fayl bilan "Внутренняя программная ошибка … UnicodeCMapObject.h, 28"
 * beradi va "O'zgartirib saqlash"da faylni 0 bayt qilib qo'yadi. FineReader sinovi (2026-12-05):
 * xato faqat massiv-bfrange `<0000>` dan boshlanganda chiqadi; boshi `<0001>` bo'lsa ishlaydi.
 *
 * Tuzatish: 0-glif yozuvi CMap'dan olib tashlanadi (.notdef hech qachon chizilmaydi, shuning
 * uchun qidirish/nusxalash o'zgarmaydi). node_modules tahrirlanmaydi: pdfkit'ning PDFReference
 * `end()` metodi bir marta o'raladi va faqat ToUnicode CMap matniga tegadi.
 */

const CMAP_PREFIX = '/CIDInit /ProcSet findresource begin';

// `<0000> <XXXX> [<0000> <a> <b> …]` — pdfkit'ning massiv ko'rinishidagi birinchi qatori
const NOTDEF_RANGE_LINE = /^<0000> <([0-9a-fA-F]{4})> \[<0000>(?: |\])/;

/** ToUnicode CMap matnidan `<0000> → U+0000` yozuvini olib tashlaydi; boshqa matnga tegmaydi */
export const dropNotdefFromToUnicode = (content: string): string => {
  if (!content.startsWith(CMAP_PREFIX) || !content.includes('beginbfrange')) return content;

  return content.replace(/(\d+) beginbfrange\n([\s\S]*?)\nendbfrange/g, (whole, _count: string, body: string) => {
    const lines = body.split('\n');
    const first = NOTDEF_RANGE_LINE.exec(lines[0]);
    if (!first) return whole;

    if (first[1].toLowerCase() === '0000') {
      // Diapazon faqat 0-glifdan iborat edi — qatorning o'zi olib tashlanadi
      lines.shift();
    } else {
      // `<0000> <XXXX> [<0000> <a> …]` → `<0001> <XXXX> [<a> …]`
      lines[0] = lines[0].replace(NOTDEF_RANGE_LINE, (_m, end: string) => `<0001> <${end}> [`);
    }
    if (lines.length === 0) return '';
    return `${lines.length} beginbfrange\n${lines.join('\n')}\nendbfrange`;
  });
};

type EndMethod = (this: unknown, chunk?: unknown) => unknown;
type ReferenceLike = { end: EndMethod };
type DocumentWithRef = { ref(data?: object): ReferenceLike };

let patched = false;

/** pdfkit'ning ichki PDFReference sinfini topib, `end()` ni bir marta o'raydi */
const patchPdfReference = (): void => {
  if (patched) return;
  patched = true;

  const probe = new PDFDocument({ autoFirstPage: false });
  const reference = (probe as unknown as DocumentWithRef).ref({});
  const proto = Object.getPrototypeOf(reference) as ReferenceLike | null;
  const originalEnd = proto?.end;
  if (!proto || typeof originalEnd !== 'function') {
    // pdfkit ichki tuzilishi o'zgargan: PDF baribir yaratiladi, lekin test buni ushlaydi
    console.warn("pdf-document: pdfkit PDFReference topilmadi, ToUnicode tuzatishi qo'llanmadi");
    return;
  }
  proto.end = function patchedEnd(this: unknown, chunk?: unknown) {
    return originalEnd.call(this, typeof chunk === 'string' ? dropNotdefFromToUnicode(chunk) : chunk);
  };
};

/** `new PDFDocument(options)` o'rniga ishlatiladi: FineReader bilan mos ToUnicode CMap yozadi */
export const createPdfDocument = (options?: PDFKit.PDFDocumentOptions): PDFKit.PDFDocument => {
  patchPdfReference();
  return new PDFDocument(options);
};
