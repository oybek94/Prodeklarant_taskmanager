import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { Icon } from '@iconify/react';
import apiClient from '../../lib/api';
import type { FieldIds } from './formFields';
import { INPUT, LINK, MUTED } from './ui';

export interface ClientOption {
  id: number;
  name: string;
}

interface Props extends FieldIds {
  value: number;
  /** Ro'yxat hali kelmagan yoki mijoz unda yo'q bo'lsa ko'rsatiladigan nom */
  fallbackName?: string;
  /** Filtrda: birinchi qator va bo'sh qiymat nomi ("Barcha mijozlar"), id = 0 */
  allLabel?: string;
  disabled?: boolean;
  onPick: (client: ClientOption) => void;
}

const MAX_VISIBLE = 50;

/** Yozib qidiriladigan mijoz tanlash (klaviatura: ↑ ↓ Enter, Esc yopadi) */
export default function ClientPicker({ value, fallbackName = '', allLabel, disabled, onPick, ...field }: Props) {
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [clients, setClients] = useState<ClientOption[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [highlight, setHighlight] = useState(0);

  const load = useCallback(() => {
    setFailed(false);
    apiClient.get<ClientOption[]>('/clients', { params: { selectList: true } })
      .then(({ data }) => setClients(data))
      .catch(() => setFailed(true));
  }, []);
  useEffect(() => load(), [load]);

  const selected = clients?.find(({ id }) => id === value)?.name ?? (value ? fallbackName : allLabel ?? '');
  const wanted = query.trim().toLowerCase();
  const found = [...(allLabel ? [{ id: 0, name: allLabel }] : []), ...(clients ?? [])].filter(({ name }) => name.toLowerCase().includes(wanted));
  const matches = found.slice(0, MAX_VISIBLE);
  const optionId = (index: number) => `${listId}-${index}`;

  const show = (text = '') => {
    setQuery(text);
    setHighlight(0);
    setOpen(true);
  };
  const pick = (client: ClientOption) => {
    setOpen(false);
    // Keyingi harf eski nomga qo'shilib ketmasin
    requestAnimationFrame(() => inputRef.current?.select());
    if (client.id !== value) onPick(client);
  };
  const move = (index: number) => {
    const next = Math.max(0, Math.min(index, matches.length - 1));
    setHighlight(next);
    document.getElementById(optionId(next))?.scrollIntoView({ block: 'nearest' });
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (open) move(highlight + (e.key === 'ArrowDown' ? 1 : -1));
      else show();
    } else if (e.key === 'Enter' && open) {
      e.preventDefault();
      if (matches[highlight]) pick(matches[highlight]);
    } else if (e.key === 'Escape' && open) {
      e.stopPropagation();
      setOpen(false);
    }
  };

  const note = failed
    ? <>Mijozlar ro'yxatini yuklab bo'lmadi <button type="button" onClick={load} className={`ml-1 h-11 font-semibold ${LINK}`}>Qayta urinish</button></>
    : !clients ? 'Mijozlar yuklanmoqda…' : matches.length === 0 && 'Mijoz topilmadi';

  return (
    <div className="relative">
      <input
        {...field}
        ref={inputRef}
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={open && matches[highlight] ? optionId(highlight) : undefined}
        autoComplete="off"
        disabled={disabled}
        value={open ? query : selected}
        placeholder={(open && selected) || 'Mijoz nomini yozing'}
        onFocus={(e) => e.target.select()}
        onClick={() => { if (!open) show(); }}
        onChange={(e) => show(e.target.value)}
        onBlur={() => setOpen(false)}
        onKeyDown={onKeyDown}
        className={`${INPUT} truncate pr-10`}
      />
      <Icon icon="solar:alt-arrow-down-bold-duotone" className={`pointer-events-none absolute top-1/2 right-3 h-5 w-5 -translate-y-1/2 transition-transform ${MUTED} ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      {open && (
        // Bosilganda maydon fokusni yo'qotmaydi, aks holda ro'yxat tanlashdan oldin yopilardi
        <div onMouseDown={(e) => e.preventDefault()} className="absolute z-40 mt-1 w-full overflow-hidden rounded-xl border border-[#D5D9E0] bg-white shadow-xl dark:border-gray-700 dark:bg-gray-800">
          {note && <p role={failed ? 'alert' : 'status'} className={`m-0 px-3 py-3 text-sm ${MUTED}`}>{note}</p>}
          <ul id={listId} role="listbox" aria-label="Mijozlar" className="m-0 max-h-64 list-none overflow-y-auto p-0">
            {matches.map((client, index) => (
              <li
                key={client.id}
                id={optionId(index)}
                role="option"
                aria-selected={client.id === value}
                onMouseEnter={() => setHighlight(index)}
                onClick={() => pick(client)}
                className={`flex min-h-11 cursor-pointer items-center justify-between gap-2 px-3 py-2 text-sm text-[#151A22] dark:text-gray-100 ${index === highlight ? 'bg-[#EAF2FA] dark:bg-[#1D3A57]' : ''} ${client.id === value ? 'font-semibold' : ''}`}
              >
                <span className="min-w-0 [overflow-wrap:anywhere]">{client.name}</span>
                {client.id === value && <Icon icon="solar:check-circle-bold-duotone" className={`h-5 w-5 shrink-0 ${LINK}`} aria-hidden="true" />}
              </li>
            ))}
          </ul>
          {found.length > MAX_VISIBLE && (
            <p className={`m-0 border-t border-[#E3E6EB] px-3 py-2 text-xs dark:border-gray-700 ${MUTED}`}>Yana {found.length - MAX_VISIBLE} ta bor: nomini yozib toping</p>
          )}
        </div>
      )}
    </div>
  );
}
