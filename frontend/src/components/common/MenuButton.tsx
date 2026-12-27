import { Fragment, useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Icon } from '@iconify/react';
import { useClickOutside } from '../../hooks/useClickOutside';

export interface MenuAction {
  label: string;
  icon: string;
  onSelect: () => void;
  title?: string;
  /** Oldiga ajratuvchi chiziq qo'yiladi */
  separated?: boolean;
}

interface MenuButtonProps {
  label: string;
  icon: string;
  items: MenuAction[];
  title?: string;
  disabled?: boolean;
  className?: string;
}

const PANEL =
  'absolute left-0 top-full z-20 mt-1 w-64 rounded-lg border border-gray-200 bg-white py-1 shadow-lg max-sm:fixed max-sm:inset-x-4 max-sm:top-auto max-sm:w-auto';

/** hover:bg-gray-100 ataylab: gray-50 oq menyu fonida deyarli sezilmaydi */
const ITEM = 'flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-gray-700 transition-colors hover:bg-gray-100';

/** Ochiladigan menyu tugmasi. Klaviatura: strelkalar, Home/End, Enter; Escape yopib, tugmaga qaytaradi. */
export function MenuButton({ label, icon, items, title, disabled = false, className }: MenuButtonProps) {
  const [requested, setRequested] = useState(false);
  const open = requested && !disabled;
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  useClickOutside(rootRef, open, useCallback(() => setRequested(false), []));

  const options = () => [...(menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? [])];
  useEffect(() => {
    if (open) menuRef.current?.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus();
  }, [open]);

  const close = () => {
    triggerRef.current?.focus();
    setRequested(false);
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (!open) {
      if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
      event.preventDefault();
      setRequested(true);
      return;
    }
    // Fokus tugmaga qaytadi, Tab shu yerdan keyingi tugmaga o'zi o'tadi
    if (event.key === 'Tab') { close(); return; }
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      close();
      return;
    }
    const all = options();
    const at = all.indexOf(document.activeElement as HTMLButtonElement);
    const next = { ArrowDown: at + 1, ArrowUp: at < 0 ? all.length - 1 : at - 1, Home: 0, End: all.length - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    all[(next + all.length) % all.length]?.focus();
  };

  return (
    <div className="relative" ref={rootRef} onKeyDown={onKeyDown}>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setRequested((prev) => !prev)}
        disabled={disabled}
        className={className}
        title={title}
        aria-haspopup="menu"
        aria-expanded={open}
      >
        <Icon icon={icon} className="h-4 w-4" aria-hidden="true" />
        {label}
        <Icon icon="solar:alt-arrow-down-linear" className="h-3.5 w-3.5 opacity-60" aria-hidden="true" />
      </button>
      {open && (
        <div ref={menuRef} className={PANEL} role="menu" aria-label={label}>
          {items.map((item) => (
            <Fragment key={item.label}>
              {item.separated && <div role="separator" className="my-1 border-t border-gray-200" />}
              <button
                type="button"
                role="menuitem"
                tabIndex={-1}
                title={item.title}
                className={ITEM}
                onClick={() => { close(); item.onSelect(); }}
              >
                <Icon icon={item.icon} className="h-4 w-4 shrink-0 text-gray-500" aria-hidden="true" />
                {item.label}
              </button>
            </Fragment>
          ))}
        </div>
      )}
    </div>
  );
}
