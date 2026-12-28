import { useId, type ReactNode } from 'react';
import { DANGER, FIELD_LABEL, MUTED } from './ui';

export interface FieldIds { id: string; 'aria-invalid'?: true; 'aria-describedby'?: string }

/** Yorliq, izoh va xato matni; maydonning o'zi `children` da shu id bilan chiziladi */
export function Field({ label, hint, error, required, className = '', children }: {
  label: ReactNode;
  hint?: ReactNode;
  error?: string;
  required?: boolean;
  className?: string;
  children: (props: FieldIds) => ReactNode;
}) {
  const id = useId();
  const describedBy = [error && `${id}-error`, hint && `${id}-hint`].filter(Boolean).join(' ');
  return (
    <div className={`min-w-0 ${className}`}>
      <label htmlFor={id} className={`mb-1 block ${FIELD_LABEL}`}>{label}{required && <span className={DANGER} aria-hidden="true"> *</span>}</label>
      {children({ id, ...(error ? { 'aria-invalid': true } : {}), ...(describedBy ? { 'aria-describedby': describedBy } : {}) })}
      {error && <p id={`${id}-error`} role="alert" className={`mb-0 mt-1 text-[13px] ${DANGER}`}>{error}</p>}
      {hint && <p id={`${id}-hint`} className={`mb-0 mt-1 text-[13px] tabular-nums ${MUTED}`}>{hint}</p>}
    </div>
  );
}

/** Bittasi tanlanadigan katakchalar: haqiqiy radio, klaviaturada strelkalar bilan ham yuradi */
export function Choices<T extends string>({ label, options, value, onChange, className = 'grid gap-2 sm:grid-cols-2' }: {
  label: string;
  options: { value: T; label: string; hint?: string }[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
}) {
  const name = useId();
  return (
    <fieldset className="m-0 min-w-0 border-0 p-0">
      <legend className={`mb-1 p-0 ${FIELD_LABEL}`}>{label}</legend>
      <div className={className}>
        {options.map((option) => (
          <label
            key={option.value}
            className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-xl border border-[#D5D9E0] px-3 py-2 transition-colors hover:bg-[#F4F6F9] has-checked:border-[#004E98] has-checked:bg-[#EAF2FA] has-disabled:cursor-not-allowed dark:border-gray-700 dark:hover:bg-gray-700 dark:has-checked:border-[#8FBFEA] dark:has-checked:bg-[#1D3A57]"
          >
            <input type="radio" name={name} checked={value === option.value} onChange={() => onChange(option.value)} className="h-4 w-4 shrink-0 accent-[#004E98]" />
            <span className="min-w-0 text-sm font-medium text-[#151A22] dark:text-gray-100">
              {option.label}
              {option.hint && <span className={`block text-xs font-normal ${MUTED}`}>{option.hint}</span>}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
