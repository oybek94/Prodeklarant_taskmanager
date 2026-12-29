import { useState, type KeyboardEvent, type MouseEvent } from 'react';

/**
 * Grafikdagi bitta belgini (kun, oy) tanlash: bosish yoki strelkalar. Belgilar ko'p bo'lgani uchun Tab bilan bittalab
 * yurilmaydi, butun grafik bitta "slider". Bosiladigan joyda `data-key` turadi.
 */
export function usePicked(keys: string[], steps: Record<string, number>) {
  const [chosen, setChosen] = useState<string | null>(null);
  const index = chosen === null ? -1 : keys.indexOf(chosen);
  const last = keys.length - 1;
  return {
    /** Tanlangan belgi o'rni, tanlanmagan bo'lsa -1 */
    index,
    slider: {
      role: 'slider',
      tabIndex: 0,
      'aria-valuemin': 1,
      'aria-valuemax': keys.length,
      'aria-valuenow': (index < 0 ? last : index) + 1,
      onKeyDown: (event: KeyboardEvent) => {
        const next = event.key === 'Home' ? 0 : event.key === 'End' ? last : event.key in steps ? (index < 0 ? last : index + steps[event.key]) : null;
        if (next === null) return;
        event.preventDefault();
        if (next >= 0 && next <= last) setChosen(keys[next]);
      },
      onClick: (event: MouseEvent) => {
        const key = (event.target as HTMLElement).closest<HTMLElement>('[data-key]')?.dataset.key;
        if (key) setChosen(key === chosen ? null : key);
      },
    },
  };
}
