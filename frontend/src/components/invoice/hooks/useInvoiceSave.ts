import { useCallback, useState } from 'react';
import axios from 'axios';
import apiClient from '../../../lib/api';
import toast from 'react-hot-toast';
import type { InvoiceItem, Task } from '../types';
import { normalizeItem, toSaveItem, buildTaskTitle, sumItemTotals, checkItemsTare, getInvoiceDateError } from '../invoiceUtils';
import type { TareWarning } from '../invoiceUtils';
import { normalizeText, deepNormalizeStrings } from '../../../utils/textNormalize';
import type { PdfFontSizes } from '../pdf/pdfFontSizes';
import type { PackagingTypeItem } from '../../../types/settings';

/* ─── hook ───────────────────────────────────────────────────────── */

interface UseInvoiceSaveParams {
  form: any;
  setForm: (updater: (prev: any) => any) => void;
  items: InvoiceItem[];
  setItems: (updater: InvoiceItem[] | ((prev: InvoiceItem[]) => InvoiceItem[])) => void;
  invoice: any;
  setInvoice: (inv: any) => void;
  task: Task | null;
  setTask: (t: Task | null) => void;
  taskId: string | undefined;
  clientId: string | undefined;
  selectedContractId: string;
  setSelectedContractId: (id: string) => void;
  customFields: { id: string; label: string; value: string }[];
  specCustomFields: { id: string; label: string; value: string }[];
  packingCustomFields: { id: string; label: string; value: string }[];
  additionalInfoVisible: Record<string, boolean>;
  visibleColumns: Record<string, boolean>;
  columnLabels: Record<string, string>;
  columnOrder: string[];
  customColumns: string[];
  additionalFieldsOrder: string[];
  pdfFontSizes: PdfFontSizes;
  // checkItemsTare tara oralig'ini (tareMin/tareMax) talab qiladi — to'liq tur
  packagingTypes: PackagingTypeItem[];
  canEditEffective: boolean;
  invoiceNumberWarning: string | null;
  setInvoiceNumberWarning: (w: string) => void;
  additionalInfoError: string | null;
  setAdditionalInfoError: (e: string | null) => void;
  setShowAdditionalInfoModal: (show: boolean) => void;
  saving: boolean;
  setSaving: (s: boolean) => void;
  setMarkSnapshotAfterSave: (m: boolean) => void;
  navigate: (to: any, options?: any) => void;
  newInvoiceTaskForm?: { branchId: string; hasPsr: boolean; driverPhone?: string; comments?: string; contractNumber?: string } | null;
}

export function useInvoiceSave({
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
  additionalInfoVisible,
  visibleColumns,
  columnLabels,
  columnOrder,
  customColumns,
  additionalFieldsOrder,
  pdfFontSizes,
  packagingTypes,
  canEditEffective,
  invoiceNumberWarning,
  setInvoiceNumberWarning,
  additionalInfoError,
  setAdditionalInfoError,
  setShowAdditionalInfoModal,
  saving: _saving,
  setSaving,
  setMarkSnapshotAfterSave,
  navigate,
  newInvoiceTaskForm,
}: UseInvoiceSaveParams) {

  const [showItemErrors, setShowItemErrors] = useState(false);
  /** Qadoq turi shubhali qatorlar — bo'sh bo'lmasa tasdiqlash modali ochiladi */
  const [tareWarnings, setTareWarnings] = useState<TareWarning[]>([]);

  /** Saqlansa true. Maydon to'ldirilmagan, tara tasdiqlanmagan yoki server rad etgan bo'lsa false. */
  const handleSubmit = useCallback(async (e?: React.FormEvent, overrideForm?: typeof form, silent: boolean = false, skipTareConfirm: boolean = false): Promise<boolean> => {
    if (e) e.preventDefault();
    if (!canEditEffective) return false;

    const currentForm = overrideForm || form;
    if (!currentForm.deliveryTerms.trim() || !currentForm.vehicleNumber.trim()) {
      setAdditionalInfoError('Iltimos, "Условия поставки" va "Номер avtotransport" maydonlarini to\'ldiring');
      setShowAdditionalInfoModal(true);
      return false;
    }

    if (additionalInfoError) {
      setAdditionalInfoError(null);
    }

    if (invoiceNumberWarning) {
      toast.error('Invoys raqamini o\'zgartiring. ' + invoiceNumberWarning);
      return false;
    }

    const currentInvoiceNumber = currentForm.invoiceNumber !== undefined ? currentForm.invoiceNumber : invoice?.invoiceNumber;
    if (!currentInvoiceNumber || !currentInvoiceNumber.trim()) {
      setShowItemErrors(true);
      toast.error('Iltimos, Инвойс № (invoys raqami) ni kiriting!');
      return false;
    }

    const dateError = getInvoiceDateError(currentForm.date, invoice?.date);
    if (dateError) {
      toast.error(dateError);
      return false;
    }

    const missingPackageType = items.some(item => !item.packageType?.trim());
    if (missingPackageType) {
      setShowItemErrors(true);
      toast.error('Iltimos, barcha tovarlar uchun "Вид упаковки" ni tanlang.');
      return false;
    }

    // Fizik imkonsiz holatlar — bloklanadi (backendda ham xuddi shu tekshiruv bor)
    const eps = 1e-6;
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      const ptLower = (item.packageType || '').trim().toLowerCase();
      const gross = Number(item.grossWeight) || 0;
      const net = Number(item.netWeight) || 0;

      const prefix = `${i + 1}-qatordagi tovar (${item.name || 'Nomsiz'}): `;

      if (ptLower === 'навалом') {
        if (net > gross + eps) {
          setShowItemErrors(true);
          toast.error(`${prefix}Навалом qadoq turida netto og‘irligi brutto og‘irligidan katta bo‘lishi mumkin emas.`);
          return false;
        }
      } else {
        if (Math.abs(net - gross) < eps) {
          setShowItemErrors(true);
          toast.error(`${prefix}Навалом bo‘lmagan qadoq turida netto va brutto og‘irligi teng bo‘lishi mumkin emas.`);
          return false;
        }
        if (net > gross + eps) {
          setShowItemErrors(true);
          toast.error(`${prefix}Netto og‘irligi brutto og‘irligidan kichik bo‘lishi kerak.`);
          return false;
        }
      }
    }

    const hasValidItems =
      items.length > 0 &&
      items.every((item) => {
        const hasTnved = !!item.tnvedCode?.trim();
        const hasName = !!item.name?.trim();
        const hasPackageType = !!item.packageType?.trim();
        const hasNetWeight = Number(item.netWeight) > 0;
        const hasUnitPrice = Number(item.unitPrice) > 0;
        const hasTotalPrice = Number(item.totalPrice) > 0;
        return hasTnved && hasName && hasPackageType && hasNetWeight && hasUnitPrice && hasTotalPrice;
      });

    if (!hasValidItems) {
      setShowItemErrors(true);
      toast.error('Iltimos, barcha tovarlarni to\'liq to\'ldiring (Код ТН ВЭД, Наименование товара, Вид упаковки, Нетто (кг), Цена за ед.изм., Общая сумма)');
      return false;
    }

    // Reset item errors if valid
    setShowItemErrors(false);

    // Qadoq turi tekshiruvi — bloklamaydi, tasdiqlash so'raydi.
    // Tara oralig'i bazadagi PackagingType.tareMin/tareMax dan olinadi.
    // silent (avto-saqlash) rejimida modal ko'rsatib bo'lmaydi — o'tkazib yuboramiz.
    if (!skipTareConfirm && !silent) {
      const warnings = checkItemsTare(items, packagingTypes);
      if (warnings.length > 0) {
        setTareWarnings(warnings);
        return false;
      }
    }
    setTareWarnings([]);

    try {
      setSaving(true);

      let currentTaskId = taskId ? Number(taskId) : undefined;
      let currentTask = task;

      // Yangi invoys (taskId yo'q): avval task yaratamiz, keyin invoys saqlanadi
      if (!currentTaskId && clientId && newInvoiceTaskForm?.branchId) {
        const taskTitle = `Invoice - ${newInvoiceTaskForm.contractNumber || currentForm.contractNumber || 'yangi'}`;
        const taskResponse = await apiClient.post('/tasks', {
          clientId: Number(clientId),
          branchId: Number(newInvoiceTaskForm.branchId),
          title: taskTitle,
          comments: newInvoiceTaskForm.comments || undefined,
          hasPsr: newInvoiceTaskForm.hasPsr ?? false,
          driverPhone: newInvoiceTaskForm.driverPhone || undefined,
        });
        const createdTask = taskResponse.data as { id: number; clientId?: number; branchId?: number; title?: string; client?: unknown };
        currentTaskId = createdTask.id;
        currentTask = createdTask as Task | null;
        setTask(currentTask);
      }

      if (!currentTaskId) {
        toast.error('Yangi invoys uchun filial tanlangan bo\'lishi kerak. Iltimos, Invoyslar sahifasidan "Yangi invoys" orqali kirishni urinib ko\'ring.');
        setSaving(false);
        return false;
      }

      const normalizedItems = items.map(toSaveItem);

      const invoiceData = {
        taskId: currentTaskId,
        clientId: clientId ? Number(clientId) : (currentTask?.client?.id ?? (currentTask as { clientId?: number })?.clientId) || undefined,
        invoiceNumber: currentForm.invoiceNumber && currentForm.invoiceNumber.trim() !== '' ? currentForm.invoiceNumber.trim() : undefined,
        date: currentForm.date,
        currency: currentForm.currency,
        contractNumber: currentForm.contractNumber,
        contractId: selectedContractId ? Number(selectedContractId) : undefined,
        items: normalizedItems,
        totalAmount: sumItemTotals(normalizedItems),
        notes: currentForm.notes,
        additionalInfo: (() => {
          const base: Record<string, unknown> = {
            paymentTerms: currentForm.paymentTerms,
            dueDate: currentForm.dueDate,
            poNumber: currentForm.poNumber,
            terms: currentForm.terms,
            tax: currentForm.tax,
            discount: currentForm.discount,
            shipping: currentForm.shipping,
            amountPaid: currentForm.amountPaid,
            paymentMethod: currentForm.additionalInfo?.paymentMethod,
            deliveryTerms: currentForm.deliveryTerms,
            vehicleNumber: currentForm.vehicleNumber,
            fssRegionInternalCode: currentForm.fssRegionInternalCode,
            fssRegionName: currentForm.fssRegionName,
            fssRegionExternalCode: currentForm.fssRegionExternalCode,
            packagingTypeCodes: packagingTypes.map((entry) => ({
              name: entry.name,
              code: entry.code || '',
            })),
            vehicleWeight: currentForm.vehicleWeight,
            loaderWeight: currentForm.loaderWeight,
            trailerWeight: currentForm.trailerWeight,
            palletWeight: currentForm.palletWeight,
            trailerNumber: currentForm.trailerNumber,
            smrNumber: currentForm.smrNumber,
            shipmentPlace: currentForm.shipmentPlace,
            customsAddress: currentForm.customsAddress ?? undefined,
            destination: currentForm.destination,
            origin: currentForm.origin || 'Республика Узбекистан',
            manufacturer: currentForm.manufacturer,
            orderNumber: currentForm.orderNumber,
            gln: currentForm.gln,
            harvestYear: currentForm.harvestYear,
            documents: currentForm.documents,
            carrier: currentForm.carrier,
            tirNumber: currentForm.tirNumber,
            temperature: currentForm.temperature,
            customFields: customFields,
            specCustomFields: specCustomFields,
            packingCustomFields: packingCustomFields,
            visibleColumns,
            columnLabels,
            columnOrder,
            customColumns,
            visibleAdditionalInfoFields: additionalInfoVisible,
            additionalFieldsOrder: additionalFieldsOrder,
            pdfFontSizes,
            tareRules: currentForm.additionalInfo?.tareRules,
          };
          return base;
        })(),
      };

      // Bazaga faqat normallashtirilgan matn yoziladi. Nusxa ko'chirilgan
      // matnda ko'rinish-egizak Unicode belgilar (fullwidth Ｖ, rim Ⅴ, ...)
      // uchraydi — ular PDF shriftida glifi yo'qligi sababli hujjatdan
      // JIMGINA tushib qoladi ("Valley" -> "alley").
      const payload = deepNormalizeStrings(invoiceData);

      const response = invoice
        ? await apiClient.post(`/invoices`, { ...payload, id: invoice.id })
        : await apiClient.post('/invoices', payload);

      const savedInvoice = response.data;
      setInvoice(savedInvoice);
      if (savedInvoice?.items) {
        setItems(savedInvoice.items.map(normalizeItem));
      }
      if (savedInvoice?.invoiceNumber) {
        setForm(prev => ({
          ...prev,
          invoiceNumber: savedInvoice.invoiceNumber,
        }));
      }
      // Saqlangan (tozalangan) avtomobil raqamini ekranda ham aks ettiramiz.
      setForm(prev => ({ ...prev, vehicleNumber: normalizeText(prev.vehicleNumber) }));
      if (savedInvoice?.contractId) {
        setSelectedContractId(savedInvoice.contractId.toString());
      }
      const nextTaskTitle = buildTaskTitle(
        savedInvoice?.invoiceNumber || currentForm.invoiceNumber,
        normalizeText(currentForm.vehicleNumber)
      );
      if (currentTaskId && nextTaskTitle && currentTask?.title !== nextTaskTitle) {
        try {
          await apiClient.patch(`/tasks/${currentTaskId}`, { title: nextTaskTitle });
        } catch (error) {
          console.error('Error updating task title:', error);
          toast.error(axios.isAxiosError(error) && typeof error.response?.data?.error === 'string' ? error.response.data.error : 'Task nomini yangilashda xatolik yuz berdi');
        }
      }

      setMarkSnapshotAfterSave(true);
      if (!silent) {
        toast.success(invoice ? 'Invoys yangilandi' : 'Invoys yaratildi');
      }

      // Yangi task yaratilgan bo'lsa, URL ni /invoices/task/:taskId ga o'zgartirish
      if (!taskId && currentTaskId) {
        navigate(`/invoices/task/${currentTaskId}${selectedContractId ? `?contractId=${selectedContractId}` : ''}`, { replace: true });
      }
      return true;
    } catch (error) {
      console.error('Error saving invoice:', error);
      const errMsg = (axios.isAxiosError(error) && error.response?.data?.error) ? error.response.data.error : "Invoys saqlanmadi. Qayta urinib ko'ring.";
      if (typeof errMsg === 'string' && errMsg.includes('invoice raqami allaqachon mavjud')) {
        setInvoiceNumberWarning('Bu raqam allaqachon mavjud. Ozgartirish kerak');
      }
      toast.error(String(errMsg));
      return false;
    } finally {
      setSaving(false);
    }
  }, [form, items, invoice, task, taskId, clientId, selectedContractId, canEditEffective, invoiceNumberWarning, additionalInfoError, customFields, specCustomFields, packingCustomFields, additionalInfoVisible, visibleColumns, columnLabels, columnOrder, customColumns, additionalFieldsOrder, pdfFontSizes, packagingTypes, newInvoiceTaskForm, setForm, setItems, setInvoice, setTask, setSelectedContractId, setAdditionalInfoError, setShowAdditionalInfoModal, setSaving, setMarkSnapshotAfterSave, setInvoiceNumberWarning, navigate]);

  /** "Tuzatish" — modalni yopadi va xato qatorlarni ajratib ko'rsatadi */
  const dismissTareWarnings = useCallback(() => {
    setTareWarnings([]);
    setShowItemErrors(true);
  }, []);

  /** "Baribir saqlash" — tara tekshiruvini chetlab o'tib saqlaydi */
  const confirmTareAndSave = useCallback(() => {
    setTareWarnings([]);
    void handleSubmit(undefined, undefined, false, true);
  }, [handleSubmit]);

  return { handleSubmit, showItemErrors, tareWarnings, dismissTareWarnings, confirmTareAndSave };
}
