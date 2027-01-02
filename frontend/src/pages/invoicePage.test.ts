// @vitest-environment jsdom
import { act, createElement as h } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import toast, { Toaster } from 'react-hot-toast';
import { createMemoryRouter, Route, RouterProvider, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import apiClient from '../lib/api';
import { controlName, unnamedControls } from '../test-controls';
import Invoice from './Invoice';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
vi.mock('../lib/api', () => ({ default: { get: vi.fn(), post: vi.fn(), patch: vi.fn() } }));
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 1, role: 'DEKLARANT', name: 'Xodim' } }) }));
vi.mock('../contexts/SocketContext', () => ({ useSocket: () => null }));
vi.mock('../components/invoice/pdf/pdfFit', () => ({ renderFittedInvoicePdf: async () => new Blob(['pdf']) }));

const item = { name: 'Uzum', unit: 'кг', quantity: 10, packagesCount: 10, packageType: 'Коробка', tnvedCode: '0806', grossWeight: 110, netWeight: 100, unitPrice: 2, totalPrice: 200 };
const invoice = {
  id: 5, taskId: 7, contractId: 3, invoiceNumber: '12', date: '2026-12-20T00:00:00.000Z', currency: 'USD', notes: '', items: [item],
  additionalInfo: { deliveryTerms: 'CPT Moskva', vehicleNumber: '01A123BC', visibleColumns: { index: true, name: true, net: true }, columnLabels: { name: 'Tovar' }, columnOrder: ['name', 'net'] },
};
const contract = { id: 3, contractNumber: 'K-1', contractDate: '2026-01-01', deliveryTerms: 'CPT Moskva', customsAddress: 'Moskva posti', contractCurrency: 'USD', specification: [] };
let stages: { name: string; status: string }[];
let errors: { id: number; createdAt: string }[];
let created: boolean;
/** Serverdagi invoysga qo'shimcha (test o'zgartiradi) */
let saved: Record<string, unknown>;
let packaging: Record<string, unknown>;
/** Shartnomada eslab qolingan maydonlar joylashuvi */
let contractLayout: Record<string, unknown> | null;

let root: Root;
let host: HTMLDivElement;
let router: ReturnType<typeof createMemoryRouter>;

beforeEach(() => {
  vi.useFakeTimers();
  const storage = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (key: string) => storage.get(key) ?? null, setItem: (key: string, value: string) => void storage.set(key, value), removeItem: (key: string) => void storage.delete(key) });
  Element.prototype.checkVisibility ??= () => true;
  window.matchMedia ??= ((query: string) => ({ matches: false, media: query, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia;
  stages = [{ name: 'Invoys', status: 'BOSHLANMAGAN' }]; errors = []; created = true; saved = {}; packaging = { id: 'k', name: 'Коробка' }; contractLayout = null;
  Element.prototype.scrollIntoView ??= () => {};
  vi.mocked(apiClient.get).mockImplementation(async (url: string) => {
    if (url === '/tasks/7/stages') return { data: stages.map((s, i) => ({ id: i + 1, ...s })) };
    if (url === '/region-codes') return { data: [{ id: 1, name: 'Zangiota', internalCode: 'I1', externalCode: 'E1' }] };
    if (url.startsWith('/tasks/7')) return { data: { id: 7, title: 'Vazifa', clientId: 2, client: { id: 2, name: 'Mijoz' }, branch: { id: 1, name: 'Toshkent' }, stages, errors } };
    if (url.startsWith('/contracts/client/')) return { data: [contract] };
    if (url.startsWith('/contracts/3')) return { data: contract };
    if (url.startsWith('/invoices/task/7')) return { data: created ? { ...invoice, ...saved } : null };
    if (url === '/invoices/field-layout') return { data: { layout: contractLayout } };
    if (url.startsWith('/invoices/check-number')) return { data: { available: true } };
    if (url.includes('packaging')) return { data: [packaging] };
    return { data: [] };
  });
  vi.mocked(apiClient.patch).mockReset().mockResolvedValue({ data: {} });
  vi.mocked(apiClient.post).mockReset().mockImplementation(async (url: string, body: unknown) => {
    if (url === '/tasks') return { data: { id: 7, clientId: 2, title: 'Vazifa' } };
    if (url.endsWith('/translations-en')) return { data: { translations: Object.fromEntries(Object.keys((body as { texts: object }).texts).map((key) => [key, 'EN'])) } };
    if (url === '/tasks/7/errors') { errors = [{ id: 1, createdAt: '2026-12-27T10:00:00Z' }]; return { data: {} }; }
    created = true;
    return { data: { ...invoice, ...(body as object), id: 5 } };
  });
  host = document.body.appendChild(document.createElement('div'));
  root = createRoot(host);
});
afterEach(async () => { await act(async () => root.unmount()); host.remove(); vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const wait = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const open = async (entry: string | { pathname: string; state: unknown } = '/invoices/task/7', behind = ['/invoices']) => {
  // App.tsx dagidek: sahifalar data router ichidagi <Routes> da
  const pages = h(Routes, null,
    h(Route, { path: '/invoices', element: h('p', null, "Ro'yxat") }),
    h(Route, { path: '/clients', element: h('p', null, 'Mijozlar') }),
    h(Route, { path: '/invoices/task/:taskId', element: h(Invoice) }),
    h(Route, { path: '/invoices/client/:clientId/contract/:contractId', element: h(Invoice) }));
  router = createMemoryRouter([{ path: '*', element: pages }], { initialEntries: [...behind, entry], initialIndex: behind.length });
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

describe('Yangi varaqda ochilgan invoys', () => {
  // Brauzer tarixida birinchi sahifa: react-router unga idx = 0 yozadi
  beforeEach(() => window.history.replaceState({ idx: 0 }, ''));
  afterEach(() => window.history.replaceState(null, ''));
  const leave = { Orqaga: () => act(async () => document.querySelector<HTMLElement>('[aria-label="Orqaga"]')!.click()), 'Bekor qilish': () => click('Bekor qilish') };

  it.each(['Orqaga', 'Bekor qilish'] as const)("«%s» invoyslar ro'yxatiga olib boradi, saqlanmagan o'zgarishni so'raydi", async (name) => {
    await open(undefined, []);
    await typeNotes('izoh');
    await leave[name]();
    expect(asks()).toBe(true);
    await click('Saqlamay chiqish');
    expect(path()).toBe('/invoices');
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
    await set('.invoice-form td input[aria-label^="Цена"]', '2');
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

/** Serverga ketgan yozuvlar tartibi */
const writes = () => {
  const list = [apiClient.post, apiClient.patch].flatMap((fn) => vi.mocked(fn).mock.calls.map(([url], i) => ({ url, order: vi.mocked(fn).mock.invocationCallOrder[i] })));
  return list.filter(({ url }) => url === '/invoices' || url.includes('/stages/')).sort((a, b) => a.order - b.order).map(({ url }) => url);
};
const net = '[data-nav-row="0"][placeholder^="7150"]';

describe('«Tayyor» tugmasi', () => {
  it('bitta joyda turadi', async () => {
    await open();
    expect([...document.querySelectorAll('button')].filter((b) => b.textContent?.trim() === 'Tayyor')).toHaveLength(1);
  });

  it("o'zgarish bo'lmasa faqat bosqichni yopadi, o'zgarish bo'lsa avval invoysni saqlaydi", async () => {
    await open();
    await click('Tayyor');
    expect(writes()).toEqual(['/tasks/7/stages/1']);
    await act(async () => root.unmount());
    root = createRoot(host);
    vi.mocked(apiClient.patch).mockClear();
    await open();
    await typeNotes('izoh');
    await click('Tayyor');
    expect(writes()).toEqual(['/invoices', '/tasks/7/stages/1']);
  });

  it('invoys saqlanmasa bosqich ham yopilmaydi', async () => {
    await open();
    await setAndLeave(net, '110');
    await click('Tayyor');
    expect(writes()).toEqual([]);
    expect(button('Tayyor')).toBeDefined();
  });

  it("qadoq ogohlantirishi: «Baribir saqlash» bosqichni ham yopadi, «Tuzatish» hech narsa qilmaydi", async () => {
    packaging = { id: 'k', name: 'Коробка', tareMin: 5, tareMax: 6 };
    await open();
    await typeNotes('izoh');
    await click('Tayyor');
    await click('Tuzatish');
    expect(writes()).toEqual([]);
    await click('Tayyor');
    await click('Baribir saqlash');
    expect(writes()).toEqual(['/invoices', '/tasks/7/stages/1']);
  });

  it("qadoq ogohlantirishi: «Saqlash va chiqish» ham oxirigacha bajariladi", async () => {
    packaging = { id: 'k', name: 'Коробка', tareMin: 5, tareMax: 6 };
    await open();
    await typeNotes('izoh');
    await click('Bekor qilish');
    await click('Saqlash va chiqish');
    await click('Baribir saqlash');
    expect(writes()).toEqual(['/invoices']);
    expect(path()).toBe('/invoices');
  });
});

describe('Saqlanmagan o‘zgarishlar panelda', () => {
  const notice = () => [...document.querySelectorAll('[role="status"]')].map((el) => el.textContent).join(' ').trim();
  it("o'zgarishdan keyin chiqadi va ekranga yopishadi, shu yerdan saqlanadi va yo'qoladi", async () => {
    await open();
    const bar = () => button('Saqlash (Ctrl+S)')!.parentElement!;
    expect(notice()).toBe('');
    expect(bar().classList).not.toContain('sticky');
    await typeNotes('izoh');
    expect(bar().textContent).toContain("Saqlanmagan o'zgarishlar");
    expect(bar().classList).toContain('sticky');
    await click('Saqlash (Ctrl+S)');
    expect(writes()).toEqual(['/invoices']);
    expect(notice()).toBe('');
  });

  it("hujjat tugmalari o'chgan bo'lsa, sababi yozilgan", async () => {
    stages = [{ name: 'Invoys', status: 'TAYYOR' }];
    await open();
    await typeNotes('izoh');
    expect(notice()).toContain('Hujjatlar saqlangach ochiladi');
  });
});

describe('Tuman tanlash', () => {
  beforeEach(() => { stages = [{ name: 'Invoys', status: 'TAYYOR' }]; });
  it("ro'yxat ko'p ishlatilgan tumanlar tartibida so'raladi", async () => {
    await open();
    await act(async () => [...document.querySelectorAll('button')].find((b) => b.textContent?.trim().startsWith('Tuman'))!.click());
    await wait(50);
    expect(apiClient.get).toHaveBeenCalledWith('/region-codes', { params: { sort: 'usage' } });
  });
  const choose = async () => {
    await act(async () => [...document.querySelectorAll('button')].find((b) => b.textContent?.trim().startsWith('Tuman'))!.click());
    await wait(50);
    await act(async () => [...document.querySelectorAll<HTMLElement>('[role="dialog"] button')].find((b) => b.textContent?.includes('Zangiota'))!.click());
    await wait(400);
  };
  it('invoys saqlangani aytiladi', async () => {
    const success = vi.spyOn(toast, 'success').mockReturnValue('');
    await open();
    await choose();
    expect(writes()).toEqual(['/invoices']);
    expect(success).toHaveBeenCalledWith('Tuman tanlandi, invoys saqlandi');
  });
  it("saqlanmasa «saqlandi» deyilmaydi", async () => {
    const success = vi.spyOn(toast, 'success').mockReturnValue('');
    vi.spyOn(toast, 'error').mockReturnValue('');
    vi.mocked(apiClient.post).mockRejectedValue(new Error('tarmoq'));
    await open();
    await choose();
    expect(success).not.toHaveBeenCalled();
  });
});

describe('Xato katakka o‘tish', () => {
  const focused = () => document.activeElement as HTMLElement;
  const reason = () => document.getElementById(focused().getAttribute('aria-describedby') ?? '')?.textContent;

  it("birinchi xato katak ochiladi, sababi yonida, tuzatilgach yo'qoladi", async () => {
    saved = { items: [item, { ...item, netWeight: 110 }, { ...item, name: '' }] };
    await open();
    await click('Saqlash (Ctrl+S)');
    expect(apiClient.post).not.toHaveBeenCalled();
    expect(focused().dataset.navRow).toBe('1');
    expect(reason()).toBe('Brutto bilan teng bo‘lmasin');
    await setAndLeave('[data-nav-row="1"][placeholder^="7150"]', '100');
    expect(document.querySelectorAll('[data-nav-row="1"][aria-invalid]')).toHaveLength(0);
    await click('Saqlash (Ctrl+S)');
    expect(reason()).toBe('Nomini kiriting');
  });

  it("raqam bo'sh bo'lsa ham shunday; boshqa varaqda bo'lsa invoys varag'iga o'tadi", async () => {
    await open();
    await set('input[placeholder="Avtomatik"]', '');
    await click('Прайс-лист');
    await click('Saqlash (Ctrl+S)');
    expect(focused().getAttribute('placeholder')).toBe('Avtomatik');
    expect(reason()).toBe('Raqamni kiriting');
  });

  it("ustun yashirilgan bo'lsa, qaysi qator va ustunligi aytiladi", async () => {
    const error = vi.spyOn(toast, 'error').mockReturnValue('');
    saved = { items: [{ ...item, tnvedCode: '' }], additionalInfo: { ...invoice.additionalInfo, visibleColumns: { tnved: false } } };
    await open();
    await click('Saqlash (Ctrl+S)');
    expect(error).toHaveBeenCalledWith(expect.stringMatching(/1-qator.*Kodni kiriting.*Ustunlar/));
  });

  it("chiqish oynasidan saqlansa ham kursor xato katakda qoladi", async () => {
    await open();
    await setAndLeave(net, '110');
    await click('Bekor qilish');
    await click('Saqlash va chiqish');
    expect(asks()).toBe(false);
    expect(reason()).toBe('Brutto bilan teng bo‘lmasin');
  });
});

describe("O'chirish tugmalari", () => {
  const withToaster = async () => {
    await act(async () => root.render(h('div', null, h(RouterProvider, { router }), h(Toaster))));
    await wait(100);
  };

  it("«Урожай» yonidagi «O'chirish» maydonni bo'shatadi va bo'sh holda saqlanadi", async () => {
    saved = { additionalInfo: { ...invoice.additionalInfo, harvestYear: '2026' } };
    await open();
    await click('Tahrirlash');
    const row = [...document.querySelectorAll('[role="dialog"] [role="group"]')].filter((el) => el.textContent?.trim().startsWith('Урожай')).pop()!;
    expect(row.querySelector('input')!.value).toBe('2026');
    await act(async () => row.querySelector<HTMLElement>('[title="O\'chirish"]')!.click());
    expect(row.querySelector('input')!.value).toBe('');
    await click('Yopish');
    await wait(400);
    await click('Saqlash (Ctrl+S)');
    expect(vi.mocked(apiClient.post).mock.calls[0][1]).toMatchObject({ additionalInfo: { harvestYear: '' } });
  });

  it("o'chirilgan ustun «Qaytarish» bilan o'z joyiga, nomi va qiymatlari bilan qaytadi", async () => {
    saved = {
      items: [{ ...item, customFields: { custom_1: 'Лот-7' } }],
      additionalInfo: {
        ...invoice.additionalInfo, visibleColumns: { custom_1: true }, customColumns: ['custom_1'], columnLabels: { custom_1: 'Партия' },
        columnOrder: ['index', 'tnved', 'plu', 'name', 'custom_1', 'unit', 'package', 'quantity', 'shtCount', 'packagesCount', 'gross', 'net', 'unitPrice', 'total', 'actions'],
      },
    };
    await open();
    await withToaster();
    const headers = () => [...document.querySelectorAll('.invoice-form thead th')].map((th) => th.textContent?.trim());
    const before = headers();
    expect(before).toContain('Партия');
    await act(async () => document.querySelector<HTMLElement>('[title="Ustunni o\'chirish"]')!.click());
    await wait(100);
    expect(headers()).not.toContain('Партия');
    expect(document.body.textContent).toContain("«Партия» ustuni o'chirildi");
    await click('Qaytarish');
    expect(headers()).toEqual(before);
    expect(document.querySelector<HTMLInputElement>('[aria-label="Партия, 1-qator"]')!.value).toBe('Лот-7');
  });
});

describe("Brutto o'zgarganda netto", () => {
  const gross = '[aria-label="Брутто, 1-qator"]';
  const net = '[aria-label="Нетто, 1-qator"]';
  const value = (selector: string) => document.querySelector<HTMLInputElement>(selector)!.value;
  const start = async (items: Record<string, unknown>[] = [item]) => {
    saved = { items, additionalInfo: { ...invoice.additionalInfo, columnLabels: {}, visibleColumns: {} } };
    await open();
    await act(async () => root.render(h('div', null, h(RouterProvider, { router }), h(Toaster))));
    await wait(100);
  };

  it("qo'lda yozilgan netto o'chgani aytiladi va «Qaytarish» bilan qaytadi", async () => {
    await start();
    await setAndLeave(gross, '120');
    await wait(100);
    expect(value(net)).toBe('');
    expect(document.body.textContent).toContain("1-qator: netto (100) o'chirildi");
    await click('Qaytarish');
    expect([value(gross), value(net)]).toEqual(['120', '100']);
    await click('Saqlash (Ctrl+S)');
    expect(vi.mocked(apiClient.post).mock.calls[0][1]).toMatchObject({ items: [{ grossWeight: 120, netWeight: 100, totalPrice: 200 }] });
  });

  it("qadoq soni o'zgarganda ham aytiladi; yangi netto yozilsa xabar yopiladi", async () => {
    await start();
    await setAndLeave('[aria-label="Кол-во уп., 1-qator"]', '12');
    await wait(100);
    expect(document.body.textContent).toContain("1-qator: netto (100) o'chirildi");
    await setAndLeave(net, '90');
    await wait(2000);
    expect(button('Qaytarish')).toBeUndefined();
    expect(value(net)).toBe('90');
  });

  it("o'sha son qayta yozilsa netto o'chmaydi, formulali netto esa xabarsiz qayta hisoblanadi", async () => {
    await start();
    await set(gross, '11');
    await setAndLeave(gross, '110');
    expect(value(net)).toBe('100');
    await setAndLeave(net, '*2');
    expect(value(net)).toBe('90');
    await setAndLeave(gross, '130');
    await wait(100);
    expect(value(net)).toBe('110');
    expect(button('Qaytarish')).toBeUndefined();
  });
});

describe('Eslatma paneli', () => {
  it("barmoq bilan ham ko'chiriladi, qayta ochilganda o'sha joyda chiqadi", async () => {
    vi.mocked(apiClient.get).mockImplementation(((get) => async (url: string) => {
      const reply = await get(url) as { data: unknown };
      return url.startsWith('/contracts/client/') ? { data: [{ ...contract, requirements: 'Pechat shart' }] } : url.startsWith('/contracts/3') ? { data: { ...contract, requirements: 'Pechat shart' } } : reply;
    })(vi.mocked(apiClient.get).getMockImplementation()!) as typeof apiClient.get);
    await open();
    const panel = () => document.querySelector<HTMLElement>('[aria-label="Shartnoma eslatmasi"]')!;
    const touch = (type: string, x: number, y: number) => act(async () => {
      const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y });
      panel().querySelector('.requirements-header')!.dispatchEvent(event);
    });
    await touch('pointerdown', 10, 10);
    await touch('pointermove', 210, 310);
    await touch('pointerup', 210, 310);
    expect([panel().style.left, panel().style.top]).toEqual(['200px', '300px']);
    await act(async () => document.querySelector<HTMLElement>('[aria-label="Eslatmani yashirish"]')!.click());
    await wait(500);
    await act(async () => document.querySelector<HTMLElement>('[aria-label="Eslatma"]')!.click());
    expect([panel().style.left, panel().style.top]).toEqual(['200px', '300px']);
  });
});

describe('Jadval ustunlari kengligi', () => {
  const table = () => document.querySelector('.invoice-form table')!;
  /** Kengligi belgilanmagan (qolgan joyni oladigan) ustunlar sarlavhasi */
  const elastic = () => {
    const headers = [...table().querySelectorAll('thead th')].map((th) => th.textContent?.trim());
    const cols = [...table().querySelectorAll<HTMLElement>('colgroup col')];
    expect(cols).toHaveLength(headers.length);
    return headers.filter((_, i) => !cols[i].style.width);
  };

  it.each([
    ['hamma ustun', {}],
    ["yashirilgan, ko'chirilgan va qo'shilgan ustunlar bilan", {
      visibleColumns: { plu: false, custom_1: true }, customColumns: ['custom_1'], columnLabels: { custom_1: 'Партия' },
      columnOrder: ['index', 'name', 'custom_1', 'tnved', 'plu', 'unit', 'package', 'quantity', 'shtCount', 'packagesCount', 'gross', 'net', 'unitPrice', 'total', 'actions'],
    }],
  ])("bo'sh qolgan joyni faqat tovar nomi oladi: %s", async (_case, layout) => {
    saved = { additionalInfo: { ...invoice.additionalInfo, visibleColumns: {}, columnLabels: {}, columnOrder: undefined, ...layout } };
    await open();
    expect(elastic()).toEqual(['Наименование']);
  });

  it("sig'magan tovar nomi sichqoncha ustiga borganda to'liq chiqadi", async () => {
    const name = 'Виноград свежий столовый сорта «Ризамат»';
    saved = { items: [{ ...item, name }, { ...item, name: '' }] };
    await open();
    const cells = [...document.querySelectorAll<HTMLInputElement>('input[placeholder="Наименование товара"]')];
    expect(cells.map((cell) => cell.getAttribute('title'))).toEqual([name, null]);
  });
});

describe('Invoys yuklanmasa', () => {
  const httpError = (status: number) => Object.assign(new Error(`HTTP ${status}`), { isAxiosError: true, response: { status } });
  const offline = () => Object.assign(new Error('Network Error'), { isAxiosError: true });
  /** Shu manzil bilan boshlanadigan so'rov `reply` bilan javob beradi, `restore()` gacha */
  const intercept = (prefix: string, reply: () => Promise<unknown>) => {
    const normal = vi.mocked(apiClient.get).getMockImplementation()!;
    vi.mocked(apiClient.get).mockImplementation((url: string, config) => (url.startsWith(prefix) ? reply() as ReturnType<typeof normal> : normal(url, config)));
    return () => { vi.mocked(apiClient.get).mockImplementation(normal); };
  };
  const form = () => document.querySelector('.invoice-form');
  const alertText = () => document.querySelector('[role="alert"]')?.textContent ?? '';
  const invoiceNumber = () => document.querySelector<HTMLInputElement>('input[placeholder="Avtomatik"]')?.value;

  it.each([
    ['server xatosi', '/invoices/task/7', () => httpError(500)],
    ["internet yo'q", '/invoices/task/7', offline],
    ["vazifa so'rovi yiqildi", '/tasks/7?', offline],
  ])("%s: bo'sh forma o'rniga xabar chiqadi, Ctrl+S hech narsa yozmaydi", async (_case, prefix, error) => {
    intercept(prefix, () => Promise.reject(error()));
    await open();
    expect(form()).toBeNull();
    expect(alertText()).toContain("Invoysni yuklab bo'lmadi");
    await act(async () => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 's', ctrlKey: true, bubbles: true, cancelable: true })); });
    await wait(50);
    expect(apiClient.post).not.toHaveBeenCalled();
  });

  it("«Qayta urinish» saqlangan invoysni ochadi, chiqishda so'ralmaydi", async () => {
    const restore = intercept('/invoices/task/7', () => Promise.reject(httpError(502)));
    await open();
    restore();
    await click('Qayta urinish');
    await wait(3000);
    expect(alertText()).not.toContain("Invoysni yuklab bo'lmadi");
    expect(invoiceNumber()).toBe('12');
    await click('Bekor qilish');
    expect(asks()).toBe(false);
  });

  it("invoys hali yaratilmagan bo'lsa bo'sh forma ochilaveradi", async () => {
    created = false;
    await open();
    expect(form()).not.toBeNull();
    expect(invoiceNumber()).toBe('');
  });

  it("vazifa o'chirilgan bo'lsa qayta urinish taklif qilinmaydi", async () => {
    intercept('/tasks/7?', () => Promise.reject(httpError(404)));
    await open();
    expect(document.body.textContent).toContain('Vazifa topilmadi');
    expect(button('Qayta urinish')).toBeUndefined();
  });

  it("tashlab ketilgan sahifaning javobi yangi invoysni yuklanmasdan ochib yubormaydi", async () => {
    let answerOld = () => {};
    let answerNew = () => {};
    intercept('/invoices/task/7', () => new Promise((resolve) => { answerNew = () => resolve({ data: invoice }); }));
    intercept('/tasks/8', () => new Promise((resolve) => { answerOld = () => resolve({ data: { id: 8, title: 'Boshqa', clientId: 2, stages: [], errors: [] } }); }));
    await open('/invoices/task/8');
    await act(async () => { await router.navigate('/invoices/task/7'); });
    await wait(50);
    await act(async () => answerOld());
    await wait(50);
    expect(form()).toBeNull();
    await act(async () => answerNew());
    await wait(50);
    expect(invoiceNumber()).toBe('12');
  });

  it("tashlab ketilgan sahifaning kechikkan xatosi yangi sahifaga chiqmaydi", async () => {
    let failLate = () => {};
    intercept('/tasks/8', () => new Promise((_, reject) => { failLate = () => reject(httpError(500)); }));
    await open('/invoices/task/8');
    await act(async () => { await router.navigate('/invoices/task/7'); });
    await wait(3000);
    await act(async () => failLate());
    await wait(50);
    expect(alertText()).not.toContain("Invoysni yuklab bo'lmadi");
    expect(invoiceNumber()).toBe('12');
  });
});

describe('Jadvalga son yozish', () => {
  const cell = (column: string) => document.querySelector<HTMLInputElement>(`[data-nav-row="0"][aria-label^="${column}"]`)!;
  const enter = (column: string, value: string) => setAndLeave(`[data-nav-row="0"][aria-label^="${column}"]`, value);
  const reason = (column: string) => document.getElementById(cell(column).getAttribute('aria-describedby') ?? '')?.textContent;
  const NBSP = '\u00a0';
  const NARROW_NBSP = '\u202f';
  beforeEach(() => { saved = { additionalInfo: { ...invoice.additionalInfo, visibleColumns: {}, columnLabels: {} } }; });

  it.each([
    ['Брутто', '12 500', '12500'],
    ['Брутто', `12${NBSP}500`, '12500'],
    ['Брутто', ' 9 440,5 ', '9440.5'],
    ['Нетто', `11${NARROW_NBSP}320`, '11320'],
    ['Кол-во уп.', '1 240', '1240'],
    ['Паллеты', '1 012', '1012'],
  ])("%s: «%s» to'liq son bo'lib qoladi", async (column, typed, expected) => {
    await open();
    await enter(column, typed);
    expect(cell(column).value).toBe(expected);
  });

  it("bo'shliq katakda yozilayotgan paytdayoq ko'rinmaydi", async () => {
    await open();
    await set('[data-nav-row="0"][aria-label^="Брутто"]', '12 500');
    expect(cell('Брутто').value).toBe('12500');
  });

  it("bo'shliqli dona soni ham yoziladi", async () => {
    saved = { ...saved, items: [{ ...item, unit: 'шт.', customFields: { shtCount: '3' } }] };
    await open();
    const sht = document.querySelector<HTMLInputElement>('[data-nav-row="0"][placeholder="0"]')!;
    await set('[data-nav-row="0"][placeholder="0"]', '1 240');
    expect(sht.value).toBe('1240');
  });

  it("bo'shliqli formula ham to'liq son bilan hisoblanadi", async () => {
    await open();
    await enter('Брутто', '= 22 500');
    expect(cell('Брутто').value).toBe('22500');
    await enter('Кол-во уп.', '/ 1 000');
    expect(cell('Кол-во уп.').value).toBe('23');
    await enter('Нетто', '* 1,5');
    expect(cell('Нетто').value).toBe('22466');
  });

  it.each(['1.234,5', '12 кг', '100+50'])("«%s» kesib olinmaydi: eski son qoladi va sababi aytiladi", async (typed) => {
    await open();
    await set('[data-nav-row="0"][aria-label^="Брутто"]', typed);
    expect(cell('Брутто').value).toBe('110');
    expect(reason('Брутто')).toBe('Faqat son: 12500');
    await set('[data-nav-row="0"][aria-label^="Брутто"]', '120');
    expect(cell('Брутто').value).toBe('120');
    expect(reason('Брутто')).toBeUndefined();
  });

  it("telefonda xabar chiqib-ketganda kursor katakda qoladi", async () => {
    window.innerWidth = 400;
    try {
      await open();
      await act(async () => cell('Брутто').focus());
      await set('[data-nav-row="0"][aria-label^="Брутто"]', '12 кг');
      expect(reason('Брутто')).toBe('Faqat son: 12500');
      expect(document.activeElement).toBe(cell('Брутто'));
      await set('[data-nav-row="0"][aria-label^="Брутто"]', '120');
      expect(reason('Брутто')).toBeUndefined();
      expect(document.activeElement).toBe(cell('Брутто'));
    } finally { window.innerWidth = 1024; }
  });
});

describe('Klaviatura va ekran o‘quvchi', () => {
  const cellNames = () => [...document.querySelectorAll('[data-nav-row]')].map(controlName);
  afterEach(() => { window.innerWidth = 1024; });

  it("sahifada nomsiz maydon va tugma yo'q; katak nomida ustun va qator bor", async () => {
    saved = { items: [item, { ...item, unit: 'шт.', customFields: { shtCount: '3' } }], additionalInfo: { ...invoice.additionalInfo, tareRules: [{ packageType: 'Коробка', tareWeight: 1 }] } };
    await open();
    expect(unnamedControls()).toEqual([]);
    expect(cellNames()).toContain('Tovar, 1-qator');
    expect(cellNames()).toContain('Нетто, 2-qator');
    expect(new Set(cellNames()).size).toBe(cellNames().length);
    expect(controlName(document.querySelector('input[placeholder="Avtomatik"]')!)).toBe('Инвойс №:');
    expect(controlName(document.querySelector('input[inputmode="numeric"]')!)).toBe('Invoys sanasi');
  });

  it("telefondagi kartalarda ham", async () => {
    window.innerWidth = 400;
    await open();
    expect(document.querySelector('.invoice-item-card')).not.toBeNull();
    expect(unnamedControls()).toEqual([]);
    expect(cellNames()).toContain('Нетто, 1-qator');
  });
});

describe('Jadval qatorlari va menyular', () => {
  const press = (key: string) => act(async () => { document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })); });
  const names = () => [...document.querySelectorAll<HTMLInputElement>('[aria-label^="Tovar, "]')].map((el) => el.value);

  it("o'chirilgan qator «Qaytarish» bilan joyiga qaytadi; bo'sh qator uchun xabar chiqmaydi", async () => {
    saved = { items: ['Uzum', 'Olma', 'Nok'].map((name) => ({ ...item, name })) };
    await open();
    await act(async () => root.render(h('div', null, h(RouterProvider, { router }), h(Toaster))));
    await wait(100);
    await act(async () => document.querySelector<HTMLElement>('[aria-label="2-qatorni o\'chirish"]')!.click());
    await wait(100);
    expect(names()).toEqual(['Uzum', 'Nok']);
    expect(document.body.textContent).toContain("«Olma» qatori o'chirildi");
    await click('Qaytarish');
    expect(names()).toEqual(['Uzum', 'Olma', 'Nok']);
    await wait(2000);
    expect(button('Qaytarish')).toBeUndefined();

    await click("Yangi qator qo'shish");
    await act(async () => document.querySelector<HTMLElement>('[aria-label="4-qatorni o\'chirish"]')!.click());
    await wait(100);
    expect(names()).toEqual(['Uzum', 'Olma', 'Nok']);
    expect(button('Qaytarish')).toBeUndefined();
  });

  it("qatorni qaytarish xabari invoysdan chiqilganda yo'qoladi", async () => {
    saved = { items: [item, { ...item, name: 'Olma' }] };
    const dismiss = vi.spyOn(toast, 'dismiss');
    await open();
    await act(async () => document.querySelector<HTMLElement>('[aria-label="2-qatorni o\'chirish"]')!.click());
    dismiss.mockClear();
    await act(async () => root.render(null));
    expect(dismiss).toHaveBeenCalledWith('invoice-row-removed');
  });

  it("narx katagida chap strelka raqam ichida yuradi, chetida qo'shni katakka o'tadi; yuqori strelka narxni o'zgartirmaydi", async () => {
    await open();
    const price = [...document.querySelectorAll<HTMLInputElement>('[data-nav-row="0"]')].find((el) => el.value === '2.00')!;
    price.focus();
    price.setSelectionRange(2, 2);
    await press('ArrowLeft');
    expect(document.activeElement).toBe(price);
    price.setSelectionRange(0, 0);
    await press('ArrowLeft');
    expect(document.activeElement).not.toBe(price);
    expect(price.type).toBe('text');
  });

  it('narx vergul bilan ham yoziladi, harf qabul qilinmaydi', async () => {
    await open();
    const price = [...document.querySelectorAll<HTMLInputElement>('[data-nav-row="0"]')].find((el) => el.value === '2.00')!;
    price.id = 'narx';
    await set('#narx', '1,5');
    expect(price.value).toBe('1,5');
    await set('#narx', '1,5a');
    expect(price.value).toBe('1,5');
    // Excel'dan ko'chirilgan son: minglik oralig'i tashlanadi
    await set('#narx', '1\u00a0234,5');
    expect(price.value).toBe('1234,5');
    await set('#narx', '1,5');
    await click('Saqlash (Ctrl+S)');
    expect(vi.mocked(apiClient.post).mock.calls[0][1]).toMatchObject({ items: [{ unitPrice: 1.5, totalPrice: 150 }] });
  });

  it('hujjat menyularida fayl turi yozilgan, rasm tugmasi «Nusxa olish» emas', async () => {
    stages = [{ name: 'Invoys', status: 'TAYYOR' }];
    await open();
    await click('TIR-SMR');
    expect([...document.querySelectorAll('[role="menuitem"]')].map((el) => el.textContent)).toEqual(['SMR (CMR) — Excel', 'SMR (CMR) — Word', 'TIR — Excel']);
    await press('Escape');
    expect(document.querySelector('[role="menu"]')).toBeNull();
    expect(button('Rasmga olish')).toBeDefined();
    expect(button('Nusxa olish')).toBeUndefined();
  });

  it("inglizcha PDF: tarjimani AI qilgani va yuborishdan oldin tekshirish kerakligi aytiladi, ruschasida aytilmaydi", async () => {
    stages = [{ name: 'Invoys', status: 'TAYYOR' }];
    URL.createObjectURL ??= () => ''; URL.revokeObjectURL ??= () => {};
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:x');
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const messages = () => [...success.mock.calls].map(([message]) => String(message));
    const success = vi.spyOn(toast, 'success').mockReturnValue('');
    const menu = async (name: string) => {
      await act(async () => [...document.querySelectorAll<HTMLElement>('[aria-haspopup="menu"]')].find((b) => b.textContent === 'Invoys')!.click());
      await click(name);
      await wait(500);
    };
    await open();
    await menu('Pechatsiz PDF');
    await vi.waitFor(() => expect(messages()).toHaveLength(1));
    expect(messages()[0]).not.toContain('intellekt');
    await menu('Inglizcha invoys (AI)');
    await vi.waitFor(() => expect(messages()).toHaveLength(2));
    expect(messages()[1]).toMatch(/sun'iy intellekt[\s\S]*tekshir/i);
  });

  it("eski standart ustun nomi (invoysda va brauzer xotirasida) qisqasiga almashadi, xodim yozgani qoladi", async () => {
    const headers = () => [...document.querySelectorAll('.invoice-form th')].map((th) => th.textContent?.trim()).filter(Boolean);
    const old = { name: 'Наименование товара', unit: 'Ед. изм.', packagesCount: 'Кол-во упаковки', net: 'Вес' };
    saved = { additionalInfo: { ...invoice.additionalInfo, columnLabels: old, visibleColumns: undefined, columnOrder: undefined } };
    await open();
    const expected = ['Наименование', 'Ед.', 'Кол-во уп.', 'Вес', 'Цена/кг', 'Сумма, USD'];
    expect(headers()).toEqual(expect.arrayContaining(expected));
    expect(headers()).not.toContain('Наименование товара');

    await act(async () => root.unmount());
    root = createRoot(host);
    created = false;
    localStorage.setItem('invoice_column_labels_3', JSON.stringify(old));
    await open({ pathname: '/invoices/client/2/contract/3', state: { newInvoiceTaskForm: { branchId: '1', hasPsr: false } } });
    expect(headers()).toEqual(expect.arrayContaining(expected.filter((label) => !label.startsWith('Цена'))));
  });

  it("Урожай va xodim maydonlari jadval ostidagi kataklarda, tepadagi ro'yxatda takrorlanmaydi", async () => {
    const customFields = [{ id: '1', label: 'Калибр', value: '65-100мм' }, { id: '2', label: 'Квант', value: '4.98' }, { id: '3', label: 'Сорт', value: '' }];
    saved = { additionalInfo: { ...invoice.additionalInfo, harvestYear: '2026', temperature: '+2', customFields, visibleAdditionalInfoFields: { custom_2: false } } };
    await open();
    const cells = document.querySelector('.invoice-goods-info')!;
    expect([...cells.querySelectorAll('dt, dd')].map((el) => el.textContent)).toEqual(['Урожай', '2026', 'Калибр', '65-100мм']);
    expect(document.querySelector('.invoice-sum-words, .items-table-compact')!.compareDocumentPosition(cells) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // Jadval nusxasi (rasm) shu soha ichidan olinadi
    expect(document.querySelector('#invoice-screenshot-area')!.contains(cells)).toBe(true);
    const card = document.querySelector('.invoice-additional-info-card')!.textContent;
    expect(card).toContain('Температура');
    expect(card).not.toMatch(/Урожай|Калибр/);
  });

  it("maydon joyi o'zgartirilsa sahifada darrov ko'rinadi va invoys bilan saqlanadi", async () => {
    saved = { additionalInfo: { ...invoice.additionalInfo, harvestYear: '2026', temperature: '+2' } };
    contractLayout = { fieldPlacement: { harvestYear: 'top' }, additionalFieldsOrder: [] };
    await open();
    const cells = () => [...document.querySelectorAll('.invoice-goods-info dt')].map((el) => el.textContent);
    // Saqlangan invoysga shartnomaniki qo'yilmaydi
    expect(cells()).toEqual(['Урожай']);
    await click('Tahrirlash');
    for (const name of ['Температура: pastga', 'Номер автотранспорта: pastga', 'Урожай: butun qator']) {
      await act(async () => document.querySelector<HTMLElement>(`button[aria-label="${name}"]`)!.click());
    }
    await click('Yopish');
    await wait(400);
    expect(cells()).toEqual(['Урожай', 'Температура', 'Номер автотранспорта']);
    expect(document.querySelector('.invoice-additional-info-card')!.textContent).not.toMatch(/Температура|Номер автотранспорта/);
    expect(document.querySelector('.invoice-goods-info')!.children).toHaveLength(2);
    await click('Bekor qilish');
    await click('Saqlash va chiqish');
    expect(vi.mocked(apiClient.post).mock.calls[0][1]).toMatchObject({
      additionalInfo: { fieldPlacement: { harvestYear: 'row', temperature: 'cell', vehicleNumber: 'cell' } },
    });
  });

  it("yangi invoys shartnomada belgilangan joylashuv bilan ochiladi va bu saqlanmagan o'zgarish emas", async () => {
    contractLayout = { fieldPlacement: { origin: 'row', deliveryTerms: 'cell' }, additionalFieldsOrder: ['origin', 'deliveryTerms'] };
    await open('/invoices/client/2/contract/3');
    expect(vi.mocked(apiClient.get)).toHaveBeenCalledWith('/invoices/field-layout', { params: { contractId: '3' } });
    expect([...document.querySelectorAll('.invoice-goods-info dt')].map((el) => el.textContent)).toEqual(['Происхождение товара', 'Условия поставки']);
    expect(document.querySelector('.invoice-additional-info-card')!.textContent).not.toMatch(/Происхождение|Условия поставки/);
    await click('Bekor qilish');
    expect(asks()).toBe(false);
  });

  it("yashirilgan maydon invoys bilan saqlanadi va shartnomaning yangi invoysida ham yashirin ochiladi", async () => {
    saved = { additionalInfo: { ...invoice.additionalInfo, temperature: '+2', customFields: [{ id: '1', label: 'Калибр', value: '65' }] } };
    await open();
    await click('Tahrirlash');
    for (const label of ['Калибр:', 'Температура:']) {
      const row = [...document.querySelectorAll('[role="dialog"] [draggable="true"]')].find((el) => el.textContent?.includes(label))!;
      await act(async () => row.querySelector<HTMLElement>('button[title="Invoysda yashirish"]')!.click());
    }
    await click('Yopish');
    await wait(400);
    expect(document.querySelector('#invoice-screenshot-area')!.textContent).not.toMatch(/Калибр|Температура/);
    await click('Bekor qilish');
    await click('Saqlash va chiqish');
    const { visibleAdditionalInfoFields } = (vi.mocked(apiClient.post).mock.calls[0][1] as { additionalInfo: { visibleAdditionalInfoFields: Record<string, boolean> } }).additionalInfo;
    expect(visibleAdditionalInfoFields).toEqual({ 'custom:калибр': false, temperature: false });

    await act(async () => root.unmount());
    root = createRoot(host);
    contractLayout = { fieldLayoutAt: '2026-12-29T00:00:00.000Z', visibleAdditionalInfoFields: { origin: false } };
    await open('/invoices/client/2/contract/3');
    const card = document.querySelector('.invoice-additional-info-card')!.textContent;
    expect(card).toContain('Условия поставки');
    expect(card).not.toContain('Происхождение товара');
  });

  it("nusxa: shartnomada belgilanmagan bo'lsa asl invoysning ko'rinishi, belgilangan bo'lsa shartnomaniki", async () => {
    const source = { ...invoice, additionalInfo: { ...invoice.additionalInfo, destination: 'Самара', visibleAdditionalInfoFields: { origin: false } } };
    const get = vi.mocked(apiClient.get).getMockImplementation()!;
    vi.mocked(apiClient.get).mockImplementation(async (url: string, config?: object) => (url === '/invoices/5' ? { data: source } : get(url, config)));
    const copy = { pathname: '/invoices/client/2/contract/3', state: { duplicateInvoiceId: 5 } };
    const card = () => document.querySelector('.invoice-additional-info-card')!.textContent;
    contractLayout = { visibleAdditionalInfoFields: { destination: false } };
    await open(copy);
    expect(card()).not.toContain('Происхождение товара');
    expect(card()).toContain('Место назначения');

    await act(async () => root.unmount());
    root = createRoot(host);
    contractLayout = { fieldLayoutAt: '2026-12-29T00:00:00.000Z', visibleAdditionalInfoFields: { destination: false } };
    await open(copy);
    expect(card()).toContain('Происхождение товара');
    expect(card()).not.toContain('Место назначения');
  });

  it("inglizcha PDF: tarjima qilinmagan matn aytiladi, tarjima xizmati ishlamasa PDF yuklanmaydi", async () => {
    stages = [{ name: 'Invoys', status: 'TAYYOR' }];
    URL.createObjectURL ??= () => ''; URL.revokeObjectURL ??= () => {};
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:x');
    const download = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const failure = vi.spyOn(toast, 'error').mockReturnValue('');
    const english = async () => {
      await act(async () => [...document.querySelectorAll<HTMLElement>('[aria-haspopup="menu"]')].find((b) => b.textContent === 'Invoys')!.click());
      await click('Inglizcha invoys (AI)');
      await wait(500);
    };
    saved = { notes: 'Хрупкий груз' };
    await open();
    // Server tarjima qila olmagan matnni javobga qo'shmaydi
    vi.mocked(apiClient.post).mockImplementationOnce(async (_url, body) => {
      const { notes: _notes, ...rest } = (body as { texts: Record<string, string> }).texts;
      return { data: { translations: rest } };
    });
    await english();
    await vi.waitFor(() => expect(failure).toHaveBeenCalledTimes(1));
    expect(failure.mock.calls[0][0]).toMatch(/ruscha qoldi: «Хрупкий груз»$/);
    expect(download).toHaveBeenCalledTimes(1);

    vi.mocked(apiClient.post).mockRejectedValueOnce(new Error('tarmoq'));
    await english();
    await vi.waitFor(() => expect(failure).toHaveBeenCalledTimes(2));
    expect(download).toHaveBeenCalledTimes(1);
  });

  it('«Ustunlar» oynachasi Escape bilan yopiladi', async () => {
    await open();
    const details = document.querySelector('details')!;
    await act(async () => details.querySelector('summary')!.click());
    expect(details.open).toBe(true);
    await act(async () => details.querySelector<HTMLElement>('input')!.focus());
    await press('Escape');
    expect(details.open).toBe(false);
    expect(document.activeElement).toBe(details.querySelector('summary'));
  });
});

describe('Sertifikat olingan (qulflangan) invoys', () => {
  beforeEach(() => { stages = [{ name: 'Invoys', status: 'TAYYOR' }, { name: 'Sertifikat olib chiqish', status: 'TAYYOR' }]; });
  it("tugmalar nima qilishini aytadi: «Ko'rish» va «Orqaga»", async () => {
    await open();
    expect(button('Tahrirlash')).toBeUndefined();
    expect(button('Bekor qilish')).toBeUndefined();
    await click("Ko'rish");
    expect(document.querySelector('[role="dialog"]')).not.toBeNull();
    await click('Yopish');
    await wait(400);
    await click('Orqaga');
    expect(path()).toBe('/invoices');
  });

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
