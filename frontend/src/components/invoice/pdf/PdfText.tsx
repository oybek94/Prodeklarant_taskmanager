import React from 'react';
import { Text as BaseText } from '@react-pdf/renderer';

/** Bundan uzun bo'shliqsiz matn (email, havola) tor katakdan chiqib ketmasligi uchun bo'linaveradi */
const LONGEST_WHOLE_WORD = 30;

/**
 * @react-pdf lotincha so'zni qator oxirida inglizcha bo'g'in qoidasi bilan bo'ladi: SWIFT kodi
 * "NM-NAUZ22", ko'cha nomi "Na-munaviy" bo'lib chiqardi. Bojxona hujjatida kod va nom butun turishi shart.
 * Kutubxona ikkinchi argumentda o'zining bo'lish funksiyasini beradi, lekin turida ko'rsatilmagan.
 */
const keepWordWhole = (word: string, split?: (word: string) => string[]): string[] =>
  word.length > LONGEST_WHOLE_WORD && split ? split(word) : [word];

/** Invoys PDF'idagi barcha matn shu orqali chiziladi (`@react-pdf` ning `Text` i to'g'ridan ishlatilmaydi) */
export const Text: React.FC<React.ComponentProps<typeof BaseText>> = (props) => (
  <BaseText hyphenationCallback={keepWordWhole} {...props} />
);
