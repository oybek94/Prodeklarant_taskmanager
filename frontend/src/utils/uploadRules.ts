/** Server qoidalari bilan bir xil: backend/src/utils/upload-guard.ts */
export const DOCUMENT_EXTENSIONS = ['.pdf', '.jpg', '.jpeg', '.jfif', '.png', '.webp', '.heic', '.heif', '.tif', '.tiff', '.doc', '.docx', '.xls', '.xlsx', '.csv', '.txt', '.zip', '.rar'];
export const DOCUMENT_ACCEPT = DOCUMENT_EXTENSIONS.join(',');
const MAX_FILES = 20;
const MB = 1024 * 1024;
const MAX_FILE_MB = 50;
/** nginx bitta so'rovga 200 MB beradi */
const MAX_TOTAL_MB = 190;

/** @returns yuklashdan oldin ko'rsatiladigan xato yoki null */
export const documentUploadError = (files: readonly Pick<File, 'name' | 'size'>[]): string | null => {
  if (files.length > MAX_FILES) return `Bir martada ko'pi bilan ${MAX_FILES} ta fayl yuklash mumkin`;
  const badType = files.find(({ name }) => !DOCUMENT_EXTENSIONS.some((extension) => name.toLowerCase().endsWith(extension)));
  if (badType) return `"${badType.name}" qabul qilinmaydi. Mumkin: PDF, rasm, Word, Excel, TXT, ZIP`;
  const tooBig = files.find(({ size }) => size > MAX_FILE_MB * MB);
  if (tooBig) return `"${tooBig.name}" juda katta (ko'pi bilan ${MAX_FILE_MB} MB)`;
  if (files.reduce((sum, { size }) => sum + size, 0) > MAX_TOTAL_MB * MB) return `Fayllar birga juda katta (ko'pi bilan ${MAX_TOTAL_MB} MB). Bo'lib yuklang`;
  return null;
};
