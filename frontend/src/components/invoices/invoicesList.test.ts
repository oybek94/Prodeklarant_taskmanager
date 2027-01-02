// @vitest-environment jsdom
import { act, createElement as h } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { unnamedControls } from '../../test-controls';
import { InvoicesHeader } from './InvoicesHeader';
import { InvoicesToolbar } from './InvoicesToolbar';
import { InvoicesView } from './InvoicesView';
import type { Invoice } from './types';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
vi.mock('../CurrencyDisplay', () => ({ default: () => null }));

let root: Root;
let host: HTMLDivElement;
beforeEach(() => { host = document.body.appendChild(document.createElement('div')); root = createRoot(host); });
afterEach(async () => { await act(async () => root.unmount()); host.remove(); });
const render = (node: React.ReactNode) => act(async () => root.render(h(MemoryRouter, null, node)));
const button = (name: string) => [...document.querySelectorAll<HTMLButtonElement>('button')].find((b) => (b.getAttribute('aria-label') ?? b.textContent)?.trim().startsWith(name));
const noop = () => {};

const invoice = (id: number, status: string) => ({ id, taskId: id, invoiceNumber: String(id), date: '2026-12-20', client: { name: 'Mijoz' }, task: { status, stages: [{ name: 'Invoys', status: status === 'BOSHLANMAGAN' ? 'BOSHLANMAGAN' : 'TAYYOR' }] } }) as unknown as Invoice;
const list = (isMobile: boolean, setInvoiceToDelete = noop as (invoice: Invoice) => void) => {
  const invoices = [invoice(1, 'BOSHLANMAGAN'), invoice(2, 'YAKUNLANDI')];
  return h(InvoicesView, {
    invoices, loading: false, loadError: null, onRetry: noop, totalCount: 2, hasActiveFilters: false, datesReversed: false, onClearFilters: noop, isMobile, canEdit: true, duplicatingInvoiceId: null, handleDuplicateInvoice: noop,
    setShowTaskModalId: noop, setShowClientModalId: noop, setShowContractModalId: noop, setInvoiceToDelete, setShowDeleteConfirmModal: noop, currentPage: 1, totalPagesServer: 1, startItem: 1, endItem: 2, onPage: noop,
  });
};

describe('telefondagi ro‘yxat kompyuterdagidan kam emas', () => {
  it('«Tugallangan» bo‘limi bor', async () => {
    const setStatusTab = vi.fn();
    await render(h(InvoicesToolbar, { isMobile: true, searchQuery: '', setSearchQuery: noop, statusTab: '', setStatusTab, stats: null, filters: { branchId: '', clientId: '', startDate: '', endDate: '' }, panelId: 'filtr', showFiltersPanel: false, setShowFiltersPanel: noop }));
    await act(async () => button('Tugallangan')!.click());
    expect(setStatusTab).toHaveBeenCalledWith('done');
  });

  it('hisobot tugmasi bor', async () => {
    const onReport = vi.fn();
    await render(h(InvoicesHeader, { isMobile: true, canEdit: true, onOpenCreateModal: noop, onReport, reportLoading: false }));
    await act(async () => button('Hisobot')!.click());
    expect(onReport).toHaveBeenCalledTimes(1);
  });

  it("boshlanmagan invoysni o'chirish mumkin, tugallanganini yo'q", async () => {
    const remove = vi.fn();
    await render(list(true, remove));
    expect(document.querySelectorAll('[aria-label="O\'chirish"]')).toHaveLength(1);
    await act(async () => button("O'chirish")!.click());
    expect(remove.mock.calls[0][0].id).toBe(1);
  });
});

it.each([true, false])("invoysdan nusxa yaratish «Nusxa olish» deb nomlanmaydi: u matn nusxalash bilan adashtiriladi (telefon: %s)", async (isMobile) => {
  await render(list(isMobile));
  expect(document.querySelectorAll('[aria-label="Nusxasidan yangi invoys"]')).toHaveLength(2);
  expect(document.querySelector('[aria-label="Nusxa olish"]')).toBeNull();
  expect(unnamedControls()).toEqual([]);
});
