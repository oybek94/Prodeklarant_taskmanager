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

// Holat tablari: '' = hammasi
export type InvoiceStatusTab = '' | 'run' | 'err' | 'done';

export const INVOICE_STATUS_LABELS: Record<InvoiceStatusTab, string> = {
  '': 'Hammasi',
  run: 'Jarayonda',
  err: 'Xatolik',
  done: 'Tugallangan',
};

export interface InvoiceStats {
  all: number;
  run: number;
  done: number;
  err: number;
  monthTotal: number;
  weekDone: number;
}
