// @vitest-environment jsdom
import { act, createElement as h, createRef } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { InvoiceHeader } from './InvoiceHeader';
import { InvoiceItemsTable } from './InvoiceItemsTable';
import { InvoiceLockedNotice } from './InvoiceLockedNotice';
import { InvoiceNotes } from './InvoiceNotes';
import { DEFAULT_COLUMN_LABELS, DEFAULT_COLUMN_ORDER, DEFAULT_INVOICE_FORM_STATE, DEFAULT_VISIBLE_COLUMNS, type InvoiceItem } from './types';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let host: HTMLDivElement;
beforeEach(() => { host = document.body.appendChild(document.createElement('div')); root = createRoot(host); });
afterEach(async () => { await act(async () => root.unmount()); host.remove(); });

const render = (node: React.ReactNode) => act(async () => root.render(node));
const isOff = (el: Element) => (el as HTMLInputElement).disabled || el.closest('fieldset[disabled]') !== null;
const editable = () => [...host.querySelectorAll('input, select, textarea')].filter((el) => !isOff(el));
const noop = () => {};

const header = (canEdit: boolean) => h(InvoiceHeader, {
  viewTab: 'invoice', isPdfMode: false, form: { ...DEFAULT_INVOICE_FORM_STATE, date: '2026-12-01' }, setForm: noop, invoice: null, invoiceNumberWarning: null,
  selectedContractId: '', selectedContract: undefined, contracts: [], contractIdFromQuery: null, handleContractSelect: noop, canEditEffective: canEdit,
});
const items: InvoiceItem[] = ['Uzum', 'Olma'].map((name) => ({ name, unit: 'кг', quantity: 1, unitPrice: 1, totalPrice: 1 }) as InvoiceItem);
const table = (canEdit: boolean, rows = items) => h(InvoiceItemsTable, {
  viewTab: 'invoice', isPdfMode: false, canEditEffective: canEdit, items: rows, effectiveColumns: DEFAULT_VISIBLE_COLUMNS, visibleColumns: DEFAULT_VISIBLE_COLUMNS,
  columnLabels: DEFAULT_COLUMN_LABELS, columnOrder: DEFAULT_COLUMN_ORDER, customColumns: [], moveColumn: noop, onAddCustomColumn: noop, onRemoveCustomColumn: noop,
  totalColumnLabel: 'Jami', leadingColumnsCount: 1, invoiceCurrency: 'USD', columnsDropdownRef: createRef<HTMLDetailsElement>(), columnsDropdownOpen: false,
  setColumnsDropdownOpen: noop, setVisibleColumnsAndPersist: noop, setColumnLabels: noop, addItem: noop, removeItem: noop, handleItemChange: noop,
  handleCustomFieldChange: noop, handleNameChange: noop, handleNameEnChange: noop, handleGrossWeightChange: noop, handleNetWeightChange: noop,
  applyGrossWeightFormula: noop, applyNetWeightFormula: noop, getGrossWeightDisplayValue: () => '', getNetWeightDisplayValue: () => '', handlePackagesCountChange: noop,
  applyPackagesCountFormula: noop, getPackagesCountDisplayValue: () => '', packagingTypes: [], applyMassNetWeightFormula: noop, goodsInfo: [],
  form: { ...DEFAULT_INVOICE_FORM_STATE, additionalInfo: { tareRules: [{ packageType: 'Коробка', tareWeight: 1 }] } }, setForm: noop,
});

describe('qulflangan invoys (faqat ko‘rish)', () => {
  it('raqam, sana va shartnoma maydonlari haqiqatan yopiq (Tab bilan ham)', async () => {
    await render(header(true));
    expect(editable().length).toBeGreaterThan(2);
    await render(header(false));
    expect(editable()).toEqual([]);
  });

  it("jadval kataklari yopiq, qatorni va tara qoidasini o'chirib bo'lmaydi", async () => {
    await render(table(true));
    expect(editable().length).toBeGreaterThan(5);
    await render(table(false));
    expect(editable()).toEqual([]);
    const active = [...host.querySelectorAll('button')].filter((b) => !isOff(b)).map((b) => b.getAttribute('title') ?? b.textContent);
    expect(active.filter((name) => name !== 'Bu maydon haqida')).toEqual(["Invoysni rasmga olib, xotiraga nusxalash (Ctrl+V bilan qo'yiladi)"]);
    expect(host.textContent).toContain('Коробка');
  });

  it('eslatma maydoni yopiq', async () => {
    const notes = (canEdit: boolean) => h(InvoiceNotes, { viewTab: 'invoice', isPdfMode: false, notes: 'x', setNotes: noop, canEditEffective: canEdit });
    await render(notes(true));
    expect(editable()).toHaveLength(1);
    await render(notes(false));
    expect(editable()).toEqual([]);
  });

  it('nega yopiqligi va nima qilish kerakligi yozilgan', async () => {
    const onReportError = vi.fn();
    await render(h(InvoiceLockedNotice, { onReportError }));
    expect(host.textContent).toContain('Sertifikat');
    await act(async () => host.querySelector('button')!.click());
    expect(onReportError).toHaveBeenCalledTimes(1);
    await render(h(InvoiceLockedNotice, {}));
    expect(host.querySelector('button')).toBeNull();
    expect(host.textContent).toContain("faqat ko'rish");
  });
});

describe('jadval kataklari', () => {
  it("bo'sh PLU katagi kodga o'xshash raqam ko'rsatmaydi", async () => {
    await render(table(true));
    expect(host.querySelector('[aria-label="PLU, 1-qator"]')!.getAttribute('placeholder') ?? '').toBe('');
  });

  it("ro'yxatda yo'q eski birlik o'zi bo'lib ko'rinadi, «кг» bo'lib emas", async () => {
    const unit = (row: number) => host.querySelector<HTMLSelectElement>(`[aria-label="Ед., ${row}-qator"]`)!;
    await render(table(true, ['т', 'шт', 'кг'].map((name) => ({ ...items[0]!, unit: name }))));
    expect([1, 2, 3].map((row) => unit(row).selectedOptions[0]!.text)).toEqual(['т', 'шт', 'кг']);
    // Oddiy birlikli qatorda ro'yxat avvalgidek
    expect([...unit(3).options].map((option) => option.text)).not.toContain('т');
    expect(new Set([...unit(3).options].map((option) => option.text)).size).toBe(unit(3).options.length);
  });

  it("Sozlamalardan o'chirilgan qadoq turi eski invoysda ko'rinib turadi", async () => {
    await render(table(true, [{ ...items[0]!, packageType: 'Мешок' }, { ...items[1]!, packageType: undefined }]));
    const chosen = (row: number) => host.querySelector<HTMLSelectElement>(`[aria-label="Упаковка, ${row}-qator"]`)!.selectedOptions[0]!.text;
    expect(chosen(1)).toBe('Мешок');
    expect(chosen(2)).toBe('— Вид упаковки —');
  });
});

describe('bir qadoq og‘irligi', () => {
  it('har bir son nimaligi yozilgan', async () => {
    await render(table(true, [{ ...items[0]!, packagesCount: 100, grossWeight: 800, netWeight: 750, packageType: 'Ящик' }]));
    expect(host.textContent).toContain('Вес одной упаковки, кг');
    expect(host.textContent).toContain('Uzum: брутто 8, нетто 7,50, тара 0,50 (Ящик)');
  });
});
