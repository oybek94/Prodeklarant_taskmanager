import axios from 'axios';
import apiClient from './api';

/**
 * Yuklangan rasmlar (muhr, imzo, logotip) loginsiz ochilmaydi: `<img src>` token yubora olmagani uchun
 * rasm /api/secure-uploads dan token bilan olinib, sahifaga blob manzil sifatida beriladi.
 */
const resolved = new Map<string, string>();
const pending = new Map<string, Promise<string>>();

/** `/uploads/...` (yoki shu saytning to'liq manzili) → himoyalangan yo'l; tashqi manzil va data: uchun null */
export const secureUploadPath = (url: string): string | null => {
  const match = /^(?:https?:\/\/([^/]+))?\/uploads\/([^?#]+)/i.exec(url);
  if (!match || (match[1] && match[1] !== window.location.host)) return null;
  const segments = match[2].split('/').map((segment) => {
    try {
      return encodeURIComponent(decodeURIComponent(segment));
    } catch {
      return encodeURIComponent(segment);
    }
  });
  return `/secure-uploads/${segments.join('/')}`;
};

export const fetchUpload = async (path: string): Promise<Blob> =>
  (await apiClient.get<Blob>(path, { responseType: 'blob' })).data;

/** Allaqachon olingan rasm (bo'lmasa undefined) — qayta chizishda miltillamasin */
export const cachedImageUrl = (url: string): string | undefined => (secureUploadPath(url) ? resolved.get(url) : url);

export const loadSecureImage = (url: string): Promise<string> => {
  const path = secureUploadPath(url);
  if (!path) return Promise.resolve(url);
  const existing = pending.get(url);
  if (existing) return existing;
  const request = fetchUpload(path).then((blob) => {
    const objectUrl = URL.createObjectURL(blob);
    resolved.set(url, objectUrl);
    return objectUrl;
  });
  pending.set(url, request);
  // Xato keshda qolmasin — keyingi safar qayta urinib ko'riladi
  request.catch(() => pending.delete(url));
  return request;
};

const LOGO_FIELD = 'companyLogoUrl';
const SEAL_FIELDS = [
  'signatureUrl', 'sealUrl', 'sellerSignatureUrl', 'sellerSealUrl',
  'buyerSignatureUrl', 'buyerSealUrl', 'consigneeSignatureUrl', 'consigneeSealUrl',
] as const;
type ImageField = typeof LOGO_FIELD | (typeof SEAL_FIELDS)[number];

const usedFields = (withSeal: boolean): ImageField[] => [LOGO_FIELD, ...(withSeal ? SEAL_FIELDS : [])];

/** Sahifadagi `SecureImage` lar suratga olishdan (html2canvas) oldin tayyor bo'lsin; yo'q fayl to'xtatmaydi */
export const preloadContractImages = async (contract: Partial<Record<ImageField, string | null>> | null | undefined, withSeal: boolean): Promise<void> => {
  await Promise.allSettled(usedFields(withSeal).flatMap((field) => (contract?.[field] ? [loadSecureImage(contract[field])] : [])));
};

const toDataUri = (blob: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error("Rasmni o'qib bo'lmadi"));
    reader.readAsDataURL(blob);
  });

/**
 * PDF chizishdan oldin shartnoma rasmlarini hujjat ichiga joylaydi. Tarmoq yoki server xatosida XATO beradi:
 * aks holda PDF muhrsiz, lekin "muvaffaqiyatli" chiqardi. Faylning o'zi serverda yo'q bo'lsa (404) hujjat
 * rasmsiz chiqadi va `missing` da qaytadi — foydalanuvchi ogohlantiriladi.
 */
export async function inlineContractImages<T extends Partial<Record<ImageField, string | null>>>(
  contract: T,
  withSeal: boolean,
): Promise<{ contract: T; missing: number }> {
  const inlined: Partial<Record<ImageField, string>> = {};
  let missing = 0;
  await Promise.all(
    usedFields(withSeal).map(async (field) => {
      const url = contract[field];
      const path = url ? secureUploadPath(url) : null;
      if (!path) return;
      try {
        inlined[field] = await toDataUri(await fetchUpload(path));
      } catch (error) {
        if (!axios.isAxiosError(error) || error.response?.status !== 404) throw error;
        inlined[field] = '';
        missing++;
      }
    }),
  );
  return { contract: { ...contract, ...inlined }, missing };
}
