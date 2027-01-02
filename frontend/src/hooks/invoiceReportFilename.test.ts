import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Branch, Client } from '../components/invoices/types';
import { INVOICE_REPORT_COLUMNS, buildReportFilename } from './useInvoiceReport';

vi.mock('../lib/api', () => ({ default: {} }));
beforeEach(() => { vi.useFakeTimers({ now: new Date('2027-01-02T08:00:00Z') }); });
afterEach(() => { vi.useRealTimers(); });

const filters = { branchId: '', clientId: '', startDate: '', endDate: '' };
const branches: Branch[] = [{ id: 1, name: 'Toshkent' }];
const clients: Client[] = [{ id: 5, name: 'Alfa MCHJ' }];

it('faqat holat tanlangan: nimaning hisoboti ekani va sanasi ham bor', () => {
  expect(buildReportFilename(filters, 'done', branches, clients)).toBe('Invoyslar_Hisobot_Yakunlandi_2027-01-02.xlsx');
});
it("holat boshqa filtrlar bilan birga nomga qo'shiladi", () => {
  expect(buildReportFilename({ branchId: '1', clientId: '5', startDate: '2026-10-01', endDate: '2026-10-31' }, 'done', branches, clients)).toBe('Alfa_MCHJ_Toshkent_Yakunlandi_01-10_31-10.xlsx');
});
it("filtr bo'lmasa nomi oldingidek", () => {
  expect(buildReportFilename(filters, '', branches, clients)).toBe('Invoyslar_Hisobot_2027-01-02.xlsx');
});
it('hisobot ustunlari bitta tilda: ruscha nom yo‘q, takror nom ham yo‘q', () => {
  const names = Object.values(INVOICE_REPORT_COLUMNS);
  expect(names.filter((name) => /[а-яё]/i.test(name))).toEqual([]);
  expect(new Set(names).size).toBe(names.length);
});
