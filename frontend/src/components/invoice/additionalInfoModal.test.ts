// @vitest-environment jsdom
import { act, createElement as h, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { controlName, unnamedControls } from '../../test-controls';
import { AdditionalInfoModal } from './AdditionalInfoModal';
import { DEFAULT_INVOICE_FORM_STATE, type Contract, type InvoiceFormData } from './types';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let host: HTMLDivElement;
let form: InvoiceFormData;
const onClose = vi.fn();
beforeEach(() => { host = document.body.appendChild(document.createElement('div')); root = createRoot(host); onClose.mockClear(); });
afterEach(async () => { await act(async () => root.unmount()); host.remove(); });

interface Options { canEdit?: boolean; error?: string | null; initial?: Partial<InvoiceFormData>; terms?: string[]; contract?: Partial<Contract> }
const open = ({ canEdit = true, error = null, initial = {}, terms = [], contract = {} }: Options = {}) => {
  const Harness = () => {
    const [value, setValue] = useState<InvoiceFormData>({ ...DEFAULT_INVOICE_FORM_STATE, ...initial });
    form = value;
    const noop = () => {};
    return h(AdditionalInfoModal, {
      form: value, setForm: setValue, viewTab: 'invoice', canEditEffective: canEdit, selectedContract: contract as Contract, contractDeliveryTerms: terms,
      customFields: [{ id: '1', label: 'Datchik', value: 'A1' }], setCustomFields: noop, specCustomFields: [], setSpecCustomFields: noop,
      packingCustomFields: [{ id: '2', label: 'Seriya', value: 'B2' }], setPackingCustomFields: noop,
      additionalInfoError: error, setAdditionalInfoError: noop, toggleAdditionalInfoVisible: noop, isAdditionalInfoVisible: () => true,
      addDeliveryTermOption: noop, additionalFieldsOrder: [], setAdditionalFieldsOrder: noop, onClose, onShowAddField: noop,
    });
  };
  return act(async () => root.render(h(Harness)));
};
const buttons = (text: string) => [...document.querySelectorAll('button')].filter((b) => b.textContent?.trim() === text);
const type = (el: HTMLInputElement, value: string) => act(async () => {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, value);
  el.dispatchEvent(new Event('input', { bubbles: true }));
});
const isOff = (el: Element) => (el as HTMLInputElement).disabled || el.closest('fieldset[disabled]') !== null;
const describedBy = (el: Element) => document.getElementById(el.getAttribute('aria-describedby') ?? '')?.textContent ?? '';

describe("Qo'shimcha ma'lumotlar oynasi", () => {
  it("bo'sh mashina og'irligi «Примечание» emas, o'z nomi bilan; SMR va CMR bitta hujjat ekani yozilgan", async () => {
    await open();
    expect(document.querySelector('[role="dialog"]')!.getAttribute('aria-label')).toBe("Qo'shimcha ma'lumotlar");
    const names = [...document.querySelectorAll('input')].map(controlName);
    expect(names).toContain("Bo'sh mashina og'irligi, kg:");
    expect(names).toContain('SMR (CMR) №:');
    expect(document.body.textContent).not.toContain('Примечание');
  });

  it("«Saqlash» deb aldamaydi: bitta «Yopish» va invoysni saqlash kerakligi yozilgan", async () => {
    await open();
    expect(buttons('Saqlash')).toHaveLength(0);
    expect(buttons('Yopish')).toHaveLength(1);
    expect(document.body.textContent).toContain('Ctrl+S');
    await act(async () => buttons('Yopish')[0].click());
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("to'ldirilmagan majburiy maydonning xatosi shu maydon yonida, kursor birinchisida", async () => {
    await open({ error: "To'ldiring" });
    const invalid = [...document.querySelectorAll('[aria-invalid="true"]')];
    expect(invalid).toHaveLength(2);
    expect(invalid.every((el) => describedBy(el).length > 0)).toBe(true);
    expect(document.activeElement).toBe(invalid[0]);
    await type(invalid[0] as HTMLInputElement, 'CPT Moskva');
    const left = [...document.querySelectorAll('[aria-invalid="true"]')];
    expect(left).toHaveLength(1);
    expect(left[0].getAttribute('role')).toBe('combobox');
  });

  it('xato bo‘lmasa hech bir maydon qizarmaydi', async () => {
    await open();
    expect(document.querySelectorAll('[aria-invalid="true"]')).toHaveLength(0);
  });

  it("shart yozilganda va tanlanganda qo'lda yozilgan bojxona manzili o'chmaydi", async () => {
    await open({ initial: { customsAddress: "Qo'lda post" } });
    await type(document.querySelector<HTMLInputElement>('input[required]')!, 'CPT');
    expect(form).toMatchObject({ deliveryTerms: 'CPT', customsAddress: "Qo'lda post" });
    await act(async () => root.unmount());
    root = createRoot(host);
    await open({ initial: { customsAddress: "Qo'lda post" }, terms: ['CPT Moskva'], contract: { deliveryTerms: 'CPT Moskva', customsAddress: 'Moskva posti' } as Partial<Contract> });
    await act(async () => buttons('CPT Moskva')[0].click());
    expect(form).toMatchObject({ deliveryTerms: 'CPT Moskva', customsAddress: "Qo'lda post" });
  });

  it("har bir maydon ko'rinib turgan yorlig'i bilan nomlangan, yorliq bosilsa kursor maydonga o'tadi", async () => {
    await open({ terms: ['CPT Moskva'], contract: { deliveryTerms: 'CPT Moskva', customsAddress: 'Moskva posti' } as Partial<Contract> });
    expect(unnamedControls()).toEqual([]);
    const names = [...document.querySelectorAll('input')].map(controlName);
    for (const name of ['Условия поставки:', 'Место там. очистки:', 'Номер автотранспорта:', 'TIR №:', 'SMR (CMR) №:', 'Урожай:', 'Температура:', 'Datchik:', 'Seriya:']) expect(names).toContain(name);
    const label = [...document.querySelectorAll('label')].find((el) => el.textContent?.startsWith('TIR'))!;
    expect(controlName(label.control!)).toBe('TIR №:');
  });

  it("qulflangan invoysda hech narsa o'zgartirilmaydi, lekin izohlar va «Yopish» ishlaydi", async () => {
    await open({ canEdit: false, terms: ['CPT Moskva'], contract: { deliveryTerms: 'CPT Moskva', customsAddress: 'Moskva posti' } as Partial<Contract> });
    const fields = [...document.querySelectorAll('input, select, textarea')];
    expect(fields.length).toBeGreaterThan(10);
    expect(fields.filter((el) => !isOff(el))).toEqual([]);
    const active = [...document.querySelectorAll('button')].filter((b) => !isOff(b)).map((b) => b.getAttribute('title') || b.textContent);
    expect([...new Set(active)].sort()).toEqual(['Bu maydon haqida', 'Yopish']);
  });
});
