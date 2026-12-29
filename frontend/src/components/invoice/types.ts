// Invoice moduli uchun barcha tiplar va konstantalar

import apiClient from '../../lib/api';

// --- Interfaces ---

export interface InvoiceItem {
  id?: number;
  tnvedCode?: string;
  pluCode?: string;
  name: string;
  nameEn?: string | null;
  packageType?: string;
  unit: string;
  quantity: number | string;
  packagesCount?: number;
  grossWeight?: number;
  netWeight?: number;
  /** Netto formulasi, masalan "*1.2" — Brutto/Кол-во упаковки o'zgarganda shu bo'yicha qayta hisoblanadi */
  netWeightFormula?: string;
  /** Кол-во упаковки formulasi, masalan "/10" — Brutto o'zgarganda shu bo'yicha qayta hisoblanadi */
  packagesCountFormula?: string;
  /** Brutto formulasi, masalan "=22500" — boshqa qatorlar bruttosi o'zgarganda 22500 - boshqa_brutolar hisoblanadi */
  grossWeightFormula?: string;
  unitPrice: number;
  totalPrice: number;
  orderIndex?: number;
  customFields?: Record<string, any>;
}

export interface Invoice {
  id: number;
  invoiceNumber: string;
  contractNumber?: string;
  taskId: number;
  clientId: number;
  branchId: number;
  date: string;
  currency: 'USD' | 'UZS';
  totalAmount: number;
  notes?: string;
  additionalInfo?: any;
}

export interface RegionCode {
  id: number;
  name: string;
  internalCode: string;
  externalCode: string;
}

export interface Contract {
  id: number;
  contractNumber: string;
  contractDate: string;
  sellerName: string;
  sellerLegalAddress: string;
  sellerDetails?: string;
  sellerInn?: string;
  sellerOgrn?: string;
  sellerBankName?: string;
  sellerBankAddress?: string;
  sellerBankAccount?: string;
  sellerBankSwift?: string;
  sellerCorrespondentBank?: string;
  sellerCorrespondentBankAccount?: string;
  sellerCorrespondentBankSwift?: string;
  buyerName: string;
  buyerAddress: string;
  destinationCountry?: string;
  buyerDetails?: string;
  buyerInn?: string;
  buyerOgrn?: string;
  buyerBankName?: string;
  buyerBankAddress?: string;
  buyerBankAccount?: string;
  buyerBankSwift?: string;
  buyerCorrespondentBank?: string;
  buyerCorrespondentBankAccount?: string;
  buyerCorrespondentBankSwift?: string;
  shipperName?: string;
  shipperAddress?: string;
  shipperDetails?: string;
  shipperInn?: string;
  shipperOgrn?: string;
  shipperBankName?: string;
  shipperBankAddress?: string;
  shipperBankAccount?: string;
  shipperBankSwift?: string;
  consigneeName?: string;
  consigneeAddress?: string;
  consigneeDetails?: string;
  consigneeInn?: string;
  consigneeOgrn?: string;
  consigneeBankName?: string;
  consigneeBankAddress?: string;
  consigneeBankAccount?: string;
  consigneeBankSwift?: string;
  deliveryTerms?: string;
  customsAddress?: string;
  paymentMethod?: string;
  contractCurrency?: string;
  supplierDirector?: string;
  goodsReleasedBy?: string;
  signatureUrl?: string;
  sealUrl?: string;
  sellerSignatureUrl?: string;
  sellerSealUrl?: string;
  buyerSignatureUrl?: string;
  buyerSealUrl?: string;
  consigneeSignatureUrl?: string;
  consigneeSealUrl?: string;
  companyLogoUrl?: string;
  gln?: string;
  requirements?: string;
  specification?: Array<{ productName?: string; quantity?: number; unit?: string; unitPrice?: number; totalPrice?: number }>;
}

export interface Task {
  id: number;
  title: string;
  client: {
    id: number;
    name: string;
    address?: string;
    inn?: string;
    phone?: string;
    email?: string;
    bankName?: string;
    bankAddress?: string;
    bankAccount?: string;
    transitAccount?: string;
    bankSwift?: string;
    correspondentBank?: string;
    correspondentBankAccount?: string;
    correspondentBankSwift?: string;
    contractNumber?: string;
    requirements?: string;
  };
  branch?: {
    id: number;
    name: string;
    /** Filial bitta tumanga bog'liq bo'lsa — tuman qo'lda tanlanmasdan Sertifikatlar/Deklaratsiya darhol chiqadi */
    defaultRegionCode?: RegionCode | null;
  };
}

// --- Type Aliases ---

export type SpecRow = {
  productName?: string;
  tnvedCode?: string;
  quantity?: number | string;
  unit?: string;
  unitPrice?: number;
  totalPrice?: number;
};

export interface CustomField {
  id: string;
  label: string;
  value: string;
}

export type ChangeLogEntry = {
  fieldLabel: string;
  oldValue: string;
  newValue: string;
  changedAt?: string;
  /** Tahrir boshlangan vaqt, ISO (2026-12-26 dan) */
  at?: string;
  /** Kim o'zgartirgan (2026-12-26 dan; server yozadi) */
  by?: string;
};

export type ViewTab = 'invoice' | 'spec' | 'packing' | 'pricelist';

export type FssFilePrefix = 'Ichki' | 'Tashqi';

/** Invoice form state uchun tip */
export interface InvoiceFormData {
  invoiceNumber: string | undefined;
  date: string;
  currency: 'USD' | 'UZS';
  contractNumber: string;
  paymentTerms: string;
  dueDate: string;
  poNumber: string;
  notes: string;
  terms: string;
  tax: number;
  discount: number;
  shipping: number;
  amountPaid: number;
  additionalInfo: {
    freightCost?: number;
    usdToRubRate?: number;
    [key: string]: any;
  };
  deliveryTerms: string;
  vehicleNumber: string;
  fssRegionInternalCode: string;
  fssRegionName: string;
  fssRegionExternalCode: string;
  loaderWeight: string;
  trailerWeight: string;
  palletWeight: string;
  trailerNumber: string;
  smrNumber: string;
  shipmentPlace: string;
  destination: string;
  origin: string;
  manufacturer: string;
  orderNumber: string;
  gln: string;
  harvestYear: string;
  customsAddress: string;
  documents: string;
  carrier: string;
  tirNumber: string;
  vehicleWeight: string;
  temperature?: string;
  [key: string]: unknown;
}

export const getLocalDateString = (): string => {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export const DEFAULT_INVOICE_FORM_STATE: InvoiceFormData = {
  invoiceNumber: undefined,
  date: getLocalDateString(),
  currency: 'USD',
  contractNumber: '',
  paymentTerms: '',
  dueDate: '',
  poNumber: '',
  notes: '',
  terms: '',
  tax: 0,
  discount: 0,
  shipping: 0,
  amountPaid: 0,
  additionalInfo: {},
  deliveryTerms: '',
  vehicleNumber: '',
  fssRegionInternalCode: '',
  fssRegionName: '',
  fssRegionExternalCode: '',
  loaderWeight: '',
  trailerWeight: '',
  palletWeight: '',
  trailerNumber: '',
  smrNumber: '',
  shipmentPlace: '',
  destination: '',
  origin: 'Республика Узбекистан',
  manufacturer: '',
  orderNumber: '',
  gln: '',
  harvestYear: '',
  customsAddress: '',
  documents: '',
  carrier: '',
  tirNumber: '',
  vehicleWeight: '',
  temperature: '',
};

// --- Constants ---

export const UNIT_OPTIONS = ['кг', 'шт', 'л', 'м', 'т', 'упак.', 'ящ.', 'кор.', 'меш.', 'бут.', 'банк.'];

export const DEFAULT_VISIBLE_COLUMNS = {
  index: true,
  tnved: true,
  plu: true,
  name: true,
  package: true,
  packagesCount: true,
  unit: true,
  quantity: true,
  shtCount: true,
  gross: true,
  net: true,
  unitPrice: true,
  total: true,
  actions: true,
};

export type VisibleColumns = Record<string, boolean>;

export const DEFAULT_COLUMN_ORDER: string[] = [
  'index',
  'tnved',
  'plu',
  'name',
  'unit',
  'package',
  'quantity',
  'shtCount',
  'packagesCount',
  'gross',
  'net',
  'unitPrice',
  'total',
  'actions',
];

/** Standart nom o'zgarsa: eskisini `LEGACY_COLUMN_LABELS` ga, inglizchasini `pdfFixedTranslations.ts` ga yozing */
export const DEFAULT_COLUMN_LABELS = {
  index: '№',
  tnved: 'ТН ВЭД',
  plu: 'PLU',
  name: 'Наименование',
  package: 'Упаковка',
  packagesCount: 'Кол-во уп.',
  unit: 'Ед.',
  quantity: 'Паллеты',
  shtCount: 'шт',
  gross: 'Брутто',
  net: 'Нетто',
  unitPrice: 'Цена',
  total: 'Сумма с НДС',
  actions: 'Amallar',
};

export type ColumnLabels = Record<string, string>;
export type ColumnLabelKey = string;

/**
 * Avval saqlangan invoyslar va brauzer xotirasidagi eski standart nomlar.
 * Backenddagi `RENAMED_COLUMN_LABELS` (invoice-change-log.ts) bilan bir xil bo'lsin.
 */
const LEGACY_COLUMN_LABELS: Record<string, string> = {
  tnved: 'Код ТН ВЭД',
  plu: 'Код PLU',
  name: 'Наименование товара',
  package: 'Вид упаковки',
  packagesCount: 'Кол-во упаковки',
  unit: 'Ед. изм.',
  gross: 'Брутто (кг)',
  net: 'Нетто (кг)',
  quantity: 'Мест',
  unitPrice: 'Цена за ед.изм.',
};

/**
 * Saqlangan ustun nomlarini yangi standartga keltiradi: eski standart nom
 * ("Код ТН ВЭД") yangisiga ("ТН ВЭД") almashtiriladi.
 * Foydalanuvchi o'zi yozgan nomlar tegilmaydi.
 */
export const normalizeSavedColumnLabels = (saved: Record<string, string>): Record<string, string> => {
  const result = { ...saved };
  for (const [key, legacyLabel] of Object.entries(LEGACY_COLUMN_LABELS)) {
    if (typeof result[key] === 'string' && result[key].trim() === legacyLabel) {
      result[key] = DEFAULT_COLUMN_LABELS[key as keyof typeof DEFAULT_COLUMN_LABELS];
    }
  }
  return result;
};

// --- Utility Functions ---

/** Backend upload URL ni to'liq URL ga aylantirish */
export const resolveUploadUrl = (url?: string | null) => {
  if (!url) return '';
  if (/^(https?:|data:|blob:)/.test(url)) return url;
  const base = apiClient.defaults.baseURL || '';
  if (!base || base.startsWith('/')) return url;
  const origin = base.replace(/\/api\/?$/, '');
  return `${origin}${url}`;
};

/** Foydalanuvchi roli invoys tahrirlash uchun yetarlimi */
export const canEditInvoices = (role: string | undefined) => role === 'ADMIN' || role === 'MANAGER' || role === 'DEKLARANT';

/** Invoice additionalInfo dan visibleColumns ni olish */
export const getVisibleColumnsFromPayload = (
  payload: Record<string, unknown> | null | undefined
): VisibleColumns | null => {
  if (!payload || typeof payload !== 'object' || !payload.visibleColumns || typeof payload.visibleColumns !== 'object')
    return null;
  const v = payload.visibleColumns as Record<string, boolean>;
  return { ...DEFAULT_VISIBLE_COLUMNS, ...v };
};

/** Default invoys item (yangi qator qo'shishda) */
export const createDefaultItem = (): InvoiceItem => ({
  name: '',
  unit: 'кг',
  quantity: 0,
  packagesCount: undefined,
  unitPrice: 0,
  totalPrice: 0,
});
