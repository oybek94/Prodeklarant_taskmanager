import { useRef, useState, type ReactNode } from 'react';
import { motion } from 'framer-motion';
import { twMerge } from 'tailwind-merge';
import { confirmAction } from '../../lib/confirmAction';
import { ModalCloseContext } from './modalClose';
import { useDialog } from './useDialog';

interface ModalOverlayProps {
  /** Escape, fon bosilishi — oynaning "Bekor qilish" bilan bir xil yo'li */
  onClose: () => void;
  /** Ekran o'quvchi oynani shu nom bilan e'lon qiladi (odatda sarlavha) */
  label: string;
  /** false: saqlash/yuborish ketayotganda tasodifan yopilmaydi */
  dismissible?: boolean;
  /** false: fon bosilganda yopilmaydi (uzun forma) — Escape baribir ishlaydi */
  closeOnBackdrop?: boolean;
  /** Forma: biror maydon o'zgartirilgan bo'lsa, Escape yoki fon bosilganda avval so'raladi */
  guardInput?: boolean;
  /** Forma o'zi biladi: saqlanmagan o'zgarish bormi. Berilsa guardInput o'rniga shunga qaraladi (tugma bilan qilingan o'zgarish ham kiradi) */
  dirty?: boolean;
  /** Telefonda ham kichik oyna bo'lib qoladi (tasdiqlash, bitta savol); aks holda butun ekran */
  compact?: boolean;
  role?: 'dialog' | 'alertdialog';
  className?: string;
  children: ReactNode;
}

/** Dasturdagi barcha modal oynalarning yagona pardasi. Ichiga oyna kartochkasi beriladi. */
export function ModalOverlay({
  onClose, label, dismissible = true, closeOnBackdrop = true, guardInput = false, dirty, compact = false, role = 'dialog', className, children,
}: ModalOverlayProps) {
  const ref = useRef<HTMLDivElement>(null);
  // Birinchi chizishda olinadi: effektgacha autoFocus fokusni oyna ichiga olib kirib bo'ladi
  const [opener] = useState(() => document.activeElement);
  const touched = useRef(false);
  const requestClose = async () => {
    if ((dirty ?? (guardInput && touched.current)) && !(await confirmAction({
      title: "Kiritilgan ma'lumotlar saqlanmagan",
      message: "Oyna yopilsa, ular yo'qoladi.",
      confirmLabel: 'Saqlamay yopish',
    }))) return;
    onClose();
  };
  const close = () => { void requestClose(); };
  useDialog(ref, { onClose: close, dismissible, opener });

  return (
    <motion.div
      ref={ref}
      role={role}
      aria-modal="true"
      aria-label={label}
      tabIndex={-1}
      className={twMerge(
        compact && 'overlay-dialog p-4',
        'fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm outline-none',
        className,
      )}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18 }}
      // mousedown: matnni belgilab sichqonchani oyna tashqarisida qo'yib yuborish oynani yopmasin
      onMouseDown={(e) => { if (closeOnBackdrop && dismissible && e.target === e.currentTarget) close(); }}
      onInput={() => { touched.current = true; }}
    >
      <ModalCloseContext value={close}>{children}</ModalCloseContext>
    </motion.div>
  );
}
