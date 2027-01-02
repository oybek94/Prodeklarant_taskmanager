import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Branch, Client } from '../components/invoices/types';
import { buildReportFilename } from './useInvoiceReport';

vi.mock('../lib/api', () => ({ default: {} }));
beforeEach(() => { vi.useFakeTimers({ now: new Date('2027-01-02T08:00:00Z') }); });
afterEach(() => { vi.useRealTimers(); });

const filters = { branchId: '', clientId: '', startDate: '', endDate: '' };
const branches: Branch[] = [{ id: 1, name: 'Toshkent' }];
const clients: Client[] = [{ id: 5, name: 'Alfa MCHJ' }];

it('faqat holat tanlangan: nimaning hisoboti ekani va sanasi ham bor', () => {
  expect(buildReportFilename(filters, 'done', branches, clients)).toBe('Invoyslar_Hisobot_Tugallangan_2027-01-02.xlsx');
});
it("holat boshqa filtrlar bilan birga nomga qo'shiladi", () => {
  expect(buildReportFilename({ branchId: '1', clientId: '5', startDate: '2026-10-01', endDate: '2026-10-31' }, 'done', branches, clients)).toBe('Alfa_MCHJ_Toshkent_Tugallangan_01-10_31-10.xlsx');
});
it("filtr bo'lmasa nomi oldingidek", () => {
  expect(buildReportFilename(filters, '', branches, clients)).toBe('Invoyslar_Hisobot_2027-01-02.xlsx');
});
