import { useState, useMemo, useEffect, useRef } from 'react';
import type { ColumnLabels, CustomField, InvoiceFormData, InvoiceItem, VisibleColumns } from '../types';
import type { PdfFontSizes } from '../pdf/pdfFontSizes';
import { fieldLayoutKey, type FieldLayout } from '../fieldLayout';

/** Hujjat ko'rinishi: ustunlar, "ko'z" belgilari, maydonlar joylashuvi, PDF shrifti. Invoys bilan birga saqlanadi. */
interface InvoiceLayout {
  visibleColumns: VisibleColumns;
  columnLabels: ColumnLabels;
  columnOrder: string[];
  additionalInfoVisible: Record<string, boolean>;
  fieldLayout: FieldLayout;
  pdfFontSizes: PdfFontSizes;
}

interface UseInvoiceSnapshotProps {
  form: InvoiceFormData;
  items: InvoiceItem[];
  selectedContractId: string;
  customFields: CustomField[];
  specCustomFields: CustomField[];
  packingCustomFields: CustomField[];
  layout: InvoiceLayout;
  /** false — invoys qulflangan: saqlab bo'lmaydi, demak saqlanmagan o'zgarish ham yo'q */
  editable: boolean;
  saving?: boolean;
  loading?: boolean;
}

interface Snapshot {
  data: string;
  layout: string;
}

/** Yuklangandan keyin avtomatik to'ldirish (shartnoma, yorliqlar) tinchishi uchun kutiladi */
const SETTLE_MS = 1500;
/** Shundan keyin ham kechikkan avtomatik o'zgarishlar shuncha vaqt "saqlangan" holatga qo'shiladi */
const LATE_AUTOFILL_MS = 5000;

const sameSnapshot = (a: Snapshot, b: Snapshot) => a.data === b.data && a.layout === b.layout;

/** Belgi olib qayta qo'yilsa yozuv {} dan {a: true} ga aylanadi, ma'no esa o'sha: faqat ma'no solishtiriladi */
const layoutKey = ({ visibleColumns, columnLabels, columnOrder, additionalInfoVisible, fieldLayout, pdfFontSizes }: InvoiceLayout) =>
  JSON.stringify([
    columnOrder.map((key) => [key, Boolean(visibleColumns[key]), columnLabels[key] ?? '']),
    Object.keys(additionalInfoVisible).filter((key) => additionalInfoVisible[key] === false).sort(),
    fieldLayoutKey(fieldLayout),
    Object.entries(pdfFontSizes).sort(([a], [b]) => a.localeCompare(b)),
  ]);

/** Foydalanuvchining o'zi biror narsani o'zgartirdimi (dastur to'ldirgani emas) */
const isUserEdit = (event: Event): boolean => {
  if (!(event.target instanceof Element) || !event.target.closest('.invoice-form, [role="dialog"]')) return false;
  return event.type !== 'click' || event.target.closest('button, input[type="checkbox"]') !== null;
};

export const useInvoiceSnapshot = ({
  form,
  items,
  selectedContractId,
  customFields,
  specCustomFields,
  packingCustomFields,
  layout,
  editable,
  saving = false,
  loading = false,
}: UseInvoiceSnapshotProps) => {
  const [saved, setSaved] = useState<Snapshot | null>(null);
  const [markSnapshotAfterSave, setMarkSnapshotAfterSave] = useState(false);

  const data = useMemo(
    () => JSON.stringify({ form, items, selectedContractId, customFields, specCustomFields, packingCustomFields }),
    [form, items, selectedContractId, customFields, specCustomFields, packingCustomFields]
  );
  const layoutText = layoutKey(layout);
  const current = useMemo<Snapshot>(() => ({ data, layout: layoutText }), [data, layoutText]);

  const latest = useRef(current);
  useEffect(() => { latest.current = current; }, [current]);

  const userEdited = useRef(false);
  const absorbUntil = useRef(0);

  // Boshqa invoys yuklanyapti (yoki yangi invoys saqlangach o'z sahifasiga o'tdi): hisob yangidan
  useEffect(() => {
    if (!loading) return;
    setSaved(null);
    userEdited.current = false;
  }, [loading]);

  useEffect(() => {
    if (loading) return;
    // Capture: maydon qiymati React holatiga tushishidan OLDIN — `latest` hali o'zgarishsiz
    const onEdit = (event: Event) => {
      if (userEdited.current || !isUserEdit(event)) return;
      userEdited.current = true;
      setSaved((prev) => prev ?? latest.current);
    };
    const events = ['input', 'click', 'drop'] as const;
    events.forEach((name) => document.addEventListener(name, onEdit, true));
    return () => events.forEach((name) => document.removeEventListener(name, onEdit, true));
  }, [loading]);

  useEffect(() => {
    if (!markSnapshotAfterSave) return;
    setSaved(current);
    setMarkSnapshotAfterSave(false);
  }, [markSnapshotAfterSave, current]);

  useEffect(() => {
    if (loading || saved) return;
    const timer = setTimeout(() => {
      if (userEdited.current) return;
      setSaved(current);
      absorbUntil.current = Date.now() + LATE_AUTOFILL_MS;
    }, SETTLE_MS);
    return () => clearTimeout(timer);
  }, [loading, saved, current]);

  useEffect(() => {
    if (!saved || userEdited.current || markSnapshotAfterSave || sameSnapshot(saved, current) || Date.now() >= absorbUntil.current) return;
    setSaved(current);
    absorbUntil.current = Date.now() + LATE_AUTOFILL_MS;
  }, [saved, current, markSnapshotAfterSave]);

  const comparable = editable && saved !== null;
  const dataDirty = comparable && saved.data !== current.data;

  return {
    setMarkSnapshotAfterSave,
    /** Chiqib ketsa yo'qoladigan biror narsa bor */
    isDirty: dataDirty || (comparable && saved.layout !== current.layout),
    /** Hujjatlar bazadagi ma'lumotdan yasaladi. Ko'rinish sozlamasi ularni to'xtatmaydi. */
    templatesDisabled: saving || dataDirty,
  };
};
