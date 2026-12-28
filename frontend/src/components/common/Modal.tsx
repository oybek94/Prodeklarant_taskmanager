import { useContext, useLayoutEffect, useRef, type DOMAttributes, type ReactNode } from 'react';
import { motion } from 'framer-motion';
import { Icon } from '@iconify/react';
import { twMerge } from 'tailwind-merge';
import { ModalOverlay } from './ModalOverlay';
import { ModalCloseContext } from './modalClose';
import { SECONDARY } from './ui';

const WIDTHS = {
  sm: 'max-w-md',
  md: 'max-w-lg',
  lg: 'max-w-2xl',
  xl: 'max-w-3xl',
  full: 'max-w-6xl',
};

interface ModalProps {
  /** Sarlavha — ekran o'quvchi uchun oyna nomi ham shu */
  title: string;
  subtitle?: ReactNode;
  /** Sarlavha yonidagi belgi (solar:*-bold-duotone) */
  icon?: string;
  size?: keyof typeof WIDTHS;
  /** Pastki qator: avval ikkinchi darajali tugma, eng o'ngda asosiy amal */
  footer?: ReactNode;
  onClose: () => void;
  /** false: saqlash/yuklash ketyapti, oyna yopilmaydi */
  dismissible?: boolean;
  closeOnBackdrop?: boolean;
  guardInput?: boolean;
  /** Saqlanmagan o'zgarish bormi: berilsa guardInput o'rniga shu ishlatiladi */
  dirty?: boolean;
  /** Bo'lim yoki qadam nomi: o'zgarsa oyna ichi tepasidan ko'rsatiladi */
  scrollKey?: string | number;
  /** Telefonda ham kichik oyna bo'lib qoladi */
  compact?: boolean;
  /** Parda klassi (z-index) */
  className?: string;
  cardClassName?: string;
  /** Oynaning butun yuzasiga fayl tashlash */
  dropTarget?: Pick<DOMAttributes<HTMLDivElement>, 'onDragEnter' | 'onDragLeave' | 'onDragOver' | 'onDrop'>;
  /** Kartochka ustidagi qatlam (fayl tashlash ishorasi) */
  overlay?: ReactNode;
  children: ReactNode;
}

function CloseButton({ disabled }: { disabled: boolean }) {
  const requestClose = useContext(ModalCloseContext);
  return (
    <button
      type="button"
      onClick={requestClose}
      disabled={disabled}
      title="Yopish"
      aria-label="Yopish"
      className="-mr-1.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-700 disabled:cursor-not-allowed disabled:opacity-40"
    >
      <Icon icon="solar:close-circle-bold-duotone" className="h-5 w-5" aria-hidden="true" />
    </button>
  );
}

/** Pastki qatordagi "Bekor qilish": yopish belgisi bilan bir xil yo'l, kiritilgan narsa bo'lsa avval so'raydi */
export function ModalCancelButton({ disabled }: { disabled?: boolean }) {
  const requestClose = useContext(ModalCloseContext);
  return <button type="button" onClick={requestClose} disabled={disabled} className={SECONDARY}>Bekor qilish</button>;
}

/**
 * Oynalarning yagona ramkasi: sarlavha va tugmalar joyida turadi, faqat o'rtasi aylanadi.
 * Yopish belgisi Escape bilan bir xil yo'ldan yopadi (guardInput bo'lsa avval so'raydi).
 */
export function Modal({
  title, subtitle, icon, size = 'md', footer, onClose, dismissible = true, closeOnBackdrop, guardInput, dirty, scrollKey, compact, className, cardClassName, dropTarget, overlay, children,
}: ModalProps) {
  const bodyRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => { if (bodyRef.current) bodyRef.current.scrollTop = 0; }, [scrollKey]);
  return (
    <ModalOverlay
      onClose={onClose}
      label={title}
      dismissible={dismissible}
      closeOnBackdrop={closeOnBackdrop}
      guardInput={guardInput}
      dirty={dirty}
      compact={compact}
      className={twMerge('p-4', className)}
    >
      <motion.div
        className={twMerge('relative flex max-h-[90vh] w-full flex-col overflow-hidden rounded-2xl bg-white shadow-2xl', WIDTHS[size], cardClassName)}
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 16 }}
        transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        {...dropTarget}
      >
        {overlay}
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-gray-200 px-4 py-3.5 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            {icon && (
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-50 dark:bg-indigo-500/15">
                <Icon icon={icon} className="h-5 w-5 text-indigo-600" aria-hidden="true" />
              </span>
            )}
            <div className="min-w-0">
              <h2 className="m-0 break-words text-lg font-semibold leading-tight text-gray-900">{title}</h2>
              {subtitle && <p className="mt-0.5 mb-0 text-xs leading-snug text-gray-600">{subtitle}</p>}
            </div>
          </div>
          <CloseButton disabled={!dismissible} />
        </div>
        <div ref={bodyRef} className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6">{children}</div>
        {footer && (
          <div className="flex shrink-0 items-center justify-end gap-2.5 border-t border-gray-200 px-4 py-3 max-sm:[&>a]:flex-1 max-sm:[&>button]:flex-1 sm:px-6 [&>a]:min-h-10 [&>button]:min-h-10">
            {footer}
          </div>
        )}
      </motion.div>
    </ModalOverlay>
  );
}
