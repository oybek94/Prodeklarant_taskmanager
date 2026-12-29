import { useState } from 'react';

export type FormErrors<T> = Partial<Record<keyof T, string>>;
export interface FormState<T> {
  form: T;
  set: (patch: Partial<T>) => void;
  /** Saqlashga birinchi urinishdan keyin ko'rinadi */
  errors: FormErrors<T>;
  dirty: boolean;
  /** Xatosiz bo'lsa true, aks holda xatolar ko'rsatiladi */
  check: () => boolean;
}

export function useForm<T extends object>(start: T, validate: (form: T) => FormErrors<T>): FormState<T> {
  const [initial] = useState(start);
  const [form, setForm] = useState(initial);
  const [attempted, setAttempted] = useState(false);
  const found = validate(form);
  return {
    form,
    set: (patch) => setForm((prev) => ({ ...prev, ...patch })),
    errors: attempted ? found : {},
    dirty: JSON.stringify(form) !== JSON.stringify(initial),
    check: () => {
      setAttempted(true);
      return Object.keys(found).length === 0;
    },
  };
}
