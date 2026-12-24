import { Prisma } from '@prisma/client';
import { z } from 'zod';

// E-Contract javobidan debitor qarzni hisoblash. Sof funksiyalar: tarmoq va bazaga bog'liq emas.

const amountSchema = z.union([z.string(), z.number()]).nullish();

export const rawContractSchema = z.object({
  idn: z.string().min(1),
  oldIdn: z.string().nullish(),
  docNo: z.string().nullish(),
  docDate: z.string().nullish(),
  contractorForName: z.string().nullish(),
  contractorUzName: z.string().nullish(),
  contractorUzInn: z.string().nullish(),
  currCode1: z.string().nullish(),
  currCode2: z.string().nullish(),
  receivableTotal1: amountSchema,
  receivableOverdue1: amountSchema,
  receivableTotal2: amountSchema,
  receivableOverdue2: amountSchema,
});
export type RawContract = z.infer<typeof rawContractSchema>;

/** `contract/list` qatori: sanada faqat yil bor, qarz yo'q */
export const listedContractSchema = z.object({
  idn: z.string().min(1),
  cntrStatus: z.number().int(),
  docNo: z.string().nullish(),
  contractorForName: z.string().nullish(),
  currCode1: z.string().nullish(),
  currCode2: z.string().nullish(),
});
export type ListedContract = z.infer<typeof listedContractSchema>;

/**
 * E-Contract holatlari (`dic/agreement_state`): 1 — bajarilgan yoki yakunlangan, 2 — avtomatik bekor qilingan,
 * 3 — xo'jalik subyekti o'chirgan. Qarzi bor shartnomani yakunlab bo'lmaydi, shuning uchun ularning qarzi so'ralmaydi.
 */
const SETTLED_STATUSES: ReadonlySet<number> = new Set([1, 2, 3]);
const DELETED_STATUS = 3;
export const isSettled = (contract: Pick<ListedContract, 'cntrStatus'>): boolean => SETTLED_STATUSES.has(contract.cntrStatus);

/** Yakunlangan shartnomalar ro'yxat ma'lumotining o'zidan (qarzsiz) */
export const settledAsRaw = (listed: ListedContract[]): RawContract[] =>
  listed.filter((c) => isSettled(c) && c.cntrStatus !== DELETED_STATUS).map((c) => rawContractSchema.parse(c));

export const contractCacheSchema = z.record(z.string(), z.object({ status: z.number(), fetchedAt: z.number(), raw: rawContractSchema }));
export type ContractCache = z.infer<typeof contractCacheSchema>;

export const rawJournalEntrySchema = z.object({
  operDate: z.string().nullish(),
  operName: z.string().nullish(),
  shipmentSum1: amountSchema,
  paymentSum1: amountSchema,
  shipmentSum2: amountSchema,
  paymentSum2: amountSchema,
});
export type RawJournalEntry = z.infer<typeof rawJournalEntrySchema>;

const debtSchema = z.object({ currency: z.string(), total: z.string(), overdue: z.string() });
const contractDebtSchema = z.object({
  idn: z.string(),
  number: z.string(),
  date: z.string().nullable(),
  buyer: z.string(),
  currencies: z.tuple([z.string().nullable(), z.string().nullable()]),
  /** Bo'sh — qarzi yo'q */
  debts: z.array(debtSchema),
});
export const snapshotSchema = z.object({ contracts: z.array(contractDebtSchema) });

export type Debt = z.infer<typeof debtSchema>;
export type ContractDebt = z.infer<typeof contractDebtSchema>;
export type EcontractSnapshot = z.infer<typeof snapshotSchema>;

export interface ContractDetail {
  totals: Array<{ currency: string; shipped: string; paid: string }>;
  shipments: Array<{ date: string | null; amount: string; currency: string }>;
  payments: Array<{ date: string | null; amount: string; currency: string }>;
}

const DETAIL_LIMIT = 10;
const ZERO = new Prisma.Decimal(0);

/** ISO 4217 raqamli kodlari (E-Contract shunday beradi) */
const CURRENCY_BY_CODE: Record<string, string> = {
  '840': 'USD', '978': 'EUR', '643': 'RUB', '860': 'UZS', '398': 'KZT', '156': 'CNY',
  '756': 'CHF', '826': 'GBP', '392': 'JPY', '949': 'TRY', '784': 'AED', '417': 'KGS', '972': 'TJS', '933': 'BYN',
};

const currencyOf = (code: string | null | undefined): string | null => (code ? CURRENCY_BY_CODE[code] ?? code : null);

/** Bo'sh — 0; tushunarsiz matnda Decimal xato tashlaydi (qarz jimgina yo'qolmasin) */
const toDecimal = (value: string | number | null | undefined): Prisma.Decimal =>
  value === null || value === undefined || value === '' ? ZERO : new Prisma.Decimal(value);

const money = (value: Prisma.Decimal): string => value.toFixed(2);

function debtOf(currency: string | null, total: RawContract['receivableTotal1'], overdue: RawContract['receivableOverdue1']): Debt | null {
  const sum = toDecimal(total).abs();
  const late = toDecimal(overdue).abs();
  if (sum.isZero() && late.isZero()) return null;
  return { currency: currency ?? '?', total: money(sum), overdue: money(late) };
}

const largest = (debts: Debt[], field: 'total' | 'overdue'): Prisma.Decimal =>
  debts.reduce((max, d) => Prisma.Decimal.max(max, d[field]), ZERO);

/** Boshqa bankka o'tgan shartnoma eski va yangi IDN bilan ikki marta keladi — eskisi (`oldIdn` da turgani) tashlanadi */
export function buildSnapshot(raw: RawContract[]): EcontractSnapshot {
  const superseded = new Set(raw.map((c) => c.oldIdn).filter((idn): idn is string => !!idn));
  const contracts = raw
    .filter((c) => !superseded.has(c.idn))
    .map((c): ContractDebt => {
      const currencies: [string | null, string | null] = [currencyOf(c.currCode1), currencyOf(c.currCode2)];
      return {
        idn: c.idn,
        number: c.docNo?.trim() || c.idn,
        date: c.docDate?.slice(0, 10) ?? null,
        buyer: c.contractorForName?.trim() ?? '',
        currencies,
        debts: [
          debtOf(currencies[0], c.receivableTotal1, c.receivableOverdue1),
          debtOf(currencies[1], c.receivableTotal2, c.receivableOverdue2),
        ].filter((d): d is Debt => d !== null),
      };
    })
    .sort((a, b) => largest(b.debts, 'overdue').cmp(largest(a.debts, 'overdue')) || largest(b.debts, 'total').cmp(largest(a.debts, 'total')));
  return { contracts };
}

const CURRENCY_ORDER = ['USD', 'EUR'];
const currencyRank = (currency: string): number => {
  const index = CURRENCY_ORDER.indexOf(currency);
  return index === -1 ? CURRENCY_ORDER.length : index;
};

/** Valyutalar hech qachon bir-biriga qo'shilmaydi */
export function totalsByCurrency(contracts: Array<Pick<ContractDebt, 'debts'>>): Debt[] {
  const sums = new Map<string, { total: Prisma.Decimal; overdue: Prisma.Decimal }>();
  for (const debt of contracts.flatMap((c) => c.debts)) {
    const prev = sums.get(debt.currency) ?? { total: ZERO, overdue: ZERO };
    sums.set(debt.currency, { total: prev.total.plus(debt.total), overdue: prev.overdue.plus(debt.overdue) });
  }
  return [...sums]
    .sort(([a], [b]) => currencyRank(a) - currencyRank(b) || a.localeCompare(b))
    .map(([currency, s]) => ({ currency, total: money(s.total), overdue: money(s.overdue) }));
}

export function buildContractDetail(journal: RawJournalEntry[], currencies: [string | null, string | null]): ContractDetail {
  const rows = journal.flatMap((e) => [
    { date: e.operDate ?? null, side: 0, shipped: toDecimal(e.shipmentSum1), paid: toDecimal(e.paymentSum1) },
    { date: e.operDate ?? null, side: 1, shipped: toDecimal(e.shipmentSum2), paid: toDecimal(e.paymentSum2) },
  ]);
  const latest = (field: 'shipped' | 'paid') =>
    rows
      .filter((r) => !r[field].isZero())
      .sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''))
      .slice(0, DETAIL_LIMIT)
      .map((r) => ({ date: r.date, amount: money(r[field]), currency: currencies[r.side] ?? '?' }));
  const totals = [0, 1]
    .map((side) => {
      const own = rows.filter((r) => r.side === side);
      return {
        currency: currencies[side] ?? '?',
        shipped: own.reduce((sum, r) => sum.plus(r.shipped), ZERO),
        paid: own.reduce((sum, r) => sum.plus(r.paid), ZERO),
      };
    })
    .filter((t) => !t.shipped.isZero() || !t.paid.isZero())
    .map((t) => ({ currency: t.currency, shipped: money(t.shipped), paid: money(t.paid) }));
  return { totals, shipments: latest('shipped'), payments: latest('paid') };
}
