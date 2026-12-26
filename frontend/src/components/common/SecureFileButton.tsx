import type { ReactNode } from 'react';
import toast from 'react-hot-toast';
import { fetchUpload, secureUploadPath } from '../../lib/secureImage';

/** Brauzerda ochilganda skript ishlata olmaydigan turlar; qolgani faqat yuklab olinadi */
const VIEWABLE = /^(application\/pdf|image\/(png|jpe?g|gif|webp))$/i;

interface SecureFileButtonProps {
  fileUrl: string;
  fileName: string;
  mode: 'view' | 'download';
  title: string;
  className?: string;
  children: ReactNode;
}

/** Yuklangan faylni token bilan ochadi yoki yuklab oladi (`/uploads/...` ga oddiy havola ishlamaydi) */
export const SecureFileButton = ({ fileUrl, fileName, mode, title, className, children }: SecureFileButtonProps) => {
  const open = async () => {
    const path = secureUploadPath(fileUrl);
    if (!path) {
      window.open(fileUrl, '_blank', 'noopener,noreferrer');
      return;
    }
    // Oyna bosish paytida ochiladi — keyin ochilsa brauzer uni bloklaydi
    const tab = mode === 'view' ? window.open('', '_blank') : null;
    try {
      const blob = await fetchUpload(path);
      const url = URL.createObjectURL(blob);
      if (tab && VIEWABLE.test(blob.type)) {
        tab.opener = null;
        tab.location.href = url;
      } else {
        tab?.close();
        const link = document.createElement('a');
        link.href = url;
        link.download = fileName;
        link.click();
      }
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch {
      tab?.close();
      toast.error("Faylni ochib bo'lmadi");
    }
  };
  return (
    <button type="button" onClick={() => void open()} className={className} title={title} aria-label={title}>
      {children}
    </button>
  );
};
