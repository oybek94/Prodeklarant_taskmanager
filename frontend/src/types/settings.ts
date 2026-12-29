export interface PackagingTypeItem {
  id: string;
  name: string;
  code?: string;
  /**
   * Bir qadoqqa to'g'ri keladigan tara og'irligi (kg) oralig'i.
   * Qadoq turi adashib noto'g'ri tanlanganini aniqlash uchun ishlatiladi.
   * null/undefined = bu tur uchun tekshiruv yo'q.
   */
  tareMin?: number | null;
  tareMax?: number | null;
}

/** Pul maydonlari Decimal: BXM va ish haqi serverdan matn bo'lib keladi */
export interface BXMConfig {
  id: number;
  amountUsd: number | string;
  amountUzs: number | string;
  effectiveFrom: string;
  note?: string | null;
}

export interface StatePayment {
  id: number;
  st1Payment: number;
  fitoPayment: number;
  fumigationPayment: number;
  internalCertPayment: number;
  createdAt: string;
  /** Shu qiymatlar amal qilgan davrda ochilgan vazifalar */
  taskCount: number;
}

export interface Branch {
  id: number;
  name: string;
  isActive: boolean;
  defaultRegionCodeId?: number | null;
  defaultRegionCode?: RegionCode | null;
  /** TIR/SMR/CMR hujjatlaridagi "viloyat" matn maydoni */
  regionText?: string | null;
}

export interface CompanySettings {
  id: number;
  name: string;
  legalAddress: string;
  actualAddress: string;
  inn?: string;
  /** Direktor F.I.Sh. — shartnoma rekvizitlariga tushadi */
  director?: string;
  phone?: string;
  email?: string;
  bankName?: string;
  bankAddress?: string;
  bankAccount?: string;
  /** Bank MFO — shartnoma rekvizitlariga tushadi */
  mfo?: string;
  swiftCode?: string;
  correspondentBank?: string;
  correspondentBankAddress?: string;
  correspondentBankSwift?: string;
}

export interface CertifierFees {
  id: number;
  st1Rate: number;
  fitoRate: number;
  aktRate: number;
  fumigationRate: number;
  hiredWorkerRate: number;
  serviceFeeTaxRatePercent: number;
  createdAt: string;
}

export interface BranchCertifierFees {
  branch: Pick<Branch, 'id' | 'name' | 'isActive'>;
  current: CertifierFees | null;
  previous: CertifierFees | null;
}

export interface YearlyGoal {
  year: number;
  targetTasks: number;
}

export interface KpiConfig {
  id: number;
  stageName: string;
  price: number | string;
  effectiveFrom: string;
  note?: string | null;
}

export interface RegionCode {
  id: number;
  name: string;
  internalCode: string;
  externalCode: string;
}

/** Uchalasi ham shablon yuklab olingan paytdan, daqiqada */
export interface ProcessSetting {
  processType: 'TIR' | 'CERT' | 'DECLARATION';
  reminder1: number;
  reminder2: number;
  reminder3: number;
}

/** Vazifadagi 8 ta bosqich va server birinchi hisobda oladigan odatiy narx (dollarda) */
export const STAGE_PRICE_DEFAULTS = [
  { stageName: 'Invoys', price: 3.0 },
  { stageName: 'Zayavka', price: 3.0 },
  { stageName: 'TIR-SMR', price: 1.5 },
  { stageName: 'Sertifikat olib chiqish', price: 1.25 },
  { stageName: 'Deklaratsiya', price: 2.0 },
  { stageName: 'Tekshirish', price: 2.0 },
  { stageName: 'Topshirish', price: 1.25 },
  { stageName: 'Pochta', price: 1.0 },
];
