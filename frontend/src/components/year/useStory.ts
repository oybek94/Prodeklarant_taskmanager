import { useCallback, useEffect, useRef, useState } from 'react';

/** Shundan uzoq bosib turilsa bu to'xtatib o'qish, keyingisiga o'tish emas */
const HOLD_MS = 350;

const reducedMotion = (): boolean => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

/**
 * Istoriya o'ynatgichi. Birinchi ekranda "Boshlash" bosilmaguncha va oxirgisida (maqsad) vaqt yurmaydi.
 * `msOf` — shu istoriya necha millisekund turishi.
 */
export function useStory(count: number, msOf: (index: number) => number) {
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [held, setHeld] = useState(false);
  const [hidden, setHidden] = useState(false);
  const running = playing && !held && !hidden && index > 0 && index < count - 1;

  /** Joriy istoriyaning qolgan vaqti: to'xtab davom etsa boshidan sanalmaydi */
  const slot = useRef({ index: -1, left: 0 });
  useEffect(() => {
    if (slot.current.index !== index) slot.current = { index, left: msOf(index) };
    if (!running) return;
    const current = slot.current;
    const began = Date.now();
    const timer = window.setTimeout(() => setIndex(index + 1), current.left);
    return () => {
      window.clearTimeout(timer);
      current.left = Math.max(200, current.left - (Date.now() - began));
    };
  }, [index, running, msOf]);

  // Boshqa ilovaga o'tib qaytganda istoriya o'tib ketgan bo'lmasin
  useEffect(() => {
    const onVisibility = () => setHidden(document.hidden);
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  const go = useCallback((step: 1 | -1) => {
    const next = Math.max(0, Math.min(count - 1, index + step));
    if (next === index) return;
    setIndex(next);
    if (next === 0) setPlaying(false);
    else if (index === 0) setPlaying(!reducedMotion());
  }, [count, index]);

  const downAt = useRef<number | null>(null);
  const wasHeld = useRef(false);
  const release = () => {
    if (downAt.current === null) return;
    wasHeld.current = Date.now() - downAt.current > HOLD_MS;
    downAt.current = null;
    setHeld(false);
  };
  /** Ekranning chap yoki o'ng yarmi: bossa o'tadi, bosib tursa to'xtaydi */
  const zone = (step: 1 | -1) => ({
    onPointerDown: () => { downAt.current = Date.now(); wasHeld.current = false; setHeld(true); },
    onPointerUp: release,
    onPointerCancel: release,
    onPointerLeave: release,
    onClick: () => { if (wasHeld.current) wasHeld.current = false; else go(step); },
  });

  return { index, playing, running, go, zone, toggle: () => setPlaying((on) => !on) };
}
