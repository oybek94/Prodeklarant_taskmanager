import path from 'path';

/** Hujjat sifatida qabul qilinadigan turlar. Frontend nusxasi: frontend/src/utils/uploadRules.ts (test solishtiradi) */
export const DOCUMENT_EXTENSIONS: readonly string[] = [
  '.pdf', '.jpg', '.jpeg', '.jfif', '.png', '.webp', '.heic', '.heif', '.tif', '.tiff',
  '.doc', '.docx', '.xls', '.xlsx', '.csv', '.txt', '.zip', '.rar',
];
export const MAX_FILES_PER_UPLOAD = 20;
/** Bazadagi eng katta hujjat ~17 MB */
export const MAX_DOCUMENT_BYTES = 50 * 1024 * 1024;

/** Brauzer ochganda skript bajarishi mumkin bo'lgan fayl turlari (mime turi ham tekshiriladi) */
const BLOCKED_EXTENSIONS = new Set([
  '.html', '.htm', '.xhtml', '.xht', '.shtml', '.mht', '.mhtml',
  '.svg', '.svgz',
  '.js', '.mjs', '.cjs',
]);

const BLOCKED_MIME_TYPES = new Set([
  'text/html',
  'application/xhtml+xml',
  'image/svg+xml',
  'text/javascript',
  'application/javascript',
  'application/x-javascript',
  'multipart/related', // .mht
  'message/rfc822',
]);

/** Kengaytmani kichik harfda, oxiridagi nuqta/bo'shliqlarsiz qaytaradi ("a.HTML. " → ".html") */
export function normalizedExtension(fileName: string): string {
  return path.extname(fileName.replace(/[.\s]+$/, '')).toLowerCase();
}

/** Fayl kengaytmasi YOKI mime turi faol kontent bo'lsa — true */
export function isActiveContentFile(fileName: string, mimeType: string): boolean {
  const mime = (mimeType || '').split(';')[0].trim().toLowerCase();
  return BLOCKED_EXTENSIONS.has(normalizedExtension(fileName)) || BLOCKED_MIME_TYPES.has(mime);
}

/** Multer fileFilter uchun 400 statusli xato (global handler 500 qilib yubormasligi uchun) */
export function uploadRejectedError(message: string): Error & { status: number } {
  return Object.assign(new Error(message), { status: 400 });
}

export const DOCUMENT_TYPE_REJECT_MESSAGE =
  "Bu turdagi fayl qabul qilinmaydi. Mumkin: PDF, rasm (JPG, PNG, HEIC), Word, Excel, TXT, ZIP";

/** @returns rad etish sababi yoki null */
export const documentRejectReason = (fileName: string, mimeType: string): string | null => {
  if (isActiveContentFile(fileName, mimeType)) return ACTIVE_CONTENT_REJECT_MESSAGE;
  return DOCUMENT_EXTENSIONS.includes(normalizedExtension(fileName)) ? null : DOCUMENT_TYPE_REJECT_MESSAGE;
};

/**
 * Hujjatning ko'rsatiladigan nomi fayldan alohida keladi va yuklab olishda fayl nomi bo'ladi:
 * `.pdf` yuklab, nomini "hisobot.exe" qo'ysa, hamkasbida dastur bo'lib tushardi. Nomdagi begona
 * kengaytma ortidan haqiqiysi qo'shiladi; "Fito" yoki "ST 12.05" kabi nomlar o'zgarmaydi.
 */
export const safeDocumentName = (name: string, fileName: string): string => {
  const extension = normalizedExtension(name);
  return !/^\.[a-z0-9]*[a-z][a-z0-9]*$/.test(extension) || DOCUMENT_EXTENSIONS.includes(extension) ? name : `${name}${normalizedExtension(fileName)}`;
};

/** Multer xatolarining o'zbekcha matni */
export const uploadLimitMessage = (code: string): string => {
  if (code === 'LIMIT_FILE_SIZE') return `Fayl juda katta (hujjat uchun ko'pi bilan ${MAX_DOCUMENT_BYTES / 1024 / 1024} MB)`;
  if (code === 'LIMIT_FILE_COUNT' || code === 'LIMIT_UNEXPECTED_FILE') return `Bir martada ko'pi bilan ${MAX_FILES_PER_UPLOAD} ta fayl yuklash mumkin`;
  return "Yuklash so'rovi noto'g'ri";
};

export const ACTIVE_CONTENT_REJECT_MESSAGE =
  "Bu turdagi fayl (HTML, SVG, JS) xavfsizlik sababli qabul qilinmaydi";
