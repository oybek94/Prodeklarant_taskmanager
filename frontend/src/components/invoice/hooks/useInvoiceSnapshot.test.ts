// @vitest-environment jsdom
import { act, createElement as h, useEffect, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_COLUMN_ORDER, DEFAULT_INVOICE_FORM_STATE, DEFAULT_VISIBLE_COLUMNS } from '../types';
import { DEFAULT_FIELD_LAYOUT } from '../fieldLayout';
import { useInvoiceSnapshot } from './useInvoiceSnapshot';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type Result = ReturnType<typeof useInvoiceSnapshot>;
let root: Root;
let host: HTMLDivElement;
interface Probe {
  result: Result;
  setNotes: (value: string) => void;
  setLoading: (value: boolean) => void;
  setHidden: (value: Record<string, boolean>) => void;
}
let probe: Probe;
const setNotes = (value: string) => probe.setNotes(value);
const setLoading = (value: boolean) => probe.setLoading(value);
const setHidden = (value: Record<string, boolean>) => probe.setHidden(value);

function Harness({ editable, report }: { editable: boolean; report: (next: Probe) => void }) {
  const [notes, updateNotes] = useState('');
  const [loading, updateLoading] = useState(true);
  const [additionalInfoVisible, updateHidden] = useState<Record<string, boolean>>({});
  const result = useInvoiceSnapshot({
    form: { ...DEFAULT_INVOICE_FORM_STATE, notes }, items: [], selectedContractId: '', customFields: [], specCustomFields: [], packingCustomFields: [],
    layout: { visibleColumns: DEFAULT_VISIBLE_COLUMNS, columnLabels: {}, columnOrder: DEFAULT_COLUMN_ORDER, fieldLayout: { ...DEFAULT_FIELD_LAYOUT, visible: additionalInfoVisible }, pdfFontSizes: {} },
    loading, editable,
  });
  useEffect(() => report({ result, setNotes: updateNotes, setLoading: updateLoading, setHidden: updateHidden }));
  return h('form', { className: 'invoice-form' }, h('textarea', { value: notes, onChange: (e: React.ChangeEvent<HTMLTextAreaElement>) => updateNotes(e.target.value) }));
}

const render = (editable = true) => act(async () => root.render(h(Harness, { editable, report: (next) => { probe = next; } })));
const wait = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const type = (value: string) => act(async () => {
  const el = host.querySelector('textarea')!;
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(el, value);
  el.dispatchEvent(new Event('input', { bubbles: true }));
});

beforeEach(async () => {
  vi.useFakeTimers();
  host = document.body.appendChild(document.createElement('div'));
  root = createRoot(host);
  await render();
  await act(async () => setLoading(false));
});
afterEach(async () => { await act(async () => root.unmount()); host.remove(); vi.useRealTimers(); });

describe('useInvoiceSnapshot — saqlanmagan o‘zgarish', () => {
  it("sahifa ochilgandan keyingi avtomatik to'ldirish o'zgarish hisoblanmaydi", async () => {
    await wait(1600);
    await act(async () => setNotes('shartnomadan keldi'));
    await wait(100);
    expect(probe.result.isDirty).toBe(false);
  });

  it("sahifa ochilishi bilan yozilgan matn ham o'zgarish hisoblanadi", async () => {
    await type('d');
    await wait(1000);
    await type('darrov yozildi');
    await wait(10_000);
    expect(probe.result.isDirty).toBe(true);
  });

  it("ustun va «ko'z» belgilari ham saqlanmagan o'zgarish, lekin hujjat tugmalarini o'chirmaydi", async () => {
    await wait(8000);
    await act(async () => setHidden({ origin: false }));
    expect(probe.result.isDirty).toBe(true);
    expect(probe.result.templatesDisabled).toBe(false);
    await act(async () => setHidden({ origin: true }));
    expect(probe.result.isDirty).toBe(false);
  });

  it('saqlangandan keyin toza', async () => {
    await wait(8000);
    await type('yangi matn');
    expect(probe.result.templatesDisabled).toBe(true);
    await act(async () => probe.result.setMarkSnapshotAfterSave(true));
    expect(probe.result.isDirty).toBe(false);
    expect(probe.result.templatesDisabled).toBe(false);
  });

  it("qulflangan invoysda (tuman tanlansa ham) hujjat tugmalari o'chib qolmaydi", async () => {
    await wait(8000);
    await render(false);
    await act(async () => setNotes('tuman'));
    expect(probe.result.isDirty).toBe(false);
    expect(probe.result.templatesDisabled).toBe(false);
  });

  it('boshqa invoys yuklansa hisob yangidan boshlanadi', async () => {
    await wait(8000);
    await type('eski invoys');
    await act(async () => { setLoading(true); });
    await act(async () => { setNotes('serverdan kelgan'); setLoading(false); });
    await wait(1600);
    expect(probe.result.isDirty).toBe(false);
  });
});
