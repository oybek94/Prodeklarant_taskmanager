// @vitest-environment jsdom
import { act, createElement as h, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { controlName, unnamedControls } from '../../test-controls';
import { AdditionalInfoModal } from './AdditionalInfoModal';
import { DEFAULT_FIELD_LAYOUT, documentFields, type FieldLayout } from './fieldLayout';
import { DEFAULT_INVOICE_FORM_STATE, type Contract, type CustomField, type InvoiceFormData } from './types';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let host: HTMLDivElement;
let form: InvoiceFormData;
let layout: FieldLayout;
const onClose = vi.fn();
beforeEach(() => { host = document.body.appendChild(document.createElement('div')); root = createRoot(host); onClose.mockClear(); });
afterEach(async () => { await act(async () => root.unmount()); host.remove(); });

interface Options { canEdit?: boolean; error?: string | null; initial?: Partial<InvoiceFormData>; terms?: string[]; contract?: Partial<Contract>; fieldLayout?: FieldLayout }
const customFields: CustomField[] = [{ id: '1', label: 'Datchik', value: 'A1' }];
const packingCustomFields: CustomField[] = [{ id: '2', label: 'Seriya', value: 'B2' }];
const open = ({ canEdit = true, error = null, initial = {}, terms = [], contract = {}, fieldLayout = DEFAULT_FIELD_LAYOUT }: Options = {}) => {
  const Harness = () => {
    const [value, setValue] = useState<InvoiceFormData>({ ...DEFAULT_INVOICE_FORM_STATE, ...initial });
    const [currentLayout, setLayout] = useState(fieldLayout);
    form = value;
    layout = currentLayout;
    const noop = () => {};
    return h(AdditionalInfoModal, {
      form: value, setForm: setValue, viewTab: 'invoice', canEditEffective: canEdit, selectedContract: contract as Contract, contractDeliveryTerms: terms,
      customFields, setCustomFields: noop, specCustomFields: [], setSpecCustomFields: noop,
      packingCustomFields, setPackingCustomFields: noop,
      additionalInfoError: error, setAdditionalInfoError: noop, toggleAdditionalInfoVisible: noop, isAdditionalInfoVisible: () => true,
      addDeliveryTermOption: noop, fieldLayout: currentLayout, setFieldLayout: setLayout, onClose, onShowAddField: noop,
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

describe('Maydonlar joylashuvi', () => {
  const group = (title: string) => [...document.querySelectorAll('[role="group"]')].find((el) => document.getElementById(el.getAttribute('aria-labelledby') ?? '')?.textContent === title)!;
  const top = () => group("Jadval tepasida: ro'yxat");
  const cells = () => group('Jadval ostida: kataklar');
  const rows = (el: Element) => [...el.querySelectorAll('[data-move-field]')].map((b) => b.getAttribute('aria-label')!.split(':')[0]);
  const button = (name: string) => document.querySelector<HTMLButtonElement>(`button[aria-label="${name}"]`)!;
  const press = (name: string) => act(async () => button(name).click());
  /** Hujjatda chiqadigan tartib: oynadagi ro'yxat bilan bir xil bo'lishi kerak */
  const drawn = () => {
    const { top: list, cells: grid } = documentFields({ form, viewTab: 'packing', customFields, packingCustomFields, isVisible: () => true, layout });
    return [list.map((f) => f.label), grid.map((f) => (f.placement === 'row' ? `[${f.label}]` : f.label))];
  };
  const initial = { deliveryTerms: 'CPT', vehicleNumber: '01A', customsAddress: 'Post', shipmentPlace: 'a', destination: 'b', manufacturer: 'c', orderNumber: 'd', gln: 'e', temperature: 'f', harvestYear: '2026' };

  it("standart holatda hech narsa ko'chirilmagan: Урожай va xodim maydonlari pastda", async () => {
    await open({ initial });
    expect(rows(top())).toEqual(['Условия поставки', 'Номер автотранспорта', 'Место там. очистки', 'Место отгрузки груза', 'Место назначения', 'Происхождение товара', 'Производитель', 'Номер заказа', 'Глобальный идентификационный номер GS1 (GLN)', 'Температура']);
    expect(rows(cells())).toEqual(['Урожай', 'Datchik']);
    expect(layout).toEqual(DEFAULT_FIELD_LAYOUT);
  });

  it("«Pastga», «Butun qator» va «Tepaga» tugmalari; kursor ko'chgan maydonda qoladi", async () => {
    await open({ initial });
    await press('Температура: pastga');
    expect(rows(cells())).toEqual(['Урожай', 'Datchik', 'Температура']);
    expect(document.activeElement).toBe(button('Температура: tepaga'));
    await press('Температура: butun qator');
    expect(button('Температура: butun qator').getAttribute('aria-pressed')).toBe('true');
    await press('Урожай: tepaga');
    await press('Номер автотранспорта: pastga');
    await press('Seriya: pastga');
    expect(layout.placement).toEqual({ temperature: 'row', harvestYear: 'top', vehicleNumber: 'cell', 'packing:seriya': 'cell' });
    const [list, grid] = drawn();
    expect(list.at(-1)).toBe('Урожай');
    expect(list).not.toContain('Номер автотранспорта');
    expect(grid).toEqual(['Datchik', '[Температура]', 'Номер автотранспорта', 'Seriya']);
    // Hammasi joyiga qaytsa, belgilangan joy ham qolmaydi
    await press('Температура: tepaga');
    await press('Урожай: pastga');
    await press('Номер автотранспорта: tepaga');
    await press('Seriya: tepaga');
    expect(layout.placement).toEqual({});
  });

  it("sudrab guruh ichida ham, boshqa guruhga ham qo'yiladi", async () => {
    await open({ initial });
    const row = (name: string) => button(name).closest<HTMLElement>('[draggable="true"]')!;
    const drag = async (from: HTMLElement, to: HTMLElement, side: 'before' | 'after') => {
      to.getBoundingClientRect = () => ({ top: 0, height: 40 }) as DOMRect;
      const fire = (el: HTMLElement, type: string) => act(async () => {
        const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientY: side === 'before' ? 5 : 35 });
        Object.defineProperty(event, 'dataTransfer', { value: {} });
        el.dispatchEvent(event);
      });
      await fire(from, 'dragstart');
      await fire(to, 'dragover');
      await fire(to, 'drop');
      await fire(from, 'dragend');
    };
    await drag(row('Номер заказа: pastga'), row('Datchik: tepaga'), 'before');
    expect(rows(cells())).toEqual(['Урожай', 'Номер заказа', 'Datchik']);
    await drag(row('Урожай: tepaga'), row('Datchik: tepaga'), 'after');
    expect(rows(cells())).toEqual(['Номер заказа', 'Datchik', 'Урожай']);
    await drag(row('Datchik: tepaga'), row('Условия поставки: pastga'), 'before');
    expect(rows(top())[0]).toBe('Datchik');
    expect(drawn()[0][0]).toBe('Datchik');
  });

  it("yorliq bo'yicha eslanadi: boshqa invoysda id boshqa bo'lsa ham o'z joyida; eski tartib ham o'qiladi", async () => {
    await open({ initial, fieldLayout: { order: ['custom:yo\u2018q maydon', 'temperature', 'custom:datchik'], placement: { 'custom:datchik': 'top' }, visible: {} } });
    expect(rows(top()).slice(3, 5)).toEqual(['Температура', 'Datchik']);
    await press('Температура: pastga');
    // Shu invoysda yo'q maydonning o'rni ham yo'qolmaydi
    expect(layout.order).toContain('custom:yo\u2018q maydon');
    await act(async () => root.unmount());
    root = createRoot(host);
    await open({ initial, fieldLayout: { order: ['custom_1', 'harvestYear', 'temperature'], placement: {}, visible: {} } });
    expect(rows(cells())).toEqual(['Datchik', 'Урожай']);
    expect(rows(top()).slice(0, 4)).toEqual(['Условия поставки', 'Номер автотранспорта', 'Место там. очистки', 'Температура']);
  });

  it("qulflangan invoysda joylashtirish tugmalari ham, sudrash ham yo'q", async () => {
    await open({ initial, canEdit: false });
    expect(document.querySelectorAll('[data-move-field], [draggable="true"]')).toHaveLength(0);
    expect(top().textContent).toContain('Температура');
  });
});
