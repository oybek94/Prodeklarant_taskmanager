import { useEffect, useRef } from 'react';
import toast from 'react-hot-toast';
import apiClient from '../../../lib/api';
import { fieldLayoutKey, readFieldLayout, type FieldLayout } from '../fieldLayout';

interface UseContractFieldLayoutParams {
  contractId: string;
  /** Faqat YANGI invoys va u yuklanib bo'lgach: saqlangan invoys o'z ko'rinishida qoladi */
  enabled: boolean;
  layout: FieldLayout;
  setLayout: (layout: FieldLayout) => void;
}

/** Yangi invoysga shu shartnomada oxirgi belgilangan maydonlar joylashuvini qo'yadi */
export function useContractFieldLayout({ contractId, enabled, layout, setLayout }: UseContractFieldLayoutParams): void {
  const latest = useRef(layout);
  useEffect(() => { latest.current = layout; }, [layout]);
  /** Yuklangandagi joylashuv (nusxa olinganda — asl invoysniki): shartnomaniki yo'q bo'lsa shu */
  const initial = useRef<FieldLayout | null>(null);
  /** Dastur oxirgi qo'ygani. Hozirgisi boshqacha bo'lsa, uni xodim o'zgartirgan — tegilmaydi */
  const applied = useRef('');

  useEffect(() => {
    if (!enabled) { initial.current = null; return; }
    if (!initial.current) {
      initial.current = latest.current;
      applied.current = fieldLayoutKey(latest.current);
    }
    if (!contractId) return;
    const fallback = initial.current;
    let cancelled = false;
    apiClient.get<{ layout?: Parameters<typeof readFieldLayout>[0] }>('/invoices/field-layout', { params: { contractId } })
      .then(({ data }) => {
        if (cancelled || fieldLayoutKey(latest.current) !== applied.current) return;
        const next = data.layout ? readFieldLayout(data.layout) : fallback;
        if (fieldLayoutKey(next) === applied.current) return;
        applied.current = fieldLayoutKey(next);
        setLayout(next);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        console.error('Error loading field layout:', error);
        toast.error("Shartnomada belgilangan maydonlar joylashuvi yuklanmadi, standart joylashuv qo'yildi");
      });
    return () => { cancelled = true; };
  }, [contractId, enabled, setLayout]);
}
