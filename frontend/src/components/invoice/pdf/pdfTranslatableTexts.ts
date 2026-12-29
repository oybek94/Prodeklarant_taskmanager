/**
 * Inglizcha PDF uchun AI tarjima qiladigan matnlar ro'yxati.
 *
 * PDF'ni chizadigan komponentlar matnni `i18n.t(key, source)` orqali oladi —
 * shu yerdagi kalitlar aynan o'sha `key` lar. Ro'yxat FORMA holatidan quriladi
 * (bazadagi saqlangan invoysdan emas), shuning uchun saqlanmagan o'zgarish ham
 * tarjima qilinadi va ruscha PDF bilan bir xil matn chiqadi.
 *
 * Ro'yxatga FAQAT shu hujjatda chiziladigan matn kiradi: shartlar `PdfParties`,
 * `PdfAdditionalInfo`, `PdfItemsTable`, `PdfSignatures` dagi bilan bir xil bo'lishi
 * kerak (`invoicePdfLang.test.ts` ikkala tomonni ham tekshiradi). Kalit faqat bitta
 * so'rov ichida yashaydi — server keshi matnning o'zi bo'yicha qidiradi.
 */

import type { ViewTab } from '../types';
import { buildEffectiveColumnLabels } from './pdfColumnLabels';
import { DEFAULT_ORIGIN_RU, fixedTranslation } from './pdfFixedTranslations';

export const itemNameKey = (index: number): string => `item_name_${index}`;
export const itemUnitKey = (index: number): string => `item_unit_${index}`;
export const itemPackageKey = (index: number): string => `item_pkg_${index}`;
/** Foydalanuvchi qo'shgan ustun (`custom_*`) katagi */
export const itemCustomKey = (index: number, columnKey: string): string => `item_${index}_${columnKey}`;

export const columnLabelKey = (columnKey: string): string => `col_${columnKey}`;

interface CustomField {
  id: string;
  label: string;
  value: string;
}

export interface PdfTranslatableTextsInput {
  viewTab: ViewTab;
  form: any;
  selectedContract: any;
  task: any;
  isSellerShipper: boolean;
  isBuyerConsignee: boolean;
  isAdditionalInfoVisible: (key: string) => boolean;
  customFields: CustomField[];
  packingCustomFields: CustomField[];
  items: any[];
  orderedVisibleColumns: string[];
  columnLabels: Record<string, string>;
  totalColumnLabel: string;
  invoiceCurrency?: string;
}

/**
 * Matnni ro'yxatga qo'shadi. Harfi yo'q ("12/5", "+2...+6") va tayyor inglizchasi bor
 * matn AI'ga yuborilmaydi.
 */
const put = (texts: Record<string, string>, key: string, value?: unknown): void => {
  const trimmed = typeof value === 'string' ? value.trim() : '';
  if (/\p{L}/u.test(trimmed) && fixedTranslation(trimmed) === undefined) texts[key] = trimmed;
};

export const buildPdfTranslatableTexts = ({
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
}: PdfTranslatableTextsInput): Record<string, string> => {
  const texts: Record<string, string> = {};
  const c = selectedContract;

  // --- Tomonlar ---
  /** "Реквизиты" matni bo'lsa bank ma'lumotlari alohida chizilmaydi */
  const putParty = (party: 'seller' | 'buyer' | 'shipper' | 'consignee', address: string, hasCorrespondent: boolean): void => {
    put(texts, `${party}Name`, c[`${party}Name`]);
    put(texts, `${party}Address`, address);
    if (c[`${party}Details`]) {
      put(texts, `${party}Details`, c[`${party}Details`]);
    } else if (c[`${party}BankName`]) {
      put(texts, `${party}BankName`, c[`${party}BankName`]);
      put(texts, `${party}BankAddress`, c[`${party}BankAddress`]);
      if (hasCorrespondent) put(texts, `${party}CorrespondentBank`, c[`${party}CorrespondentBank`]);
    }
  };

  if (c) {
    putParty('seller', c.sellerLegalAddress, true);
    putParty('buyer', c.buyerAddress, true);
    if (!isSellerShipper && c.shipperName) putParty('shipper', c.shipperAddress, false);
    if (!isBuyerConsignee && c.consigneeName) putParty('consignee', c.consigneeAddress, false);

    // Imzolar: spetsifikatsiyada hamma tomon, boshqalarida faqat sotuvchi
    put(texts, 'supplierDirector', c.supplierDirector);
    if (viewTab === 'spec') {
      put(texts, 'buyerDirector', c.buyerDirector);
      if (!isBuyerConsignee && c.consigneeName) put(texts, 'consigneeDirector', c.consigneeDirector);
    } else if (c.supplierDirector) {
      put(texts, 'goodsReleasedBy', c.goodsReleasedBy);
    }
  } else {
    // Shartnoma tanlanmagan — rekvizitlar mijoz kartochkasidan chiziladi
    put(texts, 'clientName', task?.client?.name);
    put(texts, 'clientAddress', task?.client?.address);
    if (task?.client?.bankName) {
      put(texts, 'clientBankName', task.client.bankName);
      put(texts, 'clientBankAddress', task.client.bankAddress);
    }
  }

  // --- Qo'shimcha ma'lumot ---
  for (const key of ['deliveryTerms', 'customsAddress', 'shipmentPlace', 'destination', 'manufacturer', 'temperature', 'harvestYear']) {
    if (isAdditionalInfoVisible(key)) put(texts, key, form[key]);
  }
  // Kelib chiqish maydoni bo'sh bo'lsa ham hujjatda standart qiymat chiqadi
  if (isAdditionalInfoVisible('origin')) put(texts, 'origin', form.origin || DEFAULT_ORIGIN_RU);

  const putFields = (fields: CustomField[], prefix: 'custom' | 'packing'): void => {
    fields.forEach((field) => {
      if (!field?.id || !field.value || !isAdditionalInfoVisible(`${prefix}_${field.id}`)) return;
      put(texts, `${prefix}_label_${field.id}`, field.label);
      put(texts, `${prefix}_value_${field.id}`, field.value);
    });
  };
  putFields(customFields, 'custom');
  if (viewTab === 'packing') putFields(packingCustomFields, 'packing');

  // --- Jadval ---
  const effectiveColumnLabels = buildEffectiveColumnLabels(items, columnLabels, totalColumnLabel, invoiceCurrency);
  orderedVisibleColumns.forEach((key) => {
    put(texts, columnLabelKey(key), effectiveColumnLabels[key]);
  });

  items.forEach((item, index) => {
    orderedVisibleColumns.forEach((key) => {
      if (key === 'name') put(texts, itemNameKey(index), item.name);
      else if (key === 'unit') put(texts, itemUnitKey(index), item.unit);
      else if (key === 'package') put(texts, itemPackageKey(index), item.packageType);
      else if (key.startsWith('custom_')) put(texts, itemCustomKey(index, key), item.customFields?.[key]);
    });
  });

  // --- Izohlar ---
  if (viewTab !== 'spec') put(texts, 'notes', form.notes);

  return texts;
};
