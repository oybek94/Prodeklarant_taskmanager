export type TransactionType = 'INCOME' | 'EXPENSE' | 'SALARY';
export type SalarySource = 'SALARY' | 'CLIENT_BONUS' | 'MEDAL_BONUS';
export type PaymentMethod = 'CASH' | 'CARD';

export interface Transaction {
  id: number;
  type: TransactionType;
  amount: number | string;
  currency: string;
  paymentMethod?: PaymentMethod | null;
  comment?: string | null;
  date: string;
  createdAt?: string;
  client?: { id: number; name: string } | null;
  worker?: { id: number; name: string } | null;
  expenseCategory?: string | null;
  virtualCardId?: number | null;
  salarySource?: SalarySource | null;
}

/** So'mda; `skipped` — kursi noma'lum bo'lgani uchun jamiga kirmagan eski dollar yozuvlari */
export interface Totals { income: number; expense: number; salary: number; skipped: number }

export interface TransactionPage {
  data: Transaction[];
  total: number;
  /** Filtrga mos hamma yozuv jami, faqat shu sahifaniki emas */
  totals: Totals;
  /** Kalit — Toshkent kuni "YYYY-MM-DD"; butun kun jami */
  days: Record<string, Totals>;
}

export interface MonthFigure { current: number; previous: number; change: number | null }
export interface MonthlyStats {
  /** O'tgan oydan shu kungacha olingan */
  comparedTo: string;
  income: MonthFigure;
  expense: MonthFigure;
  net: MonthFigure;
}

export interface TransactionPayload {
  type: TransactionType;
  amount: number;
  currency: 'UZS';
  paymentMethod?: PaymentMethod;
  comment: string;
  date: string;
  clientId?: number;
  workerId?: number;
  salarySource?: SalarySource;
  expenseCategory?: string;
  virtualCardId?: number;
}
