import { groupMoney } from '../../components/clients/clientMoney';
import { CURRENT_TEMPLATE_VERSION } from './templates';
import type { AgreementInput, ServiceAgreement } from './types';

/**
 * Sana UTC bo'yicha saqlanadi: PDF ham shunday chizadi (`tokens.ts` —
 * `formatDate` UTC komponentlarini oladi). Mahalliy vaqt saqlansa Toshkent
 * (+5) uchun ISO'ga o'tkazishda sana bir kun orqaga siljib ketardi.
 */
export const toIsoDate = (value: string): string => (value ? `${value}T00:00:00.000Z` : '');

export const newAgreement = (agreementDate: string, agreementNumber: string): ServiceAgreement => ({
  id: 0, clientId: 0, agreementNumber, agreementDate: toIsoDate(agreementDate),
  templateVersion: CURRENT_TEMPLATE_VERSION, status: 'DRAFT', terminatedAt: null, terminationReason: null,
  customerName: '', customerInn: null, customerAddress: null, customerDirector: null,
  customerDirectorBasis: 'Устав', customerBankName: null, customerBankAccount: null,
  customerMfo: null, customerOked: null, customerPhone: null, customerEmail: null,
  customerRequisites: null,
  executorName: '', executorInn: null, executorAddress: null, executorDirector: null,
  executorBankName: null, executorBankAccount: null, executorMfo: null, executorOked: null,
  executorPhone: null, executorEmail: null,
  paymentModel: 'PREPAID', monthlyDueDay: null, perCountThreshold: null, perCountDueDays: null,
  perAmountThreshold: null, perAmountDueDays: null, creditLimit: null, prepaidRevertDays: 10,
  pricingMode: 'BHM', mainTariffBhm: '2', mainTariffUzs: null,
  tariffs: [{ name: 'Электрон БЮД расмийлаштириш', unit: '1 БЮД', bhm: 2 }],
  vatPayer: false, jurisdictionCourt: null, brokerRegistryNumber: null,
  signingPlace: 'Олтиариқ тумани', includeSeal: true,
});

/** Raqam maydoni: "1 000 000,5" → "1000000.5". Vergul ham nuqta bo'ladi, aks holda Number() uni tushunmaydi */
export const plainNumber = (raw: string): string => groupMoney(raw).replace(/\s/g, '');
/** Butun son maydoni: bo'sh bo'lsa null */
export const plainCount = (raw: string): number | null => Number(raw.replace(/\D/g, '').slice(0, 6)) || null;

// ── Mijoz ──────────────────────────────────────────────────────────────

/** `GET /clients/:id/requisites` */
export interface ClientRequisites {
  id: number;
  name: string;
  inn: string | null;
  address: string | null;
  bankName: string | null;
  bankAccount: string | null;
  email: string | null;
  phone: string | null;
  director: string | null;
  mfo: string | null;
  oked: string | null;
}

/**
 * Mijoz kartochkasidagi maydonlardan rekvizitlar matnini yig'adi. Bo'sh
 * maydonlar tushib qoladi — shartnomada `Банк: —` kabi qatorlar qolmasin.
 */
const composeRequisites = (c: ClientRequisites): string => [
  ['Манзил', c.address],
  ['Банк', c.bankName],
  ['Ҳ/р', c.bankAccount],
  ['МФО', c.mfo],
  ['Тел', c.phone],
  ['E-mail', c.email],
]
  .filter(([, value]) => value?.trim())
  .map(([label, value]) => `${label}: ${value?.trim()}`)
  .join('\n');

/**
 * Mijoz tanlanganda shartnomaga ko'chadigan hamma maydon. Rekvizitlar matni ham
 * shu yerda: oldingi mijozniki qolib ketsa, shartnomaga begona bank hisobi tushadi.
 */
export const customerFrom = (c: ClientRequisites) => ({
  clientId: c.id,
  customerName: c.name,
  customerInn: c.inn,
  customerDirector: c.director,
  // Alohida ustunlar ham to'ldiriladi: ular shartnoma matnining boshqa
  // bandlarida ishlatiladi va rekvizitlar matni tozalansa zaxira bo'ladi.
  customerAddress: c.address,
  customerBankName: c.bankName,
  customerBankAccount: c.bankAccount,
  customerPhone: c.phone,
  customerEmail: c.email,
  customerMfo: c.mfo,
  customerOked: c.oked,
  customerRequisites: composeRequisites(c),
});

const TYPED_CUSTOMER_FIELDS = ['customerName', 'customerInn', 'customerDirector', 'customerRequisites'] as const;

/**
 * Mijoz almashsa, qo'lda yozilgan narsa yo'qoladimi. `filled` — shu oynada mijoz
 * kartasidan oxirgi ko'chirilgan qiymatlar; saqlangan shartnomada u noma'lum (null).
 */
export const customerWasEdited = (form: ServiceAgreement, filled: ReturnType<typeof customerFrom> | null): boolean =>
  TYPED_CUSTOMER_FIELDS.some((key) => (form[key] ?? '').trim() !== (filled?.[key] ?? '').trim());

// ── Bajaruvchi (PRODEKLARANT) ──────────────────────────────────────────

/** `GET /company-settings/requisites` */
export interface ExecutorRequisites {
  name: string;
  inn: string | null;
  director: string | null;
  legalAddress: string | null;
  bankName: string | null;
  bankAccount: string | null;
  mfo: string | null;
  phone: string | null;
  email: string | null;
}

/** Shartnomaning 13-bo'limida chiqadigan Bajaruvchi qatorlari */
export const EXECUTOR_ROWS = [
  ['Nomi', 'executorName'],
  ['Direktor', 'executorDirector'],
  ['Manzil', 'executorAddress'],
  ['STIR', 'executorInn'],
  ['Bank', 'executorBankName'],
  ['Hisob raqami', 'executorBankAccount'],
  ['MFO', 'executorMfo'],
  ['Telefon', 'executorPhone'],
] as const satisfies readonly (readonly [string, keyof ServiceAgreement])[];

export const missingExecutor = (a: ServiceAgreement): string[] =>
  EXECUTOR_ROWS.filter(([, key]) => !a[key]?.trim()).map(([label]) => label);

/** Bo'sh maydongina Sozlamalardagi qiymat bilan to'ldiriladi */
const orSetting = (current: string | null, value: string | null | undefined): string | null =>
  current?.trim() ? current : value?.trim() || null;

/**
 * Bajaruvchi rekvizitlarini Sozlamalardan to'ldiradi.
 *
 * Yangi shartnomada barcha maydon shu yerdan keladi. Saqlangan shartnomada
 * esa faqat BO'SH qolgan maydonlar to'ldiriladi: imzolangan hujjatdagi
 * snapshot o'zgarmasligi kerak, lekin ilgari umuman yozilmagan qatorlar
 * (masalan МФО) PDFda `—` bo'lib qolmasligi ham kerak.
 */
export const withExecutor = (a: ServiceAgreement, c: ExecutorRequisites): ServiceAgreement => ({
  ...a,
  executorName: a.executorName.trim() || c.name || '',
  executorInn: orSetting(a.executorInn, c.inn),
  executorDirector: orSetting(a.executorDirector, c.director),
  executorAddress: orSetting(a.executorAddress, c.legalAddress),
  executorBankName: orSetting(a.executorBankName, c.bankName),
  executorBankAccount: orSetting(a.executorBankAccount, c.bankAccount),
  executorMfo: orSetting(a.executorMfo, c.mfo),
  executorPhone: orSetting(a.executorPhone, c.phone),
  executorEmail: orSetting(a.executorEmail, c.email),
});

// ── Tekshirish va yuborish ─────────────────────────────────────────────

export type AgreementErrors = Partial<Record<keyof ServiceAgreement, string>>;

/** Tarif ustuni Decimal(6,2): undan kattasi bazaga sig'maydi */
const MAX_BHM = 9999.99;

/** Saqlashga to'sqinlik qiladigan xatolar: har biri o'z maydoni ostida chiqadi */
export function agreementErrors(form: ServiceAgreement): AgreementErrors {
  const errors: AgreementErrors = {};
  const need = (key: keyof ServiceAgreement, message: string, missing = !form[key]) => { if (missing) errors[key] = message; };
  need('agreementNumber', 'Raqamni yozing', !form.agreementNumber.trim());
  need('agreementDate', 'Sanani tanlang');
  need('clientId', 'Mijozni tanlang');
  need('customerName', 'Korxona nomini yozing', !form.customerName.trim());
  if (form.paymentModel === 'MONTHLY') {
    need('monthlyDueDay', '1 dan 28 gacha kunni yozing', !form.monthlyDueDay || form.monthlyDueDay > 28);
  }
  if (form.paymentModel === 'PER_COUNT') {
    need('perCountThreshold', 'Ish sonini yozing');
    need('perCountDueDays', 'Muddatni yozing');
  }
  if (form.paymentModel === 'PER_AMOUNT') {
    need('perAmountThreshold', 'Summani yozing', !(Number(form.perAmountThreshold) > 0));
    need('perAmountDueDays', 'Muddatni yozing');
  }
  if (form.pricingMode === 'FIXED') need('mainTariffUzs', 'Narxni yozing', !(Number(form.mainTariffUzs) > 0));
  else if (!(Number(form.mainTariffBhm) > 0)) errors.mainTariffBhm = 'Tarifni yozing, masalan 1.5';
  else if (Number(form.mainTariffBhm) > MAX_BHM) errors.mainTariffBhm = 'Tarif juda katta';
  return errors;
}

const amount = (value: string | null): number | null => (Number(value) > 0 ? Number(value) : null);

export const agreementPayload = (form: ServiceAgreement): AgreementInput => ({
  ...form,
  agreementNumber: form.agreementNumber.trim(),
  mainTariffBhm: Number(form.mainTariffBhm),
  mainTariffUzs: form.pricingMode === 'FIXED' ? Number(form.mainTariffUzs) : undefined,
  // Oldindan to'lovda qarz yig'ilmaydi: limit maydoni ham ko'rinmaydi, bazada ham qolmasin
  creditLimit: form.paymentModel === 'PREPAID' ? null : amount(form.creditLimit),
  perAmountThreshold: amount(form.perAmountThreshold),
});
