// @vitest-environment jsdom
import { act, createElement as h } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { createMemoryRouter, Route, RouterProvider, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import apiClient from '../lib/api';
import Invoice from './Invoice';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
vi.mock('../lib/api', () => ({ default: { get: vi.fn(), post: vi.fn(), patch: vi.fn() } }));
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 1, role: 'DEKLARANT', name: 'Xodim' } }) }));
vi.mock('../contexts/SocketContext', () => ({ useSocket: () => null }));

const item = { name: 'Uzum', unit: 'кг', quantity: 10, packagesCount: 10, packageType: 'Коробка', tnvedCode: '0806', grossWeight: 110, netWeight: 100, unitPrice: 2, totalPrice: 200 };
const invoice = {
  id: 5, taskId: 7, contractId: 3, invoiceNumber: '12', date: '2026-12-20T00:00:00.000Z', currency: 'USD', notes: '', items: [item],
  additionalInfo: { deliveryTerms: 'CPT Moskva', vehicleNumber: '01A123BC', visibleColumns: { index: true, name: true, net: true }, columnLabels: { name: 'Tovar' }, columnOrder: ['name', 'net'] },
};
const contract = { id: 3, contractNumber: 'K-1', contractDate: '2026-01-01', deliveryTerms: 'CPT Moskva', customsAddress: 'Moskva posti', contractCurrency: 'USD', specification: [] };
let stages: { name: string; status: string }[];
let errors: { id: number; createdAt: string }[];
let created: boolean;

let root: Root;
let host: HTMLDivElement;
let router: ReturnType<typeof createMemoryRouter>;

beforeEach(() => {
  vi.useFakeTimers();
  const storage = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (key: string) => storage.get(key) ?? null, setItem: (key: string, value: string) => void storage.set(key, value), removeItem: (key: string) => void storage.delete(key) });
  Element.prototype.checkVisibility ??= () => true;
  window.matchMedia ??= ((query: string) => ({ matches: false, media: query, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia;
  stages = [{ name: 'Invoys', status: 'BOSHLANMAGAN' }]; errors = []; created = true;
  vi.mocked(apiClient.get).mockImplementation(async (url: string) => {
    if (url.startsWith('/tasks/7')) return { data: { id: 7, title: 'Vazifa', clientId: 2, client: { id: 2, name: 'Mijoz' }, branch: { id: 1, name: 'Toshkent' }, stages, errors } };
    if (url.startsWith('/contracts/client/')) return { data: [contract] };
    if (url.startsWith('/contracts/3')) return { data: contract };
    if (url.startsWith('/invoices/task/7')) return { data: created ? invoice : null };
    if (url.startsWith('/invoices/check-number')) return { data: { available: true } };
    if (url.includes('packaging')) return { data: [{ id: 'k', name: 'Коробка' }] };
    return { data: [] };
  });
  vi.mocked(apiClient.patch).mockResolvedValue({ data: {} });
  vi.mocked(apiClient.post).mockReset().mockImplementation(async (url: string, body: unknown) => {
    if (url === '/tasks') return { data: { id: 7, clientId: 2, title: 'Vazifa' } };
    if (url === '/tasks/7/errors') { errors = [{ id: 1, createdAt: '2026-12-27T10:00:00Z' }]; return { data: {} }; }
    created = true;
    return { data: { ...invoice, ...(body as object), id: 5 } };
  });
  host = document.body.appendChild(document.createElement('div'));
  root = createRoot(host);
});
afterEach(async () => { await act(async () => root.unmount()); host.remove(); vi.useRealTimers(); vi.unstubAllGlobals(); });

const wait = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const open = async (entry: string | { pathname: string; state: unknown } = '/invoices/task/7') => {
  // App.tsx dagidek: sahifalar data router ichidagi <Routes> da
  const pages = h(Routes, null,
    h(Route, { path: '/invoices', element: h('p', null, "Ro'yxat") }),
    h(Route, { path: '/clients', element: h('p', null, 'Mijozlar') }),
    h(Route, { path: '/invoices/task/:taskId', element: h(Invoice) }),
    h(Route, { path: '/invoices/client/:clientId/contract/:contractId', element: h(Invoice) }));
  router = createMemoryRouter([{ path: '*', element: pages }], { initialEntries: ['/invoices', entry], initialIndex: 1 });
  await act(async () => root.render(h(RouterProvider, { router })));
  for (let i = 0; i < 8; i++) await wait(1000);
};
const button = (text: string) => [...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === text);
const click = async (text: string) => { await act(async () => button(text)!.click()); await wait(50); };
const set = async (selector: string, value: string) => {
  await act(async () => {
    const el = document.querySelector(selector)!;
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value')!.set!.call(el, value);
    el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
  });
  await wait(50);
};
const typeNotes = (value: string) => set('#invoice-notes', value);
/** Og'irlik kataklari formulani maydondan chiqilganda qo'llaydi */
const setAndLeave = async (selector: string, value: string) => {
  await act(async () => document.querySelector<HTMLElement>(selector)!.focus());
  await set(selector, value);
  await act(async () => document.querySelector<HTMLElement>(selector)!.blur());
};
const asks = () => document.querySelector('[role="alertdialog"]') !== null;
const path = () => router.state.location.pathname;

describe('Invoys sahifasi — chiqish va saqlash', () => {
  it("o'zgarish bo'lmasa so'ramasdan chiqadi", async () => {
    await open();
    expect(document.querySelector<HTMLInputElement>('input[placeholder="Avtomatik"]')!.value).toBe('12');
    await click('Bekor qilish');
    expect(asks()).toBe(false);
    expect(path()).toBe('/invoices');
  });

  it("o'zgarish bo'lsa so'raydi, saqlangandan keyin so'ramaydi", async () => {
    await open();
    await typeNotes('izoh');
    await click('Bekor qilish');
    expect(asks()).toBe(true);
    await click('Qolish');
    expect(path()).toBe('/invoices/task/7');
    await click('Saqlash (Ctrl+S)');
    expect(vi.mocked(apiClient.post).mock.calls[0][1]).toMatchObject({ id: 5, notes: 'izoh' });
    await click('Bekor qilish');
    expect(asks()).toBe(false);
    expect(path()).toBe('/invoices');
  });

  it("faqat PDF shrifti o'zgartirilsa ham saqlanadi", async () => {
    await open();
    await act(async () => document.querySelector<HTMLElement>('[aria-label="PDF shrift o\'lchamlari"]')!.click());
    await set('#pdf-font-itemsTable', '9');
    await click('Yopish');
    await wait(400);
    await click('Bekor qilish');
    await click('Saqlash va chiqish');
    expect(vi.mocked(apiClient.post).mock.calls[0][1]).toMatchObject({ additionalInfo: { pdfFontSizes: { itemsTable: 9 } } });
    expect(path()).toBe('/invoices');
  });

  const fresh = { pathname: '/invoices/client/2/contract/3', state: { newInvoiceTaskForm: { branchId: '1', hasPsr: false } } };
  it("yangi invoys: to'ldirilmagan holda chiqish so'ralmaydi", async () => {
    created = false;
    await open(fresh);
    await click('Bekor qilish');
    expect(asks()).toBe(false);
    expect(path()).toBe('/invoices');
  });

  it("yangi invoys: «Saqlash va chiqish» majburiy maydon bo'sh bo'lsa chiqmaydi, xato maydon yonida", async () => {
    created = false;
    await open(fresh);
    await typeNotes('izoh');
    await act(async () => { await router.navigate('/clients'); });
    await click('Saqlash va chiqish');
    expect(apiClient.post).not.toHaveBeenCalled();
    expect(path()).toBe('/invoices/client/2/contract/3');
    expect(asks()).toBe(false);
    expect(document.activeElement?.getAttribute('role')).toBe('combobox');
    expect(document.activeElement?.getAttribute('aria-invalid')).toBe('true');
  });
});

describe('Yangi invoysni saqlash', () => {
  const fill = async () => {
    created = false;
    await open({ pathname: '/invoices/client/2/contract/3', state: { newInvoiceTaskForm: { branchId: '1', hasPsr: false } } });
    await set('input[placeholder="Avtomatik"]', '12');
    await set('input[placeholder="0810700001"]', '0806');
    await set('[data-nav-row="0"][placeholder="Наименование товара"]', 'Uzum');
    await set('.invoice-form td select:has(option[value="Коробка"])', 'Коробка');
    await setAndLeave('input[placeholder^="7802"]', '110');
    await setAndLeave('input[placeholder^="7150"]', '100');
    await set('.invoice-form td input[type="number"]', '2');
    await click('Saqlash (Ctrl+S)');
    // Avtoraqam yo'q: oyna o'zi ochiladi, kursor o'sha maydonda
    await set('input[role="combobox"]', '01A123BC');
    await click('Yopish');
    await wait(400);
  };
  const saves = () => vi.mocked(apiClient.post).mock.calls.filter(([url]) => url === '/invoices').length;

  it("saqlangach o'z sahifasiga so'ramasdan o'tadi va keyin toza", async () => {
    await fill();
    await click('Saqlash (Ctrl+S)');
    expect(saves()).toBe(1);
    expect(path()).toBe('/invoices/task/7');
    expect(asks()).toBe(false);
    await wait(3000);
    await click('Bekor qilish');
    expect(asks()).toBe(false);
    expect(path()).toBe('/invoices');
  });

  it("«Saqlash va chiqish» invoys sahifasiga emas, tanlangan joyga olib boradi", async () => {
    await fill();
    await act(async () => { await router.navigate('/clients'); });
    await click('Saqlash va chiqish');
    expect(saves()).toBe(1);
    expect(path()).toBe('/clients');
  });
});

describe('Sertifikat olingan (qulflangan) invoys', () => {
  beforeEach(() => { stages = [{ name: 'Invoys', status: 'TAYYOR' }, { name: 'Sertifikat olib chiqish', status: 'TAYYOR' }]; });
  const openFields = () => [...document.querySelectorAll('.invoice-form input, .invoice-form select, .invoice-form textarea')]
    .filter((el) => !(el as HTMLInputElement).disabled && !el.closest('fieldset[disabled]'));

  it("xatolik shu sahifada yoziladi va invoys o'sha zahoti ochiladi", async () => {
    await open();
    expect(openFields()).toEqual([]);
    await click("Xatolik qo'shish");
    expect(path()).toBe('/invoices/task/7');
    await set('#error-modal-2', 'CUSTOMER');
    await set('#error-modal-3', 'Invoys');
    await set('#error-modal-4', '1000');
    await click('Saqlash');
    expect(openFields().length).toBeGreaterThan(5);
    expect(button("Xatolik qo'shish")).toBeUndefined();
    await click('Bekor qilish');
    expect(asks()).toBe(false);
  });
});
