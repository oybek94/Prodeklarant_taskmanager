import { useEffect, useRef } from 'react';
import toast from 'react-hot-toast';
import apiClient from '../../../lib/api';
import { DEFAULT_FIELD_LAYOUT, fieldLayoutKey, portableFieldLayout, readFieldLayout, type FieldLayout, type SavedFieldLayout } from '../fieldLayout';
import { parseSavedFields } from '../invoiceViewModel';

interface ContractLayoutResponse {
  layout?: (SavedFieldLayout & {
    /** Yo'q bo'lsa — shartnomada hali belgilanmagan, oxirgi invoysdagi holat */
    fieldLayoutAt?: string;
    customFields?: unknown;
    packingCustomFields?: unknown;
  }) | null;
}

interface UseContractFieldLayoutParams {
  contractId: string;
  /** Faqat YANGI invoys va u yuklanib bo'lgach: saqlangan invoys o'z ko'rinishida qoladi */
  enabled: boolean;
  layout: FieldLayout;
  setLayout: (layout: FieldLayout) => void;
}

/** Yangi invoysga shu shartnomada oxirgi belgilangan maydonlar joylashuvini (yashirilganlari bilan) qo'yadi */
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
    apiClient.get<ContractLayoutResponse>('/invoices/field-layout', { params: { contractId } })
      .then(({ data }) => {
        if (cancelled || fieldLayoutKey(latest.current) !== applied.current) return;
        const { layout: saved } = data;
        // Belgilanmagan shartnomada nusxa olingan invoysning o'z ko'rinishi ustun
        const isCopy = fieldLayoutKey(fallback) !== fieldLayoutKey(DEFAULT_FIELD_LAYOUT);
        const next = saved && (saved.fieldLayoutAt || !isCopy)
          ? portableFieldLayout(readFieldLayout(saved), parseSavedFields(saved.customFields), parseSavedFields(saved.packingCustomFields))
          : fallback;
        if (fieldLayoutKey(next) === applied.current) return;
        applied.current = fieldLayoutKey(next);
        setLayout(next);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        console.error('Error loading field layout:', error);
        toast.error("Shartnomada eslab qolingan maydon sozlamalari yuklanmadi. Maydonlarning joyi va yashirilganlarini tekshiring");
      });
    return () => { cancelled = true; };
  }, [contractId, enabled, setLayout]);
}
