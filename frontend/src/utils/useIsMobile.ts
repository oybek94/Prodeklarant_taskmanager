import { useEffect, useState } from 'react';

const MOBILE_BREAKPOINT = 768;

/** Ekran `breakpoint` dan tormi. Sahifaga ko'proq joy kerak bo'lsa (keng jadval) kattaroq chegara beriladi */
export const useIsMobile = (breakpoint = MOBILE_BREAKPOINT) => {
  const [isMobile, setIsMobile] = useState(() => {
    if (typeof window === 'undefined') return false;
    return window.innerWidth < breakpoint;
  });

  useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.innerWidth < breakpoint);
    };

    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [breakpoint]);

  return isMobile;
};
