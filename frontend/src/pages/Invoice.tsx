import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import toast from 'react-hot-toast';

import { useParams, useNavigate, useSearchParams, useLocation, type NavigateOptions, type To } from 'react-router-dom';

import { useAuth } from '../contexts/AuthContext';
import apiClient from '../lib/api';
import DateInput from '../components/DateInput';
import { Icon } from '@iconify/react';
import { useClickOutside } from '../hooks/useClickOutside';

import { useInvoiceSocket } from '../components/invoice/hooks/useInvoiceSocket';
import { useInvoiceColumns, findActiveCustomColumnKey } from '../components/invoice/hooks/useInvoiceColumns';
import { useInvoiceExtension } from '../components/invoice/hooks/useInvoiceExtension';
import { usePowerOfAttorneyBridge } from '../components/invoice/hooks/usePowerOfAttorneyBridge';
import { useInvoiceServiceAgreement } from '../components/invoice/hooks/useInvoiceServiceAgreement';
import { useInvoiceNumberCheck } from '../components/invoice/hooks/useInvoiceNumberCheck';
import { useProductOptions } from '../components/invoice/hooks/useProductOptions';
import { useInvoiceDownloads } from '../components/invoice/hooks/useInvoiceDownloads';
import { useInvoiceItems } from '../components/invoice/hooks/useInvoiceItems';
import { useInvoiceContract } from '../components/invoice/hooks/useInvoiceContract';
import { useInvoiceSave } from '../components/invoice/hooks/useInvoiceSave';
import { createLoadData } from '../components/invoice/hooks/useInvoiceLoader';
import { useInvoiceSnapshot } from '../components/invoice/hooks/useInvoiceSnapshot';
import { useFirstErrorFocus } from '../components/invoice/hooks/useFirstErrorFocus';
import { useInvoiceStages } from '../components/invoice/hooks/useInvoiceStages';
import { useInvoiceModalsState } from '../components/invoice/hooks/useInvoiceModalsState';
import { useInvoiceCalculations } from '../components/invoice/hooks/useInvoiceCalculations';
import { InvoiceChangeLog } from '../components/invoice/InvoiceChangeLog';
import { changesAfterError } from '../components/invoice/changeLogVisibility';
import { InvoiceWeightSummary } from '../components/invoice/InvoiceWeightSummary';
import { TareWarningModal } from '../components/invoice/TareWarningModal';
import { InvoiceSignatures, SpecSignatures } from '../components/invoice/InvoiceSignatures';
import { InvoiceModals } from '../components/invoice/InvoiceModals';
import { dismissRemovedToasts, showColumnRemovedToast } from '../components/invoice/rowRemovedToast';
import { InvoiceToolbar } from '../components/invoice/InvoiceToolbar';
import { InvoiceParties } from '../components/invoice/InvoiceParties';
import { InvoiceAdditionalInfoDisplay } from '../components/invoice/InvoiceAdditionalInfoDisplay';
import { DANGER, MUTED, SECONDARY } from '../components/common/ui';
import { inlineContractImages, preloadContractImages } from '../lib/secureImage';
import { InvoiceHeader } from '../components/invoice/InvoiceHeader';
import { InvoiceItemsTable } from '../components/invoice/InvoiceItemsTable';
import { InvoiceBottomActions } from '../components/invoice/InvoiceBottomActions';
import { InvoiceNotes } from '../components/invoice/InvoiceNotes';
import { documentFields } from '../components/invoice/fieldLayout';
import { useContractFieldLayout } from '../components/invoice/hooks/useContractFieldLayout';
import { InvoiceConflictWarning } from '../components/invoice/InvoiceConflictWarning';
import { InvoiceErrorReport } from '../components/invoice/InvoiceErrorReport';
import { InvoiceLockedNotice } from '../components/invoice/InvoiceLockedNotice';
import { LeaveInvoiceGuard } from '../components/invoice/LeaveInvoiceGuard';
import { ContractRequirementsNote } from '../components/invoice/ContractRequirementsNote';
import { InvoicePriceList } from '../components/invoice/InvoicePriceList';
import { sizePriceListPrintImages } from '../components/invoice/priceListPrintSizes';
import { orderVisibleColumns } from '../components/invoice/invoiceViewModel';

import axios from 'axios';
import {
  PdfMissingGlyphError,
  describeMissingGlyphs,
  PdfDroppedTextError,
  describeDroppedText,
} from '../components/invoice/pdf/pdfGlyphCheck';
import { buildPdfTranslatableTexts } from '../components/invoice/pdf/pdfTranslatableTexts';
import type { PdfLang } from '../components/invoice/pdf/pdfI18n';
import TaskProcessModal from '../components/tasks/TaskProcessModal';

import type {
  InvoiceItem,
  Invoice as InvoiceType,
  Contract,
  Task,
  RegionCode,
  SpecRow,
  ViewTab,
  FssFilePrefix,
  VisibleColumns,
  ColumnLabels,
  ColumnLabelKey,
  InvoiceFormData,
} from '../components/invoice/types';

import {
  resolveUploadUrl,
  canEditInvoices,
  UNIT_OPTIONS,
  DEFAULT_VISIBLE_COLUMNS,
  DEFAULT_COLUMN_LABELS,
  DEFAULT_INVOICE_FORM_STATE,
} from '../components/invoice/types';

import {
  formatDate,
  formatNumber,
  formatNumberFixed,
  getTareRange,
  isTareInRange,
  numberToWordsRu,
  getVehiclePlate,
} from '../components/invoice/invoiceUtils';

import { useDeliveryTerms } from '../components/invoice/useDeliveryTerms';
import { useCargoImport } from '../components/invoice/useCargoImport';
import '../components/invoice/invoice.css';

const Invoice = () => {
  const { user } = useAuth();
  const canEdit = canEditInvoices(user?.role);
  const { taskId, clientId, contractId } = useParams<{ taskId?: string; clientId?: string; contractId?: string }>();
  const location = useLocation();
  const locationState = location.state as { newInvoiceTaskForm?: { branchId: string; branchRegionText?: string; hasPsr: boolean; driverPhone?: string; comments?: string; contractNumber?: string }; duplicateInvoiceId?: number; viewOnly?: boolean };
  const newInvoiceTaskForm = locationState?.newInvoiceTaskForm;
  const duplicateInvoiceId = locationState?.duplicateInvoiceId;
  const viewOnly = locationState?.viewOnly === true;



  const [searchParams] = useSearchParams();

  const navigate = useNavigate();
  /** Yangi varaqda ochilgan bo'lsa orqada sahifa yo'q: navigate(-1) hech narsa qilmaydi */
  const goBack = useCallback(() => {
    if ((window.history.state as { idx?: number } | null)?.idx === 0) navigate('/invoices');
    else navigate(-1);
  }, [navigate]);

  // URL'dan contractId ni olish (query parameter sifatida)

  const contractIdFromQuery = searchParams.get('contractId') || contractId;

  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);

  const [saving, setSaving] = useState(false);
  const [markingReady, setMarkingReady] = useState(false);
  const [showTaskModal, setShowTaskModal] = useState(false);
  const [showErrorReport, setShowErrorReport] = useState(false);
  const [taskModalMounted, setTaskModalMounted] = useState(false);

  useEffect(() => {
    if (showTaskModal && !taskModalMounted) setTaskModalMounted(true);
  }, [showTaskModal]);

  const [task, setTask] = useState<Task | null>(null);

  const {
    stageSummary,
    invoysStageReady,
    setInvoysStageReady,
    sertifikatStageCompleted,
    taskHasErrors,
  } = useInvoiceStages(task);

  const canEditEffective = canEdit && !viewOnly && (!sertifikatStageCompleted || taskHasErrors);

  const [invoice, setInvoice] = useState<InvoiceType | null>(null);

  // Socket.io: invoice tahrirlash konflikti (invoice e'lon qilingandan keyin)
  const { editingConflictEditors } = useInvoiceSocket(invoice?.id);

  const [contracts, setContracts] = useState<Contract[]>([]);

  const [selectedContractId, setSelectedContractId] = useState<string>('');

  const [selectedContractCurrency, setSelectedContractCurrency] = useState<string>('USD');
  const [selectedContractSpec, setSelectedContractSpec] = useState<SpecRow[]>([]);
  const [selectedContractFrequentProducts, setSelectedContractFrequentProducts] = useState<Array<{name: string, tnvedCode?: string, count: number}>>([]);

  // Delivery terms va Column labels hook
  const {
    deliveryTermsOptions,
    setDeliveryTermsOptions,
    contractDeliveryTerms,
    setContractDeliveryTerms,
    columnLabels,
    setColumnLabels,
    addDeliveryTermOption,
    mergeDeliveryTerms,
    loadDeliveryTerms,
    loadColumnLabels,
    getContractKey: getDeliveryTermsContractKey,
  } = useDeliveryTerms({ selectedContractId, contractIdFromQuery });

  const invoiceRef = useRef<HTMLDivElement | null>(null);
  const formRef = useRef<HTMLFormElement | null>(null);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && (e.key === 's' || e.key === 'S')) {
        e.preventDefault();
        if (formRef.current && canEditEffective) {
          formRef.current.requestSubmit();
        }
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [canEditEffective]);
  const [isPdfMode, setIsPdfMode] = useState(false);
  const [viewTab, setViewTab] = useState<ViewTab>('invoice');
  const [pdfIncludeSeal, setPdfIncludeSeal] = useState(true);
  const [showPdfMenu, setShowPdfMenu] = useState(false);
  const pdfMenuRef = useRef<HTMLDivElement | null>(null);
  const defaultVisibleColumns = DEFAULT_VISIBLE_COLUMNS;

  const duplicateInvoiceIdFromState = (location.state as { duplicateInvoiceId?: number })?.duplicateInvoiceId ?? null;

  // Ustunlar boshqaruvi (extracted hook)
  const {
    visibleColumns,
    setVisibleColumns,
    setVisibleColumnsAndPersist,
    latestVisibleColumnsRef,
    columnOrder,
    setColumnOrder,
    customColumns,
    setCustomColumns,
    addCustomColumn,
    removeCustomColumn,
    restoreCustomColumn,
    moveColumn,
    columnsDropdownOpen,
    setColumnsDropdownOpen,
    columnsDropdownRef,
    getEffectiveColumns,
    getLeadingColumnsCount,
  } = useInvoiceColumns({
    invoiceId: invoice?.id,
    invoiceAdditionalInfo: invoice?.additionalInfo && typeof invoice.additionalInfo === 'object' ? invoice.additionalInfo as Record<string, unknown> : undefined,
    duplicateInvoiceIdFromState,
  });

  const [form, setForm] = useState<InvoiceFormData>({ ...DEFAULT_INVOICE_FORM_STATE });

  const {
    showAdditionalInfoModal, setShowAdditionalInfoModal,
    additionalInfoError, setAdditionalInfoError,
    customFields, setCustomFields,
    specCustomFields, setSpecCustomFields,
    packingCustomFields, setPackingCustomFields,
    toggleAdditionalInfoVisible, isAdditionalInfoVisible,
    showAddFieldModal, setShowAddFieldModal,
    newFieldLabel, setNewFieldLabel,
    regionCodes, setRegionCodes,
    regionCodesLoading, setRegionCodesLoading,
    regionSearch, setRegionSearch,
    showFssRegionModal, setShowFssRegionModal,
    fssFilePrefix, setFssFilePrefix,
    fssAutoDownload, setFssAutoDownload,
    addressCopySuccess, setAddressCopySuccess,
    fieldLayout, setFieldLayout,
    showPdfFontSizeModal, setShowPdfFontSizeModal,
    pdfFontSizes, setPdfFontSizes,
  } = useInvoiceModalsState();

  // Extracted hooks
  const { packagingTypes, invoiceProductOptions, tnvedProducts } = useProductOptions(selectedContractSpec, selectedContractFrequentProducts);
  const { invoiceNumberWarning, setInvoiceNumberWarning } = useInvoiceNumberCheck(form.invoiceNumber, selectedContractId, invoice?.id);
  const tareRules = Array.isArray(form.additionalInfo?.tareRules) ? form.additionalInfo.tareRules as Array<{packageType: string, tareWeight: number}> : [];
  const {
    items,
    setItems,
    editingGrossWeight,
    editingNetWeight,
    handleItemChange,
    handleCustomFieldChange,
    handleNameChange,
    handleNameEnChange,
    handleGrossWeightChange,
    applyGrossWeightFormula,
    getGrossWeightDisplayValue,
    handleNetWeightChange,
    applyNetWeightFormula,
    getNetWeightDisplayValue,
    handlePackagesCountChange,
    applyPackagesCountFormula,
    getPackagesCountDisplayValue,
    addItem,
    removeItem,
    applyMassNetWeightFormula,
  } = useInvoiceItems({ selectedContractSpec, invoiceProductOptions, globalTnvedProducts: tnvedProducts, tareRules });
  const serviceAgreements = useInvoiceServiceAgreement(task?.client?.id);
  useInvoiceExtension(form, items, contracts, selectedContractId, invoice?.id, task?.client?.inn, serviceAgreements);
  usePowerOfAttorneyBridge(invoice?.id);


  // task stages effect removed, handled by useInvoiceStages





  const {
    generateSmrExcel,
    generateCmrDoc,
    generateOriginInfoDoc,
    generatePowerOfAttorneyDoc,
    generateTirExcel,
    generateST1GoodsExcel,
    generateCommodityEkExcel,
    generateFssExcel,
    generateInvoiceExcel,
    openFssRegionPicker,
    openFssRegionSelector,
    loadRegionCodes,
    trackProcessDownload,
    buildFssQuery,
  } = useInvoiceDownloads({
    form,
    setForm,
    invoice,
    task,
    taskId,
    regionCodes,
    setRegionCodes,
    regionCodesLoading,
    setRegionCodesLoading,
    fssFilePrefix,
    setFssFilePrefix,
    fssAutoDownload,
    setFssAutoDownload,
    setShowFssRegionModal,
  });

  const { setMarkSnapshotAfterSave, isDirty, templatesDisabled } = useInvoiceSnapshot({
    form, items, selectedContractId, customFields, specCustomFields, packingCustomFields,
    layout: { visibleColumns, columnLabels, columnOrder, fieldLayout, pdfFontSizes },
    editable: canEditEffective,
    saving, loading: loading || loadFailed,
  });

  const [showCargoImportModal, setShowCargoImportModal] = useState(false);
  /**
   * Matndan import Квант/РЦ ustunlarini o'zi qo'shadi — kalitini darrov qaytarishi kerak.
   *
   * Mavjud ustunni qayta ishlatish faqat u SHU invoysda faol bo'lganda mumkin:
   * `columnLabels` localStorage'da shartnoma bo'yicha yashab, eski invoyslardan
   * qolgan `custom_*` yorliqlarni to'playdi. Faqat yorliqqa qarab kalit tanlansa,
   * qiymat `columnOrder` da yo'q kalitga yozilib, ustun ham, ma'lumot ham
   * ko'rinmay qoladi.
   */
  const handleEnsureCargoColumn = useCallback(
    (label: string, afterKey?: string) => {
      const existing = findActiveCustomColumnKey(columnOrder, columnLabels, label);
      if (!existing) return addCustomColumn(label, setColumnLabels, afterKey);
      // Ustun bor, lekin yashirilgan bo'lsa — qiymat ko'rinishi uchun ochamiz
      if (!visibleColumns[existing as keyof VisibleColumns]) {
        setVisibleColumnsAndPersist((prev) => ({ ...prev, [existing]: true }));
      }
      return existing;
    },
    [columnOrder, columnLabels, visibleColumns, setVisibleColumnsAndPersist, addCustomColumn, setColumnLabels]
  );
  const cargoImport = useCargoImport({
    form,
    setForm,
    items,
    setItems,
    customFields,
    setCustomFields,
    packingCustomFields,
    setPackingCustomFields,
    contractDeliveryTerms,
    packagingTypes,
    invoiceProductOptions,
    globalTnvedProducts: tnvedProducts,
    selectedContractSpec,
    ensureColumn: handleEnsureCargoColumn,
  });

  useClickOutside(pdfMenuRef, showPdfMenu, useCallback(() => setShowPdfMenu(false), []));

  const { handleContractSelect, handleMarkInvoysReady } = useInvoiceContract({
    setSelectedContractId,
    setSelectedContractSpec,
    setSelectedContractCurrency,
    setSelectedContractFrequentProducts,
    setItems,
    setContractDeliveryTerms,
    setForm,
    setDeliveryTermsOptions,
    deliveryTermsHook: {
      getDeliveryTermsContractKey: getDeliveryTermsContractKey,
      mergeDeliveryTerms,
      loadDeliveryTerms,
    },
    taskId,
    invoice,
    setInvoysStageReady,
    setMarkingReady,
    setContracts,
  });

  const loadData = createLoadData({
    clientId,
    contractIdFromQuery,
    taskId,
    duplicateInvoiceId,
    newInvoiceBranchRegionText: newInvoiceTaskForm?.branchRegionText,
    setLoading,
    setLoadFailed,
    setContracts,
    setSelectedContractId,
    setSelectedContractSpec,
    setSelectedContractCurrency,
    setSelectedContractFrequentProducts,
    setForm,
    setInvoice,
    setTask,
    setItems,
    setCustomFields,
    setSpecCustomFields,
    setPackingCustomFields,
    setVisibleColumns,
    setColumnLabels,
    setColumnOrder,
    setCustomColumns,
    setFieldLayout,
    setPdfFontSizes,
    setContractDeliveryTerms,
    setDeliveryTermsOptions,
    handleContractSelect,
    mergeDeliveryTerms,
    loadDeliveryTerms,
  });

  useEffect(() => {
    let cancelled = false;
    loadData(() => cancelled);
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [taskId, clientId, contractIdFromQuery, loadAttempt]);

  useContractFieldLayout({
    contractId: selectedContractId,
    enabled: !loading && !loadFailed && !invoice && canEditEffective,
    layout: fieldLayout,
    setLayout: setFieldLayout,
  });

  const showProblem = useFirstErrorFocus({ formRef, viewTab, setViewTab, columnLabels });

  // "Saqlash va chiqish": yangi invoys saqlangach o'z sahifasiga o'tmasin, tanlangan joyga chiqsin
  const leavingRef = useRef(false);
  const redirectAfterSave = useCallback((to: To, options?: NavigateOptions) => {
    if (!leavingRef.current) navigate(to, options);
  }, [navigate]);

  const { handleSubmit, showItemErrors, tareWarnings, answerTare } = useInvoiceSave({
    form,
    setForm,
    items,
    setItems,
    invoice,
    setInvoice,
    task,
    setTask,
    taskId,
    clientId,
    selectedContractId,
    setSelectedContractId,
    customFields,
    specCustomFields,
    packingCustomFields,
    visibleColumns,
    columnLabels,
    columnOrder,
    customColumns,
    fieldLayout,
    pdfFontSizes,
    packagingTypes,
    canEditEffective,
    invoiceNumberWarning,
    setInvoiceNumberWarning,
    additionalInfoError,
    setAdditionalInfoError,
    setShowAdditionalInfoModal,
    saving,
    setSaving,
    onInvalid: showProblem,
    setMarkSnapshotAfterSave,
    navigate: redirectAfterSave,
    newInvoiceTaskForm,
  });

  const saveBeforeLeaving = async () => {
    leavingRef.current = true;
    try {
      return await handleSubmit();
    } finally {
      leavingRef.current = false;
    }
  };

  // Bosqich faqat saqlangan invoys bilan yopiladi: hujjatlar va hamkasblar bazadagi nusxani ko'radi
  const saveAndMarkReady = async () => {
    if (canEditEffective && (isDirty || !invoice?.id) && !(await handleSubmit())) return;
    await handleMarkInvoysReady();
  };

  const handleAddCustomColumn = useCallback((label: string) => {
    addCustomColumn(label, setColumnLabels);
  }, [addCustomColumn, setColumnLabels]);

  const handleRemoveCustomColumn = useCallback((key: string) => {
    const label = columnLabels[key] ?? '';
    const removed = { key, label, index: columnOrder.indexOf(key), visible: Boolean(visibleColumns[key]) };
    removeCustomColumn(key, setColumnLabels);
    showColumnRemovedToast(label ? `«${label}» ustuni o'chirildi` : "Ustun o'chirildi", () => restoreCustomColumn(removed, setColumnLabels));
  }, [removeCustomColumn, restoreCustomColumn, setColumnLabels, columnLabels, columnOrder, visibleColumns]);

  const {
    selectedContract,
    isSellerShipper,
    isBuyerConsignee,
    leadingColumnsCount,
    effectiveColumns,
    invoiceCurrency,
    totalColumnLabel,
  } = useInvoiceCalculations({
    form,
    contracts,
    selectedContractId,
    selectedContractCurrency,
    columnLabels,
    viewTab,
    isPdfMode,
    viewOnly: !canEditEffective,
    getLeadingColumnsCount,
    getEffectiveColumns,
  });
  
  const handleSetNotes = useCallback((val: string) => {
    setForm(prev => ({ ...prev, notes: val }));
  }, []);

  const handleOpenTaskModal = useCallback(() => {
    setShowTaskModal(true);
  }, []);

  const handleOpenCargoImport = useCallback(() => {
    setShowCargoImportModal(true);
  }, []);


  const { top: infoRows, cells: goodsInfo } = useMemo(
    () => documentFields({ form, viewTab, customFields, packingCustomFields, isVisible: isAdditionalInfoVisible, layout: fieldLayout }),
    [form, viewTab, customFields, packingCustomFields, isAdditionalInfoVisible, fieldLayout]
  );

  const orderedVisibleColumns = useMemo(
    () => orderVisibleColumns(columnOrder, effectiveColumns, items),
    [columnOrder, effectiveColumns, items]
  );

  useEffect(() => dismissRemovedToasts, [invoice?.id, canEditEffective]);

  /**
   * Inglizcha PDF uchun matn tarjimalari. Hujjat RUSCHA PDF bilan aynan bir xil
   * komponentlardan chiziladi (qarang: `pdf/pdfI18n.ts`) — bu yerdan faqat
   * tarjima matni keladi. Tarjima serverda invoysga keshlanadi.
   * `untranslated` — AI tarjima qila olmagan, hujjatda ruscha qoladigan matnlar.
   */
  const loadPdfTranslations = useCallback(async (): Promise<{ translations: Record<string, string>; untranslated: string[] }> => {
    if (!invoice?.id) throw new Error('Invoys saqlanmagan — avval saqlang');

    const texts = buildPdfTranslatableTexts({
      viewTab,
      form,
      selectedContract,
      task,
      isSellerShipper,
      isBuyerConsignee,
      isAdditionalInfoVisible,
      customFields,
      packingCustomFields,
      items,
      orderedVisibleColumns,
      columnLabels,
      totalColumnLabel,
      invoiceCurrency,
    });
    if (Object.keys(texts).length === 0) return { translations: {}, untranslated: [] };

    const response = await apiClient.post<{ translations?: Record<string, string> }>(`/invoices/${invoice.id}/translations-en`, { texts });
    const translations = response.data?.translations ?? {};
    const untranslated = [...new Set(Object.keys(texts).filter((key) => !translations[key]).map((key) => texts[key]))];
    return { translations, untranslated };
  }, [
    invoice?.id, viewTab, form, selectedContract, task, isSellerShipper, isBuyerConsignee, isAdditionalInfoVisible,
    customFields, packingCustomFields, items,
    orderedVisibleColumns, columnLabels, totalColumnLabel, invoiceCurrency,
  ]);

  const generatePdf = useCallback(async (withSeal: boolean, lang: PdfLang = 'ru') => {
    // Inglizcha nusxa — tarjima varianti, unda pechat va imzo rasmi HECH QACHON
    // chiqmaydi (imzolangan original faqat ruscha hujjatda beriladi)
    const includeSeal = lang === 'en' ? false : withSeal;
    // `catch` blokida ham kerak — xato bo'lganda o'sha toast almashtiriladi
    const toastId = toast.loading(lang === 'en' ? "Tarjima qilinmoqda..." : "PDF tayyorlanmoqda...");
    try {
      // Rasmlar token bilan olinadi. Olib bo'lmasa PDF to'xtaydi — muhrsiz hujjat bilinmay chiqib ketmasin
      const images = selectedContract ? await inlineContractImages(selectedContract, includeSeal) : null;
      if (images?.missing) toast.error("Muhr, imzo yoki logotip rasmi serverda topilmadi — shartnomaga qayta yuklang", { duration: 10000 });

      if (viewTab === 'pricelist') {
        // Sahifadagi rasmlar ham tayyor bo'lsin: suratga aynan ular tushadi
        await preloadContractImages(selectedContract, includeSeal);
        setIsPdfMode(true);
        setPdfIncludeSeal(includeSeal);

        setTimeout(async () => {
          try {
            if (!invoiceRef.current) throw new Error("Invoice elementi topilmadi");
            const element = invoiceRef.current;
            const [{ default: html2canvas }, { default: jsPDF }] = await Promise.all([
              import('html2canvas-pro'),
              import('jspdf'),
            ]);

            const canvas = await html2canvas(element, {
              scale: 3,
              useCORS: true,
              logging: false,
              backgroundColor: '#ffffff',
              // Pechat va imzo qog'ozda invoysdagidek o'lchamda chiqsin
              onclone: (doc: Document, clone: HTMLElement) => {
                // 2K zoom suratga ta'sir qilmasin (invoice.css)
                doc.documentElement.classList.add('invoice-scale-off');
                sizePriceListPrintImages(clone);
              },
            });

            const imgData = canvas.toDataURL('image/jpeg', 1.0);
            const pdfDoc = new jsPDF({
              orientation: 'portrait',
              unit: 'mm',
              format: 'a4'
            });

            const pdfWidth = pdfDoc.internal.pageSize.getWidth();
            const pdfHeight = (canvas.height * pdfWidth) / canvas.width;
            
            pdfDoc.addImage(imgData, 'JPEG', 0, 0, pdfWidth, pdfHeight);

            const inv = invoice?.invoiceNumber || form.invoiceNumber || 'Invoice';
            const plateStr = getVehiclePlate(form.vehicleNumber);
            const plate = plateStr ? ` АВТО ${plateStr}` : '';
            pdfDoc.save(`${inv}${plate}.pdf`);

            setIsPdfMode(false);
            toast.success("PDF muvaffaqiyatli yuklab olindi", { id: toastId });
          } catch (err) {
            console.error(err);
            setIsPdfMode(false);
            toast.error("PDF yaratishda xatolik yuz berdi", { id: toastId });
          }
        }, 500);
        return;
      }

      const english = lang === 'en' ? await loadPdfTranslations() : undefined;

      // Shriftlar sahifadagi ma'lumot miqdoriga qarab tanlanadi: hujjat avval
      // o'lchanadi, so'ng eng katta sig'adigan masshtabda qayta render qilinadi
      // (qarang: pdf/pdfFit.tsx). @react-pdf (~2 MB) faqat PDF bosilganda yuklanadi.
      const { renderFittedInvoicePdf } = await import('../components/invoice/pdf/pdfFit');
      const blob = await renderFittedInvoicePdf({
        viewTab,
        form,
        invoice,
        selectedContract: images?.contract ?? selectedContract,
        contracts,
        task,
        isSellerShipper,
        isBuyerConsignee,
        isAdditionalInfoVisible,
        customFields,
        specCustomFields,
        packingCustomFields,
        fieldLayout,
        items,
        orderedVisibleColumns,
        columnLabels,
        totalColumnLabel,
        invoiceCurrency,
        pdfIncludeSeal: includeSeal,
        pdfFontSizes,
        lang,
        translations: english?.translations,
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      const inv = invoice?.invoiceNumber || form.invoiceNumber || 'Invoice';
      const plateStr = getVehiclePlate(form.vehicleNumber);
      const plate = plateStr ? ` АВТО ${plateStr}` : '';
      const langSuffix = lang === 'en' ? '_EN' : '';
      link.download = `${inv}${plate}${langSuffix}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      if (english?.untranslated.length) {
        const [names, rest] = [english.untranslated.slice(0, 3), english.untranslated.length - 3];
        const list = names.map((text) => `«${text.length > 60 ? `${text.slice(0, 60)}…` : text}»`).join(', ');
        toast.error(`Inglizcha PDF yuklab olindi, lekin tarjima qilinmagan matn ruscha qoldi: ${list}${rest > 0 ? ` va yana ${rest} ta` : ''}`, { id: toastId, duration: 20000 });
      } else if (lang === 'en') {
        toast.success("Inglizcha PDF yuklab olindi. Matnni sun'iy intellekt tarjima qilgan: yuborishdan oldin tekshiring.", { id: toastId, duration: 10000 });
      } else {
        toast.success("PDF muvaffaqiyatli yuklab olindi", { id: toastId });
      }
    } catch (err) {
      console.error(err);
      // Hujjatda shriftda chiqmaydigan belgi bor — bunday PDF'da harf JIMGINA
      // yo'qoladi ("Valley" -> "alley"), chet el bojxonasida esa bu hujjat
      // xatosi hisoblanadi. Shuning uchun yuklab olish to'xtatiladi.
      if (err instanceof PdfMissingGlyphError) {
        toast.error(describeMissingGlyphs(err.missing), { id: toastId, duration: 20000 });
        return;
      }
      // Chizishda matn manbaga mos kelmadi — hujjatdan harf yo'qolgan. Sabab
      // foydalanuvchi matnida emas, chizish quvurida (qarang: pdf/fontGlyphCache.ts).
      if (err instanceof PdfDroppedTextError) {
        toast.error(describeDroppedText(err.lines), { id: toastId, duration: 20000 });
        return;
      }
      // Tarjima bosqichi alohida ko'rsatiladi: sabab boshqa (server/AI), va
      // foydalanuvchi ruscha PDF ishlayotganini bilishi kerak
      if (lang === 'en') {
        const apiError = axios.isAxiosError(err) && typeof err.response?.data?.error === 'string'
          ? err.response.data.error
          : (err instanceof Error ? err.message : '');
        toast.error(apiError || "Tarjima qilishda xatolik yuz berdi", { id: toastId });
        return;
      }
      toast.error("PDF yaratishda xatolik yuz berdi", { id: toastId });
    }
  }, [
    viewTab, form, invoice, selectedContract, contracts, task, isSellerShipper, isBuyerConsignee,
    isAdditionalInfoVisible, customFields, specCustomFields, packingCustomFields, fieldLayout, items,
    orderedVisibleColumns, columnLabels, totalColumnLabel, invoiceCurrency, pdfFontSizes,
    loadPdfTranslations
  ]);

  // Tarjima bir necha soniya oladi: qayta bosilsa ikkinchi AI so'rovi ketmasin
  const englishPdfBusyRef = useRef(false);
  const generatePdfEn = useCallback(async () => {
    if (englishPdfBusyRef.current) return;
    englishPdfBusyRef.current = true;
    try {
      await generatePdf(false, 'en');
    } finally {
      englishPdfBusyRef.current = false;
    }
  }, [generatePdf]);

  const handleUpdateContractRequirements = async (newRequirements: string) => {
    if (!selectedContractId) return;
    try {
      await apiClient.patch(`/contracts/${selectedContractId}/requirements`, { requirements: newRequirements });
      setContracts(contracts.map(c => c.id.toString() === selectedContractId.toString() ? { ...c, requirements: newRequirements } : c));
      toast.success("Shartnoma eslatmasi saqlandi");
    } catch (error) {
      console.error(error);
      toast.error("Shartnoma eslatmasi saqlanmadi. Qayta urinib ko'ring.");
      throw error;
    }
  };

  /* ── Eslatma paneli ─────────────────────────────────────────────────────
     Eslatma shartnomada saqlanadi, ya'ni bir marta qo'shilsa o'sha
     shartnomadagi BARCHA invoyslarda chiqadi. Invoys ochilganda panel bir
     marta o'zi ko'rinadi va 15 soniyadan keyin yashirinadi; keyin uni faqat
     toolbar'dagi "Eslatma" tugmasi qaytaradi. Eslatmasi yo'q shartnomalarda
     panel umuman render qilinmaydi. */
  const clientRequirements = task?.client?.requirements;
  const hasReminder = Boolean(selectedContract?.requirements?.trim() || clientRequirements?.trim());
  const [reminderOpen, setReminderOpen] = useState(false);
  const [reminderAutoHide, setReminderAutoHide] = useState(false);
  const [reminderStartInEdit, setReminderStartInEdit] = useState(false);
  // Qaysi shartnoma uchun panel avtomatik ko'rsatilgani — qayta ko'rsatmaslik uchun
  const reminderAutoShownFor = useRef<string | null>(null);

  useEffect(() => {
    if (!hasReminder) return;
    const key = selectedContractId || 'client';
    if (reminderAutoShownFor.current === key) return;
    reminderAutoShownFor.current = key;
    setReminderStartInEdit(false);
    setReminderAutoHide(true);
    setReminderOpen(true);
  }, [hasReminder, selectedContractId]);

  const handleCloseReminder = useCallback(() => setReminderOpen(false), []);

  const handleToggleReminder = useCallback(() => {
    if (reminderOpen) {
      setReminderOpen(false);
      return;
    }
    // Foydalanuvchi o'zi ochdi — endi avtomatik yashirish yo'q
    setReminderAutoHide(false);
    setReminderStartInEdit(!hasReminder);
    setReminderOpen(true);
  }, [reminderOpen, hasReminder]);

  const canEditReminder = canEditEffective && Boolean(selectedContractId);

  if (loading) {
    return (

      <div className="flex items-center justify-center min-h-screen">

        <div className="text-gray-600">Yuklanmoqda...</div>

      </div>

    );
  }

  if (loadFailed) {
    return (
      <div role="alert" className="flex flex-col items-center gap-1.5 px-4 py-24 text-center">
        <Icon icon="solar:danger-circle-bold-duotone" className={`h-10 w-10 ${DANGER}`} aria-hidden="true" />
        <p className="m-0 text-[15px] font-semibold">Invoysni yuklab bo'lmadi</p>
        <p className={`m-0 text-sm ${MUTED}`}>Internet aloqasini tekshirib, qayta urinib ko'ring.</p>
        <button type="button" onClick={() => setLoadAttempt((n) => n + 1)} className={`${SECONDARY} mt-3`}>Qayta urinish</button>
      </div>
    );
  }

  if (!task && taskId) {
    return (

      <div className="p-6">

        <div className="text-red-600">Vazifa topilmadi</div>

        <button

          onClick={goBack}

          className="mt-4 px-4 py-2 bg-gray-500 text-white rounded hover:bg-gray-600"

        >

          Orqaga

        </button>

      </div>

    );
  }


  return (

    <div className="min-h-full bg-gray-50 py-2 sm:py-8">

      <div className="invoice-page-scale max-w-6xl mx-auto px-2 sm:px-4">
        {/* Invoice tahrirlash konflikti xabari */}
        <InvoiceConflictWarning editors={editingConflictEditors} />

        {/* Header */}
        <InvoiceToolbar
          stageSummary={stageSummary}
          invoysStageReady={invoysStageReady}
          markingReady={markingReady}
          taskId={taskId}
          onMarkReady={() => void saveAndMarkReady()}
          dirty={isDirty}
          saving={saving}
          viewTab={viewTab}
          setViewTab={setViewTab}
          templatesDisabled={templatesDisabled}
          task={task}
          form={form}
          onBack={goBack}
          generateSmrExcel={generateSmrExcel}
          generateCmrDoc={generateCmrDoc}
          generateOriginInfoDoc={generateOriginInfoDoc}
          generatePowerOfAttorneyDoc={generatePowerOfAttorneyDoc}
          generateTirExcel={generateTirExcel}
          generateST1GoodsExcel={generateST1GoodsExcel}
          generateCommodityEkExcel={generateCommodityEkExcel}
          generateInvoiceExcel={generateInvoiceExcel}
          generatePdf={generatePdf}
          generatePdfEn={generatePdfEn}
          openFssRegionSelector={openFssRegionSelector}
          openFssRegionPicker={openFssRegionPicker}
          onOpenTaskModal={handleOpenTaskModal}
          onOpenCargoImport={handleOpenCargoImport}
          onOpenPdfFontSizes={() => setShowPdfFontSizeModal(true)}
          canEditEffective={canEditEffective}
          hasReminder={hasReminder}
          reminderOpen={reminderOpen}
          onToggleReminder={handleToggleReminder}
          reminderAvailable={hasReminder || canEditReminder}
        />

        {!canEditEffective && (
          <InvoiceLockedNotice onReportError={canEdit && !viewOnly && task ? () => setShowErrorReport(true) : undefined} />
        )}

        {/* Invoice form + Requirements note side panel */}
        <div className="flex gap-6 items-start">
        <div className={`flex-1 min-w-0 ${isPdfMode ? 'overflow-x-auto overflow-y-hidden' : ''}`}>
        <form ref={formRef} noValidate onSubmit={handleSubmit} className={`invoice-form${!canEditEffective ? ' invoice-form-readonly' : ''}`}>

          <datalist id="invoice-tnved-products">
            {invoiceProductOptions.map((p) => (
              <option key={p.id} value={p.name} />
            ))}
          </datalist>
          <datalist id="invoice-packaging-types">
            {packagingTypes.map((p) => (
              <option key={p.id} value={p.name} />
            ))}
          </datalist>

          {user?.role === 'ADMIN' && (
            <InvoiceChangeLog
              changeLog={changesAfterError(
                (invoice?.additionalInfo as { changeLog?: unknown } | null | undefined)?.changeLog,
                (task as { errors?: { createdAt?: string }[] } | null)?.errors,
              )}
            />
          )}

          <div
            ref={invoiceRef}
            className={`flex flex-col bg-white ${isPdfMode ? 'px-10 pt-8 pb-6 pdf-mode' : 'rounded-lg shadow-lg px-3 sm:px-4 md:px-14 pt-4 md:pt-10 pb-6 md:pb-8'}`}
            style={{ 
              minWidth: isPdfMode ? '950px' : undefined,
            }}
          >

            {viewTab === 'pricelist' ? (
              <InvoicePriceList
                contract={selectedContract ?? null}
                form={form}
                items={items}
                isPdfMode={isPdfMode}
                pdfIncludeSeal={pdfIncludeSeal}
              />
            ) : (
              <>
                {/* Invoice Header */}
                <InvoiceHeader
                  viewTab={viewTab}
                  isPdfMode={isPdfMode}
                  form={form}
                  setForm={setForm}
                  invoice={invoice}
                  invoiceNumberWarning={invoiceNumberWarning}
                  selectedContractId={selectedContractId}
                  selectedContract={selectedContract}
                  contracts={contracts}
                  contractIdFromQuery={contractIdFromQuery}
                  handleContractSelect={handleContractSelect}
                  showItemErrors={showItemErrors}
                  canEditEffective={canEditEffective}
                />

                {/* Ajratuvchi chiziq */}
                <div className="border-t-[1.5px] border-gray-400 my-4 md:my-6"></div>

                {/* Sotuvchi va Sotib oluvchi Info */}
                <InvoiceParties
                  selectedContractId={selectedContractId}
                  contracts={contracts}
                  selectedContract={selectedContract}
                  task={task}
                  isSellerShipper={isSellerShipper}
                  isBuyerConsignee={isBuyerConsignee}
                />

                {/* Ajratuvchi chiziq */}
                <div className="border-t-[1.5px] border-gray-400 my-4"></div>

                <div id="invoice-screenshot-area" className="bg-white">
                  {/* Дополнительная информация */}
                  <InvoiceAdditionalInfoDisplay
                    rows={infoRows}
                    selectedContract={selectedContract}
                    isBuyerConsignee={isBuyerConsignee}
                    addressCopySuccess={addressCopySuccess}
                    setAddressCopySuccess={setAddressCopySuccess}
                    setShowAdditionalInfoModal={setShowAdditionalInfoModal}
                    canEditEffective={canEditEffective}
                  />

                  {/* Ajratuvchi chiziq */}
                  <div className="border-t-[1.5px] border-gray-400 my-4 no-screenshot"></div>

                  {/* Items Table */}
                  <InvoiceItemsTable
                    viewTab={viewTab}
                    isPdfMode={isPdfMode}
                    canEditEffective={canEditEffective}
                    items={items}
                    effectiveColumns={effectiveColumns}
                    visibleColumns={visibleColumns}
                    columnLabels={columnLabels}
                    columnOrder={columnOrder}
                    customColumns={customColumns}
                    moveColumn={moveColumn}
                    onAddCustomColumn={handleAddCustomColumn}
                    onRemoveCustomColumn={handleRemoveCustomColumn}
                    totalColumnLabel={totalColumnLabel}
                    leadingColumnsCount={leadingColumnsCount}
                    invoiceCurrency={invoiceCurrency}
                    columnsDropdownRef={columnsDropdownRef}
                    columnsDropdownOpen={columnsDropdownOpen}
                    setColumnsDropdownOpen={setColumnsDropdownOpen}
                    setVisibleColumnsAndPersist={setVisibleColumnsAndPersist}
                    setColumnLabels={setColumnLabels}
                    addItem={addItem}
                    removeItem={removeItem}
                    handleItemChange={handleItemChange}
                    handleCustomFieldChange={handleCustomFieldChange}
                    handleNameChange={handleNameChange}
                    handleNameEnChange={handleNameEnChange}
                    handleGrossWeightChange={handleGrossWeightChange}
                    handleNetWeightChange={handleNetWeightChange}
                    applyGrossWeightFormula={applyGrossWeightFormula}
                    applyNetWeightFormula={applyNetWeightFormula}
                    getGrossWeightDisplayValue={getGrossWeightDisplayValue}
                    getNetWeightDisplayValue={getNetWeightDisplayValue}
                    handlePackagesCountChange={handlePackagesCountChange}
                    applyPackagesCountFormula={applyPackagesCountFormula}
                    getPackagesCountDisplayValue={getPackagesCountDisplayValue}
                    packagingTypes={packagingTypes}
                    applyMassNetWeightFormula={applyMassNetWeightFormula}
                    form={form}
                    setForm={setForm}
                    showItemErrors={showItemErrors}
                    goodsInfo={goodsInfo}
                  />
                </div>

                {/* Notes */}
                <InvoiceNotes
                  viewTab={viewTab}
                  isPdfMode={isPdfMode}
                  notes={form.notes}
                  setNotes={handleSetNotes}
                  canEditEffective={canEditEffective}
                />

                {/* Руководитель Поставщика va Товар отпустил */}
                {viewTab !== 'spec' && selectedContractId && contracts.find(c => c.id.toString() === selectedContractId) && (
                  <div className="mb-8 space-y-3">
                    <InvoiceSignatures
                      contract={contracts.find(c => c.id.toString() === selectedContractId)!}
                      isPdfMode={isPdfMode}
                      pdfIncludeSeal={pdfIncludeSeal}
                    />
                  </div>
                )}

                {viewTab === 'spec' && selectedContractId && contracts.find(c => c.id.toString() === selectedContractId) && (
                  <div className="mb-8 w-full">
                    <SpecSignatures
                      contract={contracts.find(c => c.id.toString() === selectedContractId) as any}
                      isPdfMode={isPdfMode}
                      pdfIncludeSeal={pdfIncludeSeal}
                    />
                  </div>
                )}
              </>
            )}

            {/* Action Buttons */}
            {!isPdfMode && (
              <InvoiceBottomActions
                additionalInfoError={additionalInfoError}
                canEditEffective={canEditEffective}
                saving={saving}
                dirty={isDirty}
                onBack={goBack}
              />
            )}
          </div>
        </form>
        </div>
        </div>

      </div>

      {/* Eslatma — suzuvchi, tortib ko'chiriladigan panel */}
      {(hasReminder || reminderOpen) && (
        <ContractRequirementsNote
          requirements={selectedContract?.requirements}
          clientRequirements={clientRequirements}
          contractNumber={selectedContract?.contractNumber}
          clientName={task?.client?.name}
          onUpdateRequirements={canEditReminder ? handleUpdateContractRequirements : undefined}
          open={reminderOpen}
          onClose={handleCloseReminder}
          autoHide={reminderAutoHide}
          startInEdit={reminderStartInEdit}
        />
      )}

      {/* Qadoq turi tara og'irligiga mos kelmasa — saqlashdan oldin tasdiqlash */}
      <TareWarningModal
        warnings={tareWarnings}
        onCancel={() => answerTare(false)}
        onConfirm={() => answerTare(true)}
      />

      <InvoiceModals
        showAdditionalInfoModal={showAdditionalInfoModal}
        setShowAdditionalInfoModal={setShowAdditionalInfoModal}
        form={form}
        setForm={setForm}
        viewTab={viewTab}
        canEditEffective={canEditEffective}
        selectedContract={selectedContract ?? null}
        contractDeliveryTerms={contractDeliveryTerms}
        customFields={customFields}
        setCustomFields={setCustomFields}
        specCustomFields={specCustomFields}
        setSpecCustomFields={setSpecCustomFields}
        packingCustomFields={packingCustomFields}
        setPackingCustomFields={setPackingCustomFields}
        additionalInfoError={additionalInfoError}
        setAdditionalInfoError={setAdditionalInfoError}
        toggleAdditionalInfoVisible={toggleAdditionalInfoVisible}
        isAdditionalInfoVisible={isAdditionalInfoVisible}
        addDeliveryTermOption={addDeliveryTermOption}
        fieldLayout={fieldLayout}
        setFieldLayout={setFieldLayout}
        showPdfFontSizeModal={showPdfFontSizeModal}
        setShowPdfFontSizeModal={setShowPdfFontSizeModal}
        pdfFontSizes={pdfFontSizes}
        setPdfFontSizes={setPdfFontSizes}
        showFssRegionModal={showFssRegionModal}
        setShowFssRegionModal={setShowFssRegionModal}
        regionCodes={regionCodes}
        regionCodesLoading={regionCodesLoading}
        regionSearch={regionSearch}
        setRegionSearch={setRegionSearch}
        fssAutoDownload={fssAutoDownload}
        fssFilePrefix={fssFilePrefix}
        handleSubmit={handleSubmit}
        generateFssExcel={generateFssExcel}
        loadRegionCodes={loadRegionCodes}
        showAddFieldModal={showAddFieldModal}
        setShowAddFieldModal={setShowAddFieldModal}
        newFieldLabel={newFieldLabel}
        setNewFieldLabel={setNewFieldLabel}
        showCargoImportModal={showCargoImportModal}
        setShowCargoImportModal={setShowCargoImportModal}
        cargoImport={cargoImport}
      />
      <LeaveInvoiceGuard dirty={isDirty} onSave={saveBeforeLeaving} />

      {task && (
        <InvoiceErrorReport
          taskId={task.id}
          user={user}
          open={showErrorReport}
          onClose={() => setShowErrorReport(false)}
          onTaskChange={({ stages, errors }) => {
            // Faqat bosqich va xatolar: to'liq javobda filialning standart tumani yo'q
            const patch = { stages, errors };
            setTask((prev) => (prev ? { ...prev, ...patch } : prev));
          }}
        />
      )}
      {taskModalMounted && taskId && (
        <div style={{ display: showTaskModal ? undefined : 'none' }}>
          <TaskProcessModal taskId={Number(taskId)} onClose={() => setShowTaskModal(false)} />
        </div>
      )}
    </div>

  );
};

export default Invoice;