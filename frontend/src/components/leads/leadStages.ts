export type LeadStage =
  | 'COLD'
  | 'IN_PROGRESS'
  | 'MEETING'
  | 'FOLLOW_UP'
  | 'CLOSED_WON'
  | 'CLOSED_LOST'
  | 'WRONG_NUMBER'
  | 'UNREACHABLE';

/**
 * Bir rang — bir ma'no: ko'k — ish ketyapti, yashil — mijoz bo'ldi, kulrang — yopilgan, sariq — qayta urinish kerak.
 * Qizil bosqichga berilmaydi: u faqat kechikkan qo'ng'iroq va o'chirish uchun.
 */
const WORKING = 'border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-500/30 dark:bg-indigo-500/15 dark:text-indigo-300';
const WON = 'border-emerald-200 bg-emerald-50 text-emerald-700';
const CLOSED = 'border-gray-200 bg-gray-100 text-gray-600';
const RETRY = 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:text-amber-300';

export const STAGES: { key: LeadStage; label: string; icon: string; tone: string }[] = [
  { key: 'COLD', label: 'Yangi', icon: 'solar:snowflake-bold-duotone', tone: WORKING },
  { key: 'IN_PROGRESS', label: 'Aloqada', icon: 'solar:phone-calling-bold-duotone', tone: WORKING },
  { key: 'MEETING', label: 'Uchrashuv', icon: 'solar:calendar-mark-bold-duotone', tone: WORKING },
  { key: 'FOLLOW_UP', label: "O'ylanyapti", icon: 'solar:clock-circle-bold-duotone', tone: WORKING },
  { key: 'CLOSED_WON', label: 'Mijoz', icon: 'solar:check-circle-bold-duotone', tone: WON },
  { key: 'CLOSED_LOST', label: 'Rad etdi', icon: 'solar:close-circle-bold-duotone', tone: CLOSED },
  { key: 'WRONG_NUMBER', label: 'Raqam xato', icon: 'solar:phone-bold-duotone', tone: CLOSED },
  { key: 'UNREACHABLE', label: "O'chiq / Ko'tarmadi", icon: 'solar:phone-rounded-bold-duotone', tone: RETRY },
];
export const stageOf = (key: LeadStage) => STAGES.find((stage) => stage.key === key) ?? STAGES[0];

/** Ishi tugagan lidlar: qo'ng'iroq sanasi qolib ketgan bo'lsa ham eslatilmaydi (backend utils/lead-due.ts bilan bir xil) */
export const FINISHED_STAGES: LeadStage[] = ['CLOSED_WON', 'CLOSED_LOST', 'WRONG_NUMBER'];

export interface Lead {
  id: number;
  companyName: string;
  phone: string | null;
  contactPerson: string | null;
  estimatedExportVolume: string | null;
  region: string | null;
  district: string | null;
  exportedCountries: string | null;
  partners: string | null;
  stage: LeadStage;
  nextCallAt: string | null;
  assignedTo: { id: number; name: string } | null;
  activities: { note: string | null; createdAt: string; type: string }[];
  invoicesCount?: number;
}

export interface LeadActivity {
  id: number;
  type: string;
  note: string | null;
  createdAt: string;
  user: { id: number; name: string };
}

/** Lid sahifasidagi to'liq ma'lumot (GET va PUT /leads/:id bir xil qaytaradi) */
export interface LeadFull extends Omit<Lead, 'activities' | 'invoicesCount'> {
  inn: string | null;
  productType: string | null;
  lostReason: string | null;
  hasDiscount: boolean;
  createdAt: string;
  clientId: number | null;
  /** Faqat "Mijoz" bosqichida: biriktirilgan yoki nomi/telefoni bo'yicha topilgan karta */
  client: { id: number; name: string } | null;
  activities: LeadActivity[];
}

/** O'chirish huquqi backend (leads.guards.ts) bilan bir xil: tugma faqat ishlaydigan joyda ko'rinadi */
export const canDeleteLead = (user: { id: number; role: string } | null, lead: Pick<Lead, 'assignedTo'>): boolean =>
  user !== null && (user.role === 'ADMIN' || user.role === 'MANAGER' || lead.assignedTo?.id === user.id);
