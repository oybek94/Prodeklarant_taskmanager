import { useEffect, useRef, type RefObject } from 'react';

const FOCUSABLE = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

/** Ochiq oynalar navbati: Escape va Tab faqat eng ustidagisiga tegishli */
const openDialogs: symbol[] = [];

const isVisible = (el: HTMLElement): boolean =>
  !el.closest('[hidden],[inert]') && (typeof el.checkVisibility !== 'function' || el.checkVisibility());

interface UseDialogOptions {
  onClose: () => void;
  /** false bo'lsa (saqlash ketyapti) Escape oynani yopmaydi */
  dismissible?: boolean;
  /** Komponent doim o'rnatilgan, oyna esa keyin ochiladigan holatlar uchun */
  open?: boolean;
  /** Yopilganda fokus qaytadigan element. Berilmasa — ochilish paytidagi fokus. */
  opener?: Element | null;
}

/**
 * Modal oyna xulqi: Escape yopadi, Tab oynadan tashqariga chiqmaydi, yopilganda fokus
 * oynani ochgan tugmaga qaytadi. Ichki ro'yxatlar Escape'ni stopPropagation bilan o'zida ushlab qoladi.
 */
export function useDialog(ref: RefObject<HTMLElement | null>, { onClose, dismissible = true, open = true, opener }: UseDialogOptions): void {
  const latest = useRef({ onClose, dismissible });
  useEffect(() => { latest.current = { onClose, dismissible }; });

  useEffect(() => {
    if (!open) return;
    const id = Symbol('dialog');
    const returnTo = opener ?? document.activeElement;
    openDialogs.push(id);
    const dialog = ref.current;
    // autoFocus'li maydon bo'lsa, fokus unda qoladi
    if (!ref.current?.contains(document.activeElement)) ref.current?.focus({ preventScroll: true });

    const onKeyDown = (event: KeyboardEvent) => {
      if (openDialogs.at(-1) !== id) return;
      if (event.key === 'Escape') {
        event.stopPropagation();
        if (!event.defaultPrevented && latest.current.dismissible) latest.current.onClose();
        return;
      }
      if (event.key !== 'Tab' || !ref.current) return;
      const items = [...ref.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(isVisible);
      if (items.length === 0) { event.preventDefault(); return; }
      const active = document.activeElement;
      const outside = !ref.current.contains(active) || active === ref.current;
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && (outside || active === first)) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && (outside || active === last)) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKeyDown);

    return () => {
      document.removeEventListener('keydown', onKeyDown);
      openDialogs.splice(openDialogs.indexOf(id), 1);
      // Oyna ochiqligida fokus sahifadagi boshqa joyga ko'chirilgan bo'lsa (xato katak), u o'sha yerda qoladi
      const active = document.activeElement;
      const movedElsewhere = active !== null && active !== document.body && !dialog?.contains(active);
      if (!movedElsewhere && returnTo instanceof HTMLElement && returnTo.isConnected) returnTo.focus({ preventScroll: true });
    };
  }, [open, ref, opener]);
}
