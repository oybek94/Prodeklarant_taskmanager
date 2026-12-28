// @vitest-environment jsdom
import { act, createElement as h } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import toast from 'react-hot-toast';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import apiClient from '../lib/api';
import { setConfirmHandler } from '../lib/confirmAction';
import { unnamedControls } from '../test-controls';
import Leads from './Leads';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
vi.mock('../lib/api', () => ({ default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() } }));
let mobile = false;
vi.mock('../utils/useIsMobile', () => ({ useIsMobile: () => mobile }));

const lead = (id: number, over = {}) => ({
  id, companyName: `Firma ${id}`, inn: null, productType: null, phone: '90 123 45 67', contactPerson: 'Aziz Karimov', estimatedExportVolume: '25',
  region: 'Namangan', district: 'Uychi', exportedCountries: 'Rossiya', partners: null, stage: 'COLD', lostReason: null, nextCallAt: null,
  createdAt: '2026-12-01T05:00:00Z', updatedAt: '2026-12-01T05:00:00Z', assignedTo: null, _count: { activities: 0 }, activities: [], ...over,
});
type Params = Record<string, string | number | undefined>;
let rows: ReturnType<typeof lead>[];
let respond: (url: string, params: Params) => unknown;
const requests = (url = '/leads') => vi.mocked(apiClient.get).mock.calls.filter(([u]) => u === url).map(([, config]) => (config?.params ?? {}) as Params);

let root: Root;
let host: HTMLDivElement;
const Where = () => { const { pathname, search } = useLocation(); return h('output', { title: pathname + search }); };
const at = () => document.querySelector('output')!.title;
const settle = (ms = 0) => act(async () => { await new Promise((done) => setTimeout(done, ms)); });
const render = async (entry = '/leads') => {
  host = document.body.appendChild(document.createElement('div'));
  root = createRoot(host);
  await act(async () => root.render(h(MemoryRouter, { initialEntries: [entry] }, h(Leads), h(Where))));
  await settle();
};
beforeEach(() => {
  mobile = false; rows = [lead(1), lead(2)];
  respond = () => ({ data: rows, total: rows.length });
  sessionStorage.clear();
  setConfirmHandler(async () => true);
  vi.mocked(apiClient.get).mockReset().mockImplementation(async (url: string, config?: { params?: unknown }) => {
    if (url === '/workers') return { data: [{ id: 7, name: 'Dilshod', role: 'SELLER' }, { id: 8, name: 'Deklarant', role: 'DEKLARANT' }] };
    const value = respond(url, (config?.params ?? {}) as Params);
    if (value instanceof Error) throw value;
    return { data: value };
  });
  vi.mocked(apiClient.post).mockReset().mockResolvedValue({ data: {} });
});
afterEach(async () => { await act(async () => root.unmount()); host.remove(); setConfirmHandler(null); vi.restoreAllMocks(); });

const button = (name: string | RegExp, scope: ParentNode = document) => {
  const found = [...scope.querySelectorAll('button')].find((b) => {
    const label = b.getAttribute('aria-label') ?? b.textContent!.trim();
    return typeof name === 'string' ? label === name : name.test(label);
  });
  if (!found) throw new Error(`Tugma topilmadi: ${name}`);
  return found;
};
const click = (el: HTMLElement) => act(async () => el.click());
const field = (label: string, scope: ParentNode = document) => {
  const byLabel = [...scope.querySelectorAll('label')].find((l) => l.textContent!.replace('*', '').trim() === label);
  const found = byLabel ? document.getElementById(byLabel.htmlFor) : scope.querySelector(`[aria-label="${label}"]`);
  if (!found) throw new Error(`Maydon topilmadi: ${label}`);
  return found as HTMLInputElement;
};
const type = (el: HTMLInputElement | HTMLSelectElement, value: string) => act(async () => {
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value')!.set!.call(el, value);
  el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }));
});
const dialog = () => document.querySelector('[role="dialog"]')!;

describe('kompyuterdagi ro‘yxatdan ham qo‘ng‘iroq qilish mumkin', () => {
  it('raqam bosiladi, mas‘ul shaxs firma nomi ostida', async () => {
    await render();
    const call = document.querySelector<HTMLAnchorElement>('a[href="tel:+998901234567"]')!;
    expect(call.textContent).toBe('90 123 45 67');
    expect(document.querySelector('tbody tr')!.textContent).toContain('Aziz Karimov');
  });

  it('hamma katakcha, maydon va tugmaning nomi bor', async () => {
    await render();
    expect(unnamedControls()).toEqual([]);
    expect(field('Tanlash: Firma 1').type).toBe('checkbox');
  });
});

describe('CRM voronkasidan o‘tish', () => {
  it('havoladagi bosqich ochiladi, oldingi filtrlar aralashmaydi, manzil tozalanadi', async () => {
    sessionStorage.setItem('leads_stage', 'COLD');
    sessionStorage.setItem('leads_search', 'eski qidiruv');
    sessionStorage.setItem('leads_page', '4');
    await render('/leads?stage=MEETING');
    expect(requests().at(-1)).toMatchObject({ stage: 'MEETING', page: 1 });
    expect(requests().every((params) => params.search === undefined)).toBe(true);
    expect(at()).toBe('/leads');
  });

  it('notanish bosqich e‘tiborga olinmaydi', async () => {
    await render('/leads?stage=YOQ');
    expect(requests().at(-1)!.stage).toBeUndefined();
  });
});

describe('yangi lid oynasi', () => {
  const open = async () => { await render(); await click(button('Yangi lid')); };

  it('telefon va mas‘ul shaxs yuboriladi', async () => {
    await open();
    await type(field('Firma nomi', dialog()), 'Iqbol Trade');
    await type(field('Telefon', dialog()), '+998 90 123 45 67');
    await type(field("Mas'ul shaxs", dialog()), 'Aziz');
    await type(field('Viloyat', dialog()), "Farg'ona");
    await click(button("Lid qo'shish"));
    expect(apiClient.post).toHaveBeenCalledWith('/leads', expect.objectContaining({ companyName: 'Iqbol Trade', phone: '+998 90 123 45 67', contactPerson: 'Aziz', region: "Farg'ona" }));
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });

  it('firma nomi bo‘sh: xato maydon ostida, fokus o‘sha yerda, so‘rov ketmaydi', async () => {
    const error = vi.spyOn(toast, 'error');
    await open();
    await click(button("Lid qo'shish"));
    const name = field('Firma nomi', dialog());
    expect(name.getAttribute('aria-invalid')).toBe('true');
    expect(document.getElementById(name.getAttribute('aria-describedby')!)!.textContent).toBe('Firma nomini yozing');
    expect(document.activeElement).toBe(name);
    expect(apiClient.post).not.toHaveBeenCalled();
    expect(error).not.toHaveBeenCalled();
  });

  it('hajm maydoni faqat son qabul qiladi, birligi yozilgan', async () => {
    await open();
    expect(field('Taxminiy hajmi, tonna', dialog()).type).toBe('number');
    expect(unnamedControls(dialog())).toEqual([]);
  });
});
