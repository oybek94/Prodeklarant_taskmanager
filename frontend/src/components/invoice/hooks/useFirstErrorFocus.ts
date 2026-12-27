import { useEffect, useRef, useState, type RefObject } from 'react';
import toast from 'react-hot-toast';
import type { ColumnLabels, ViewTab } from '../types';
import type { InvoiceProblem } from '../invoiceErrors';

interface UseFirstErrorFocusParams {
  formRef: RefObject<HTMLFormElement | null>;
  viewTab: ViewTab;
  setViewTab: (tab: ViewTab) => void;
  columnLabels: ColumnLabels;
}

/**
 * Saqlab bo'lmaganda birinchi xato katakka olib boradi (sababi katakning o'z yonida yozilgan).
 * Ochiq varaqda xato maydon bo'lmasa — invoys varag'iga o'tadi. Ustuni yashirilgan bo'lsa,
 * o'tadigan joy yo'q: qaysi qator va ustun ekanini xabar aytadi.
 */
export const useFirstErrorFocus = ({ formRef, viewTab, setViewTab, columnLabels }: UseFirstErrorFocusParams) => {
  const [problem, showProblem] = useState<InvoiceProblem | null>(null);
  const handled = useRef<InvoiceProblem | null>(null);

  useEffect(() => {
    if (!problem || handled.current === problem) return;
    const field = formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
    if (!field && viewTab !== 'invoice') {
      setViewTab('invoice');
      return;
    }
    handled.current = problem;
    if (field) {
      field.focus({ preventScroll: true });
      field.scrollIntoView({ block: 'center', inline: 'nearest' });
      return;
    }
    const { row, column, message } = problem;
    toast.error(column === undefined || row === undefined
      ? message
      : `${row + 1}-qator, «${columnLabels[column] ?? column}»: ${message}. Ustun yashirilgan, uni «Ustunlar» menyusidan yoqing.`);
  }, [problem, formRef, viewTab, setViewTab, columnLabels]);

  return showProblem;
};
