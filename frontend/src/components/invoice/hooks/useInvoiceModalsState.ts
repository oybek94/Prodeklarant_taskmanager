import { useState, useCallback, useMemo } from 'react';
import type { RegionCode, FssFilePrefix } from '../types';
import type { PdfFontSizes } from '../pdf/pdfFontSizes';
import { DEFAULT_FIELD_LAYOUT, fieldVisibility, toggleFieldVisibility, type FieldLayout } from '../fieldLayout';

export const useInvoiceModalsState = () => {
  const [showAdditionalInfoModal, setShowAdditionalInfoModal] = useState(false);
  const [additionalInfoError, setAdditionalInfoError] = useState<string | null>(null);
  const [customFields, setCustomFields] = useState<Array<{ id: string; label: string; value: string }>>([]);
  const [specCustomFields, setSpecCustomFields] = useState<Array<{ id: string; label: string; value: string }>>([]);
  /** Faqat "Упаковочный лист" tabida ko'rinadigan maydonlar (masalan datchik seriya raqami) */
  const [packingCustomFields, setPackingCustomFields] = useState<Array<{ id: string; label: string; value: string }>>([]);

  /** Qo'shimcha maydonlar tartibi, hujjatdagi joyi va yashirilganlari */
  const [fieldLayout, setFieldLayout] = useState<FieldLayout>(DEFAULT_FIELD_LAYOUT);
  const toggleAdditionalInfoVisible = useCallback((key: string) => {
    setFieldLayout((prev) => toggleFieldVisibility(prev, key, customFields, packingCustomFields));
  }, [customFields, packingCustomFields]);
  const isAdditionalInfoVisible = useMemo(
    () => fieldVisibility(fieldLayout, customFields, packingCustomFields),
    [fieldLayout, customFields, packingCustomFields]
  );

  const [showAddFieldModal, setShowAddFieldModal] = useState(false);
  const [newFieldLabel, setNewFieldLabel] = useState('');

  const [regionCodes, setRegionCodes] = useState<RegionCode[]>([]);
  const [regionCodesLoading, setRegionCodesLoading] = useState(false);
  const [regionSearch, setRegionSearch] = useState('');
  const [showFssRegionModal, setShowFssRegionModal] = useState(false);
  const [fssFilePrefix, setFssFilePrefix] = useState<FssFilePrefix>('Ichki');
  const [fssAutoDownload, setFssAutoDownload] = useState(true);

  const [addressCopySuccess, setAddressCopySuccess] = useState(false);

  /** PDF bo'limlari uchun qo'lda belgilangan shrift o'lchamlari (pt) */
  const [showPdfFontSizeModal, setShowPdfFontSizeModal] = useState(false);
  const [pdfFontSizes, setPdfFontSizes] = useState<PdfFontSizes>({});

  return {
    showAdditionalInfoModal,
    setShowAdditionalInfoModal,
    additionalInfoError,
    setAdditionalInfoError,
    customFields,
    setCustomFields,
    specCustomFields,
    setSpecCustomFields,
    packingCustomFields,
    setPackingCustomFields,
    toggleAdditionalInfoVisible,
    isAdditionalInfoVisible,
    showAddFieldModal,
    setShowAddFieldModal,
    newFieldLabel,
    setNewFieldLabel,
    regionCodes,
    setRegionCodes,
    regionCodesLoading,
    setRegionCodesLoading,
    regionSearch,
    setRegionSearch,
    showFssRegionModal,
    setShowFssRegionModal,
    fssFilePrefix,
    setFssFilePrefix,
    fssAutoDownload,
    setFssAutoDownload,
    addressCopySuccess,
    setAddressCopySuccess,
    fieldLayout,
    setFieldLayout,
    showPdfFontSizeModal,
    setShowPdfFontSizeModal,
    pdfFontSizes,
    setPdfFontSizes,
  };
};
