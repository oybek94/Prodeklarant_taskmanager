import toast from 'react-hot-toast';
// Tasks sahifasidagi fayl yuklab olish va ko'rish uchun helper hook

import apiClient from '../../lib/api';
import { getFreshAccessToken } from '../../lib/session';

const TOO_MANY_DOWNLOADS = "Juda ko'p hujjat ochildi. Birozdan keyin urinib ko'ring yoki adminga murojaat qiling.";

/**
 * Faylni /api/secure-uploads orqali JWT token bilan yuklab olish
 * Foydalanuvchi login qilmagan bo'lsa fayl yuklanmaydi
 */
export const useFileHelpers = () => {
  const buildSecureUrl = (fileUrl: string): string => {
    const baseUrl =
      apiClient.defaults.baseURL ||
      (import.meta.env.PROD ? '/api' : 'http://localhost:3001/api');
    const baseOrigin = baseUrl.replace(/\/api$/, '');

    // /uploads/documents/file.pdf → documents/file.pdf
    const securePath = fileUrl.replace(/^\/uploads\//, '');
    const urlParts = securePath.split('/');
    const fileNamePart = urlParts[urlParts.length - 1];
    const encodedFileName = encodeURIComponent(decodeURIComponent(fileNamePart));
    const folderPath = urlParts.slice(0, -1).join('/');

    return `${baseOrigin}/api/secure-uploads/${folderPath}/${encodedFileName}`;
  };

  /**
   * Faylni yuklab olish (brauzerda ochmasdan)
   * @param fileUrl - DB'dagi fileUrl (masalan: /uploads/documents/file.pdf)
   * @param originalName - Asl fayl nomi (timestamp'siz)
   */
  const downloadFile = async (fileUrl: string, originalName?: string): Promise<void> => {
    const secureUrl = buildSecureUrl(fileUrl);
    const fileNameFromUrl = fileUrl.split('/').pop() || 'file';

    try {
      const token = await getFreshAccessToken();
      const response = await fetch(secureUrl, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (response.status === 429) {
        toast.error(TOO_MANY_DOWNLOADS);
        return;
      }
      if (!response.ok) throw new Error(`Fayl topilmadi (${response.status})`);

      const blob = await response.blob();
      downloadBlob(blob, originalName || fileNameFromUrl);
    } catch (error) {
      console.error('Download error:', error);
      toast.error('Faylni yuklab olishda xatolik yuz berdi');
    }
  };

  /**
   * Faylni ko'rish uchun blob URL yaratish
   * img/iframe src uchun — custom header yuborib bo'lmaydi,
   * shuning uchun avval fetch qilib blob URL yaratamiz
   * @returns blob URL yoki null (xato bo'lsa)
   */
  const getPreviewBlobUrl = async (fileUrl: string): Promise<string | null> => {
    const secureUrl = buildSecureUrl(fileUrl);

    try {
      const token = await getFreshAccessToken();
      const response = await fetch(secureUrl, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (response.status === 429) toast.error(TOO_MANY_DOWNLOADS);
      if (!response.ok) throw new Error(`Fayl topilmadi (${response.status})`);

      const blob = await response.blob();
      return window.URL.createObjectURL(blob);
    } catch (error) {
      console.error('Preview error:', error);
      return null;
    }
  };

  /**
   * Blob'dan faylni yuklab olish — markazlashtirilgan utility.
   * createElement('a') → click → cleanup logikasini bitta joyda saqlash.
   * 
   * @param blob - Yuklab olinadigan Blob
   * @param filename - Fayl nomi (masalan: "sticker-123.png")
   */
  const downloadBlob = (blob: Blob, filename: string): void => {
    const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
    const isPdf = filename.toLowerCase().endsWith('.pdf') || blob.type === 'application/pdf';

    if (isIOS && isPdf) {
      // Web Share API with files — sends actual file, not a blob URL.
      const pdfBlob = blob.type === 'application/pdf' ? blob : new Blob([blob], { type: 'application/pdf' });
      const file = new File([pdfBlob], filename, { type: 'application/pdf' });
      if (typeof navigator.share === 'function' && navigator.canShare?.({ files: [file] })) {
        navigator.share({ files: [file], title: filename }).catch(() => {
          const url = window.URL.createObjectURL(pdfBlob);
          window.open(url, '_blank');
          setTimeout(() => window.URL.revokeObjectURL(url), 5000);
        });
        return;
      }
      // Fallback: open in new tab (older iOS)
      const url = window.URL.createObjectURL(pdfBlob);
      window.open(url, '_blank');
      setTimeout(() => window.URL.revokeObjectURL(url), 5000);
      return;
    }

    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => window.URL.revokeObjectURL(url), 100);
  };

  return { downloadFile, downloadBlob, getPreviewBlobUrl, buildSecureUrl };
};
