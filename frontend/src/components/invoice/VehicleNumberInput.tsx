import { useEffect, useId, useState } from 'react';
import type { KeyboardEvent } from 'react';
import apiClient from '../../lib/api';

/** Kamida shuncha raqam/lotin harfi yozilgach takliflar so'raladi (backend bilan bir xil) */
const MIN_CHARS = 6;
const DEBOUNCE_MS = 250;

const countPlateChars = (value: string) => value.replace(/[^0-9A-Za-z]/g, '').length;

interface VehicleNumberInputProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  className?: string;
  invalid?: boolean;
  /** Xato matnining id'si */
  describedBy?: string;
}

/** Avtoraqam maydoni: 6 ta belgidan keyin oldingi invoyslardagi mos raqamlarni tanlash uchun chiqaradi. */
export function VehicleNumberInput({ id, value, onChange, onBlur, className, invalid, describedBy }: VehicleNumberInputProps) {
  const listId = useId();
  // Faqat foydalanuvchi yozganda to'ladi: modal ochilganda yoki tanlangandan keyin ro'yxat chiqmaydi
  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [activeIdx, setActiveIdx] = useState(-1);

  useEffect(() => {
    if (!query) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const { data } = await apiClient.get<{ suggestions: string[] }>('/invoices/vehicle-suggestions', {
          params: { q: query },
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;
        setSuggestions(data.suggestions.filter((s) => s !== query));
        setActiveIdx(-1);
      } catch {
        // Taklif — yordamchi qulaylik: xato bo'lsa raqam qo'lda yozilaveradi
      }
    }, DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  const close = () => {
    setQuery('');
    setSuggestions([]);
    setActiveIdx(-1);
  };

  const handleType = (raw: string) => {
    onChange(raw);
    const next = raw.replace(/[\u0400-\u04FF]/g, '').trim();
    setSuggestions([]);
    setActiveIdx(-1);
    setQuery(countPlateChars(next) >= MIN_CHARS ? next : '');
  };

  const select = (plate: string) => {
    onChange(plate);
    close();
  };

  const open = suggestions.length > 0;

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (!open) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIdx((i) => (i + 1) % suggestions.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIdx((i) => (i <= 0 ? suggestions.length - 1 : i - 1));
    } else if (e.key === 'Enter' && activeIdx >= 0) {
      e.preventDefault();
      select(suggestions[activeIdx]);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close();
    }
  };

  return (
    <div className="relative">
      <input
        id={id}
        type="text"
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={activeIdx >= 0 ? `${listId}-${activeIdx}` : undefined}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        autoComplete="off"
        value={value}
        onChange={(e) => handleType(e.target.value)}
        onKeyDown={handleKeyDown}
        onBlur={() => {
          close();
          onBlur?.();
        }}
        required
        pattern={"[^\u0400-\u04FF]*"}
        title="Faqat lotin harflarida yozing (kirill qabul qilinmaydi)"
        className={className}
      />
      {open && (
        <ul
          id={listId}
          role="listbox"
          aria-label="Oldin kiritilgan avtoraqamlar"
          className="absolute left-0 right-0 top-full z-30 m-0 mt-1 max-h-56 list-none overflow-y-auto rounded-lg border border-[#E3E5EE] bg-white p-1 shadow-lg"
        >
          {suggestions.map((plate, idx) => (
            <li
              key={plate}
              id={`${listId}-${idx}`}
              role="option"
              aria-selected={idx === activeIdx}
              // mousedown: input fokusi yo'qolib ro'yxat yopilib qolmasin
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => select(plate)}
              onMouseEnter={() => setActiveIdx(idx)}
              className={`cursor-pointer rounded-md px-2.5 py-1.5 text-sm text-[#151827] ${idx === activeIdx ? 'bg-indigo-50' : ''}`}
            >
              {plate}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
