import { Currency, ExchangeSource, Prisma } from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';
import type { ClientInput } from '../utils/client-input';
import { getLatestExchangeRate } from './exchange-rate';
import { calculateAmountUzs, validateDealAmountPlausibility, validateMonetaryFields } from './monetary-validation';

/** Foydalanuvchi tuzatishi mumkin bo'lgan xato: 400 bilan, matni ekranda ko'rsatiladi */
export class ClientInputError extends Error {}

/** Mijozning hozirgi pul maydonlari: yuborilmagan qismi (masalan, faqat valyuta almashsa) shundan olinadi */
export const clientMoneySelect = {
  dealAmount: true,
  dealAmountCurrency: true,
  dealAmountExchangeRate: true,
  dealAmount_exchange_source: true,
  initialDebt: true,
  initialDebtCurrency: true,
} satisfies Prisma.ClientSelect;
/** Jadvalning oddiy ustunlari: yangi yozuvga ham, tahrirlashga ham beriladi */
type ClientColumns = Partial<Omit<Prisma.ClientCreateManyInput, 'id'>>;
export type ClientMoney = Prisma.ClientGetPayload<{ select: typeof clientMoneySelect }>;

const usdRate = async (source: ExchangeSource): Promise<Decimal> => {
  try {
    return await getLatestExchangeRate('USD', 'UZS', undefined, source);
  } catch (error) {
    console.error('Mijoz summasi uchun kurs olinmadi:', error);
    throw new ClientInputError("Dollar kursini olib bo'lmadi. Birozdan keyin qayta urinib ko'ring.");
  }
};

async function dealColumns(amount: Decimal | null, currency: Currency, current: ClientMoney | null): Promise<ClientColumns> {
  if (!amount) {
    // Valyuta saqlanadi: o'chirilsa mijoz hisobi jimgina dollarga o'tib ketardi
    return {
      dealAmount: null, dealAmountCurrency: currency, dealAmountExchangeRate: null, dealAmountInUzs: null,
      dealAmount_amount_original: null, dealAmount_currency: currency, dealAmount_exchange_rate: null, dealAmount_amount_uzs: null, dealAmount_exchange_source: null,
    };
  }
  const plausible = validateDealAmountPlausibility(currency, amount);
  if (!plausible.isValid) throw new ClientInputError(plausible.errors[0]);

  const source: ExchangeSource = current?.dealAmount_exchange_source ?? 'CBU';
  const savedRate = current?.dealAmountCurrency === currency ? current.dealAmountExchangeRate : null;
  const rate = currency === 'UZS' ? new Decimal(1) : savedRate ?? await usdRate(source);
  const amountUzs = calculateAmountUzs(amount, currency, rate);
  const valid = validateMonetaryFields({ amount_original: amount, currency, exchange_rate: rate, amount_uzs: amountUzs });
  if (!valid.isValid) throw new ClientInputError(valid.errors[0]);
  return {
    dealAmount: amount, dealAmountCurrency: currency, dealAmountExchangeRate: rate, dealAmountInUzs: amountUzs,
    dealAmount_amount_original: amount, dealAmount_currency: currency, dealAmount_exchange_rate: rate, dealAmount_amount_uzs: amountUzs, dealAmount_exchange_source: source,
  };
}

async function debtColumns(amount: Decimal | null, currency: Currency): Promise<ClientColumns> {
  if (!amount) return { initialDebt: null, initialDebtCurrency: currency, initialDebtExchangeRate: null, initialDebtInUzs: null };
  const rate = currency === 'UZS' ? new Decimal(1) : await usdRate('CBU');
  return { initialDebt: amount, initialDebtCurrency: currency, initialDebtExchangeRate: rate, initialDebtInUzs: calculateAmountUzs(amount, currency, rate) };
}

const pick = (sent: number | null | undefined, saved: Decimal | null | undefined): Decimal | null =>
  sent === undefined ? saved ?? null : sent === null ? null : new Decimal(sent);

/**
 * Ish narxi va eski qarz ustunlari (asl, so'mda va eski nomli nusxalari birga). Yuborilmagan juftlikka tegilmaydi.
 * `current` — tahrirlashda mijozning hozirgi qiymatlari, yangi mijozda null.
 */
export async function clientMoneyColumns(input: ClientInput, current: ClientMoney | null): Promise<ClientColumns> {
  const columns: ClientColumns = {};
  if (input.dealAmount !== undefined || input.dealAmountCurrency !== undefined) {
    Object.assign(columns, await dealColumns(pick(input.dealAmount, current?.dealAmount), input.dealAmountCurrency ?? current?.dealAmountCurrency ?? 'UZS', current));
  }
  // Summasiz kelgan valyutaning o'zi yangi mijozga yozilmaydi
  if (input.initialDebt !== undefined || (current && input.initialDebtCurrency !== undefined)) {
    Object.assign(columns, await debtColumns(pick(input.initialDebt, current?.initialDebt), input.initialDebtCurrency ?? current?.initialDebtCurrency ?? 'UZS'));
  }
  return columns;
}

/** Pul bo'lmagan maydonlar; nasiya turi olib tashlansa limiti va sanasi ham o'chadi */
export function clientPlainColumns(input: ClientInput): ClientColumns {
  const { name, assignedUserId, phone, inn, contractPaymentType, serviceFeeTransferUzs, creditType, creditLimit, creditStartDate, defaultAfterHoursPayer, emailSubjectInvoiceOnly } = input;
  return {
    name, assignedUserId, phone, inn, contractPaymentType, serviceFeeTransferUzs, defaultAfterHoursPayer, emailSubjectInvoiceOnly,
    ...(creditType === null ? { creditType, creditLimit: null, creditStartDate: null } : { creditType, creditLimit, creditStartDate }),
  };
}
