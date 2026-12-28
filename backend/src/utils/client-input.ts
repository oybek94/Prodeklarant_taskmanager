import { z } from 'zod';
import { deepNormalizeStrings } from './text-normalize';

/** Dollar summa bo'lishi mumkin bo'lgan eng katta eski qarz: bundan kattasi — so'm dollar deb belgilangan */
export const MAX_PLAUSIBLE_USD_DEBT = 500_000;

const currency = z.enum(['USD', 'UZS']);
/** Bo'sh qoldirilgan maydon — o'chirilgan: jimgina eski qiymatda qolib ketmasin */
const clearable = (max = 500) => z.string().trim().max(max).nullable().transform((value) => value || null);
const amount = (label: string) => z.number({ error: `${label} raqam bo'lishi kerak` }).finite().min(0, `${label} manfiy bo'lmaydi`).max(1e12, `${label} juda katta`);

/** Mijoz formasining (yangi va tahrirlash) maydonlari; yuborilmagan maydon o'zgarmaydi */
const fields = {
  assignedUserId: z.number().int().positive().nullable(),
  phone: clearable(100),
  inn: clearable(50),
  dealAmount: amount('Bir ish narxi').nullable(),
  dealAmountCurrency: currency,
  contractPaymentType: z.enum(['CASH_ALL_INCLUSIVE', 'TRANSFER_ONLY', 'CASH_ONLY', 'MIXED']),
  serviceFeeTransferUzs: amount('Perechisleniya summasi').nullable(),
  initialDebt: amount('Eski qarz').nullable(),
  initialDebtCurrency: currency,
  creditType: z.enum(['TASK_COUNT', 'AMOUNT']).nullable(),
  creditLimit: amount('Nasiya limiti').nullable(),
  creditStartDate: z.coerce.date().nullable(),
  defaultAfterHoursPayer: z.enum(['CLIENT', 'COMPANY']),
  emailSubjectInvoiceOnly: z.boolean(),
};
const name = z.string().trim().min(1, 'Mijoz nomini yozing').max(500);

const checkMoney = (data: { creditType?: string | null; creditLimit?: number | null; initialDebt?: number | null; initialDebtCurrency?: string }, ctx: z.RefinementCtx) => {
  if (data.creditType && !data.creditLimit) {
    ctx.addIssue({ code: 'custom', message: 'Nasiya limitini kiriting' });
  }
  if (data.initialDebtCurrency === 'USD' && (data.initialDebt ?? 0) >= MAX_PLAUSIBLE_USD_DEBT) {
    ctx.addIssue({ code: 'custom', message: "Eski qarz dollar uchun juda katta. Summa so'mda bo'lsa, valyutani so'm qiling." });
  }
};

export const clientCreateSchema = z.object({ ...fields }).partial().extend({ name }).superRefine(checkMoney).transform(deepNormalizeStrings);
export const clientUpdateSchema = z.object({ ...fields, name }).partial().superRefine(checkMoney).transform(deepNormalizeStrings);
export type ClientInput = z.infer<typeof clientUpdateSchema>;
