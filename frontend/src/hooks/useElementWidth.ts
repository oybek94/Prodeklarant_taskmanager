import { useCallback, useState } from 'react';

/**
 * Elementning o'z kengligi (px). Oynaniki emas: yon menyu ochiq-yopiqligi ham hisobga olinadi.
 * Hali o'lchanmagan yoki ko'rinmayotgan bo'lsa null.
 */
export const useElementWidth = <T extends HTMLElement>() => {
  const [width, setWidth] = useState<number | null>(null);
  const ref = useCallback((element: T | null) => {
    if (!element) return;
    const measure = () => setWidth(element.clientWidth || null);
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
};
