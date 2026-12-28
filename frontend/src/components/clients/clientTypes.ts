export type Currency = 'USD' | 'UZS';
export type ServicePayment = 'CASH_ALL_INCLUSIVE' | 'TRANSFER_ONLY' | 'CASH_ONLY' | 'MIXED';
export type CreditType = 'TASK_COUNT' | 'AMOUNT';

/** Ro'yxatda ham, kartada ham bir xil keladigan maydonlar */
export interface Client {
  id: number;
  name: string;
  phone: string | null;
  inn: string | null;
  assignedUserId: number | null;
  assignedUser: { id: number; name: string } | null;
  /** Bitta ish uchun xizmat narxi */
  dealAmount: number | string | null;
  dealAmountCurrency: Currency | null;
  /** Server hisoblagan mijoz valyutasi: qarz va jami summalar shunda */
  balanceCurrency: Currency;
  contractPaymentType: ServicePayment;
  serviceFeeTransferUzs: number | string | null;
  initialDebt: number | string | null;
  initialDebtCurrency: Currency | null;
  creditType: CreditType | null;
  creditLimit: number | string | null;
  creditStartDate: string | null;
  defaultAfterHoursPayer: 'CLIENT' | 'COMPANY' | null;
  emailSubjectInvoiceOnly: boolean;
  createdAt: string;
}

export interface ClientTask {
  id: number;
  title?: string;
  status: string;
  createdAt: string;
  hasPsr?: boolean;
  branch: { name: string } | null;
}

export interface ClientPayment {
  id: number;
  amount: number | string;
  currency: string;
  date: string;
  comment?: string | null;
  /** Eski to'lovlarda yozilmagan */
  paymentMethod?: 'CASH' | 'CARD' | null;
}

export interface ClientStats {
  totalDealAmount: number;
  totalIncome: number;
  /** Eski (o'tgan yilgi) qarz mijoz valyutasida */
  initialDebt: number;
  balance: number;
  totalTasks: number;
  tasksByBranch: Record<string, number>;
  tasksWithPsr: number;
  /** Qarz nasiya limitidan oshgan */
  overCredit: boolean;
}

/** Ro'yxatdagi mijoz */
export interface ClientRow extends Client {
  balance: number;
  tasksCount: number;
  overCredit: boolean;
}

export interface ClientDetail extends Client {
  tasks: ClientTask[];
  transactions: ClientPayment[];
  stats: ClientStats;
}

/** Xizmat haqi qanday to'lanadi: formada ham, kartada ham bir xil nomda */
export const SERVICE_PAYMENTS: { value: ServicePayment; label: string; hint: string }[] = [
  { value: 'CASH_ALL_INCLUSIVE', label: 'Naqd, hammasi ichida', hint: 'Barcha xarajatlar bitta summada' },
  { value: 'TRANSFER_ONLY', label: '100% perechisleniya', hint: "Xizmat haqi to'liq bank orqali" },
  { value: 'CASH_ONLY', label: '100% naqd', hint: "Xizmat haqi to'liq naqd to'lanadi" },
  { value: 'MIXED', label: 'Aralash', hint: 'Naqd va perechisleniya birga' },
];
