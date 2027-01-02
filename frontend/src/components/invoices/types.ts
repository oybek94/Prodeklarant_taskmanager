export interface Invoice {
  id: number;
  invoiceNumber: string;
  contractNumber?: string;
  contractId?: number;
  taskId: number;
  clientId: number;
  date: string;
  currency: string;
  totalAmount: number;
  additionalInfo?: { vehicleNumber?: string; trailerNumber?: string; [k: string]: unknown };
  task?: {
    id: number;
    title: string;
    status: string;
    comments?: string | null;
    branch?: { id: number; name: string };
    stages?: { name: string; status: string }[];
    _count?: { errors: number };
    errors?: { stageName: string }[];
  };
  client?: {
    id: number;
    name: string;
  };
  contract?: {
    sellerName: string;
    buyerName: string;
    consigneeName?: string | null;
    shipperName?: string | null;
    contractCurrency?: string | null;
  };
  branch?: {
    id: number;
    name: string;
  };
}

export interface Client {
  id: number;
  name: string;
  inn?: string | null;
  _count?: { contracts: number };
}

export interface CreateTaskForm {
  branchId: string;
  hasPsr: boolean;
  driverPhone: string;
  comments: string;
}

export interface Contract {
  id: number;
  contractNumber: string;
  contractDate: string;
  sellerName: string;
  buyerName: string;
}

export interface Branch {
  id: number;
  name: string;
  isActive?: boolean;
  regionText?: string | null;
}

export interface InvoicesFilters {
  branchId: string;
  clientId: string;
  startDate: string;
  endDate: string;
}

export const EMPTY_FILTERS: InvoicesFilters = { branchId: '', clientId: '', startDate: '', endDate: '' };

/** Sana oralig'i bitta filtr hisoblanadi */
export const activeFilterCount = ({ branchId, clientId, startDate, endDate }: InvoicesFilters): number =>
  [branchId, clientId, startDate || endDate].filter(Boolean).length;

export const datesReversed = ({ startDate, endDate }: InvoicesFilters): boolean => Boolean(startDate && endDate && endDate < startDate);

/** Yordamchi ro'yxat (mijozlar, filiallar, shartnomalar) holati: «yo'q» va «yuklanmadi» adashmasin */
export type ListState = 'loading' | 'ready' | 'failed';
export type InvoiceLists = Record<'clients' | 'branches' | 'contracts', ListState>;

/** Nusxa olinayotgan invoys */
export interface CopySource { id: number; invoiceNumber: string }

// Holat tablari: '' = hammasi
export type InvoiceStatusTab = '' | 'new' | 'run' | 'err' | 'done';

/** Qatordagi holat belgisi (StatusPill) bilan bir xil so'zlar */
export const INVOICE_STATUS_LABELS: Record<InvoiceStatusTab, string> = {
  '': 'Hammasi',
  new: 'Boshlanmagan',
  run: 'Jarayonda',
  err: 'Xatolik',
  done: 'Yakunlandi',
};

export interface InvoiceStats {
  all: number;
  new: number;
  run: number;
  done: number;
  err: number;
  monthTotal: number;
  weekDone: number;
}
