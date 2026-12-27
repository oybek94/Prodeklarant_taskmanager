import { createContext } from 'react';

/** Oynani tasodifan yopish yo'li (Escape, fon, yopish belgisi): kiritilgan narsa bo'lsa ModalOverlay avval so'raydi */
export const ModalCloseContext = createContext<() => void>(() => {});
