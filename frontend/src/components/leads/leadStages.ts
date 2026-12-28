export type LeadStage =
  | 'COLD'
  | 'IN_PROGRESS'
  | 'MEETING'
  | 'FOLLOW_UP'
  | 'CLOSED_WON'
  | 'CLOSED_LOST'
  | 'WRONG_NUMBER'
  | 'UNREACHABLE';

/** Ishi tugagan lidlar: qo'ng'iroq sanasi qolib ketgan bo'lsa ham eslatilmaydi (backend utils/lead-due.ts bilan bir xil) */
export const FINISHED_STAGES: LeadStage[] = ['CLOSED_WON', 'CLOSED_LOST', 'WRONG_NUMBER'];
