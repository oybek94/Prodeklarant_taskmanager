// @vitest-environment jsdom
import { act, createElement as h } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import toast from 'react-hot-toast';
import { RouterProvider, createMemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Invoice } from '../components/invoices/types';
import apiClient from '../lib/api';
import { controlName, unnamedControls } from '../test-controls';
import Invoices from './Invoices';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
vi.mock('../lib/api', () => ({ default: { get: vi.fn(), post: vi.fn(), delete: vi.fn() } }));
let user: { id: number; name: string; role: string; branchId?: number | null };
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ user }) }));
vi.mock('react-hot-toast', () => ({ default: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }));
const sound = vi.hoisted(() => vi.fn());
vi.mock('../utils/sound', () => ({ playNotificationSound: sound, playSuccessSound: vi.fn() }));
const socket = vi.hoisted(() => {
  const handlers = new Map<string, (data: unknown) => void>();
  return { handlers, on: (name: string, fn: (data: unknown) => void) => { handlers.set(name, fn); }, off: (name: string) => { handlers.delete(name); } };
});
vi.mock('../contexts/SocketContext', () => ({ useSocket: () => socket }));

const TOTAL = 60;
const invoice = (id: number, status = 'JARAYONDA'): Invoice => ({
  id, taskId: 1000 + id, clientId: 5, invoiceNumber: String(id), date: '2027-01-02', currency: 'USD', totalAmount: 100,
  client: { id: 5, name: 'Alfa' }, task: { id: 1000 + id, title: `T-${id}`, status, stages: [{ name: 'Invoys', status: 'TAYYOR' }, { name: 'ST', status: 'BOSHLANMAGAN' }] },
});
const STATS = { all: TOTAL, new: 0, run: 40, done: 20, err: 0, monthTotal: 5, weekDone: 1 };

let fail = false;
/** Javobi qo'lda beriladigan so'rovlar: kalit — so'rovdagi holat tabi */
let held: Map<string, () => void>;
let holdStatus: string[];
let failUrl: RegExp | null;
let holdUrl: RegExp | null;
let empty: boolean;
/** Birinchi qatorning maxsus maydonlari */
let firstRow: Partial<Invoice> | null;
const scrollIntoView = vi.fn();
let root: Root;
let host: HTMLDivElement;
let router: ReturnType<typeof createMemoryRouter>;

const listRespond = (url: string) => {
  const q = new URL(url, 'http://x').searchParams;
  const page = Number(q.get('page') ?? 1);
  const done = q.get('status') === 'done';
  const total = done ? 20 : TOTAL;
  const invoices = page > total / 20 ? [] : Array.from({ length: 20 }, (_, i) => invoice((done ? 500 : 0) + (page - 1) * 20 + i + 1, done ? 'YAKUNLANDI' : 'JARAYONDA'));
  if (empty) return { invoices: [], stats: { ...STATS, all: 0 }, pagination: { page, limit: 20, total: 0, totalPages: 0 } };
  if (firstRow) Object.assign(invoices[0], firstRow);
  return { invoices, stats: STATS, pagination: { page, limit: 20, total, totalPages: total / 20 } };
};
const CLIENTS = [{ id: 5, name: 'Alfa' }, { id: 6, name: 'Beta' }];
const CONTRACTS: Record<string, { id: number; contractNumber: string; contractDate: string; sellerName: string; buyerName: string }[]> = {
  5: [{ id: 51, contractNumber: 'ALFA-1', contractDate: '2026-01-01', sellerName: 'A', buyerName: 'B' }, { id: 52, contractNumber: 'ALFA-2', contractDate: '2026-01-01', sellerName: 'A', buyerName: 'B' }],
  6: [{ id: 61, contractNumber: 'BETA-1', contractDate: '2026-01-01', sellerName: 'A', buyerName: 'B' }, { id: 62, contractNumber: 'BETA-2', contractDate: '2026-01-01', sellerName: 'A', buyerName: 'B' }],
};
const respond = async (url: string) => {
  if (failUrl?.test(url)) throw Object.assign(new Error('x'), { name: 'AxiosError', response: { data: {} } });
  if (holdUrl?.test(url)) await new Promise<void>((resolve) => held.set(url, resolve));
  if (url.startsWith('/clients')) return { data: CLIENTS };
  if (url === '/branches') return { data: [{ id: 1, name: 'Toshkent' }, { id: 2, name: 'Oltiariq' }] };
  const contracts = /^\/contracts\/client\/(\d+)/.exec(url);
  if (contracts) return { data: CONTRACTS[contracts[1]] };
  const one = /^\/invoices\/(\d+)$/.exec(url);
  if (one) return { data: { clientId: 5, contractId: 51 } };
  if (url.startsWith('/invoices/report')) return { data: { rows: [], total: 0, limit: 2000 } };
  if (!url.startsWith('/invoices?')) return { data: [] };
  if (fail) throw Object.assign(new Error('x'), { name: 'AxiosError', response: { data: { error: 'Serverda xatolik yuz berdi' } } });
  const status = new URL(url, 'http://x').searchParams.get('status') ?? '';
  if (holdStatus.includes(status)) await new Promise<void>((resolve) => held.set(status, resolve));
  return { data: listRespond(url) };
};
const later = (ms = 1000) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const mount = async () => {
  host = document.body.appendChild(document.createElement('div'));
  root = createRoot(host);
  router = createMemoryRouter([{ path: '/invoices', element: h(Invoices) }, { path: '/invoices/task/:id', element: h('p', null, 'Bitta invoys') }], { initialEntries: ['/invoices'] });
  await act(async () => root.render(h(RouterProvider, { router })));
  await later();
};
const setWidth = (width: number) => vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(width);
beforeEach(() => {
  vi.useFakeTimers();
  window.innerWidth = 1440;
  setWidth(1268);
  fail = false;
  held = new Map();
  holdStatus = [];
  failUrl = null;
  holdUrl = null;
  empty = false;
  firstRow = null;
  user = { id: 1, name: 'Xodim', role: 'ADMIN', branchId: null };
  vi.mocked(toast).mockReset();
  sound.mockReset();
  scrollIntoView.mockReset();
  HTMLElement.prototype.scrollIntoView = scrollIntoView;
  sessionStorage.clear();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.mocked(apiClient.get).mockReset().mockImplementation(((url: string) => respond(url)) as typeof apiClient.get);
});
afterEach(async () => { await act(async () => root.unmount()); host.remove(); vi.useRealTimers(); vi.restoreAllMocks(); });

const buttons = () => [...document.querySelectorAll<HTMLButtonElement>('button')];
const click = (name: string | RegExp) => act(async () => {
  const found = buttons().find((b) => (typeof name === 'string' ? controlName(b) === name : name.test(controlName(b))));
  if (!found) throw new Error(`Topilmadi: ${name}. Bor: ${buttons().map(controlName).join(' | ')}`);
  found.click();
});
const text = () => document.body.textContent!.replace(/\s+/g, ' ');
const numbers = () => [...document.querySelectorAll('a[href^="/invoices/task/"]')].map((a) => a.textContent);
const currentPage = () => document.querySelector('[aria-current="page"]')?.textContent;

describe("ro'yxat yuklanmasa", () => {
  it("«invoys yo'q» demaydi: xatoni aytadi va qayta urinish mumkin", async () => {
    fail = true;
    await mount();
    expect(text()).toContain("Invoyslar ro'yxatini yuklab bo'lmadi");
    expect(text()).not.toContain("Hozircha invoys yo'q");
    fail = false;
    await click('Qayta urinish');
    await later();
    expect(numbers()).toHaveLength(20);
    expect(document.querySelector('[role="alert"]')).toBeNull();
  });

  it("keyingi sahifa ochilmasa, qayta urinish o'sha sahifani ochadi", async () => {
    await mount();
    await click('2');
    await later();
    fail = true;
    await click('3');
    await later();
    expect(numbers()).toHaveLength(0);
    fail = false;
    await click('Qayta urinish');
    await later();
    expect(numbers()[0]).toBe('#41');
  });

  it("fonda yangilash o'xshamasa, ekrandagi ro'yxat joyida qoladi va eskirgani aytiladi", async () => {
    await mount();
    fail = true;
    await act(async () => socket.handlers.get('task:errorUpdated')!({ taskId: 1 }));
    await later();
    expect(numbers()).toHaveLength(20);
    expect(text()).toContain("Ro'yxat yangilanmadi");
  });
});

it("tablar tez almashtirilsa, kech kelgan eski javob yangi tabni bosib ketmaydi", async () => {
  await mount();
  holdStatus = ['run'];
  await click(/^Jarayonda/);
  await later(500);
  await click(/^Yakunlandi/);
  await later();
  expect(numbers()[0]).toBe('#501');
  await act(async () => held.get('run')!());
  await later();
  expect(numbers()[0]).toBe('#501');
});

it("qidiruvda server topgan invoyslarning hammasi ko'rinadi", async () => {
  sessionStorage.setItem('invoices_searchQuery', "serverga ma'lum so'z");
  await mount();
  expect(numbers()).toHaveLength(20);
});

it("invoysdan «Orqaga» qaytilganda o'sha sahifa ochiladi", async () => {
  await mount();
  await click('2');
  await later();
  await click('3');
  await later();
  await act(async () => { await router.navigate('/invoices/task/1041'); });
  await act(async () => { await router.navigate(-1); });
  await later();
  expect(currentPage()).toBe('3');
  expect(numbers()[0]).toBe('#41');
});

it("eslab qolingan sahifa endi yo'q bo'lsa, oxirgi mavjud sahifa ochiladi", async () => {
  sessionStorage.setItem('invoices_currentPage', '3');
  sessionStorage.setItem('invoices_statusTab', 'done');
  await mount();
  await later();
  expect(numbers()[0]).toBe('#501');
  expect(text()).not.toContain('Natija topilmadi');
});

it("holat tabi almashsa birinchi sahifadan boshlanadi", async () => {
  await mount();
  await click('2');
  await later();
  await click(/^Jarayonda/);
  await later();
  expect(currentPage()).toBe('1');
});

it("hisobot tanlangan holat tabi bo'yicha olinadi", async () => {
  await mount();
  await click(/^Yakunlandi/);
  await later();
  await click('Hisobot');
  const report = vi.mocked(apiClient.get).mock.calls.map(([url]) => url).find((url) => url.startsWith('/invoices/report'))!;
  expect(new URL(report, 'http://x').searchParams.get('status')).toBe('done');
});

describe('tor joyda hech narsa chetga chiqib ketmaydi', () => {
  it("planshetda jadval o'rniga kartalar: holat, bosqich va amallar ko'rinadi", async () => {
    setWidth(675);
    await mount();
    expect(document.querySelector('table')).toBeNull();
    expect(numbers()).toHaveLength(20);
    expect(text()).toContain('1 / 2 bosqich');
    expect(buttons().filter((b) => controlName(b) === 'Jarayonda')).toHaveLength(20);
    expect(unnamedControls()).toEqual([]);
  });

  it("noutbukda holat bosqich ustuniga ko'chadi, har qatorda bitta holat tugmasi qoladi", async () => {
    setWidth(1108);
    await mount();
    const heads = [...document.querySelectorAll('th')].map((th) => th.textContent);
    expect(heads).not.toContain('Holat');
    expect(buttons().filter((b) => controlName(b) === 'Jarayonda')).toHaveLength(20);
    expect(unnamedControls()).toEqual([]);
  });
});

const listUrls = () => vi.mocked(apiClient.get).mock.calls.map(([url]) => url).filter((url) => url.startsWith('/invoices?'));
const lastParams = () => new URL(listUrls().at(-1)!, 'http://x').searchParams;
const field = (name: string) => [...document.querySelectorAll<HTMLInputElement>('input:not([type="date"]), select, textarea')].find((el) => controlName(el).replace(/ \*$/, '') === name);
const type = (name: string, value: string) => act(async () => {
  const el = field(name)!;
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value')!.set!.call(el, value);
  el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
});
const press = (key: string) => act(async () => { document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })); });
const dialog = () => document.querySelector('[role="dialog"], [role="alertdialog"]');

describe('xatolar va holat tablari', () => {
  const withErrors = (): Partial<Invoice> => ({ task: { ...invoice(1).task!, _count: { errors: 2 }, errors: [{ stageName: 'ST' }, { stageName: 'Fito' }] } });

  it.each([1268, 1108, 675])("xato soni va bosqichi yozuv bilan aytiladi, faqat rang bilan emas (%i px)", async (width) => {
    setWidth(width);
    firstRow = withErrors();
    await mount();
    expect(text()).toContain('2 ta xato');
    expect(text()).toContain('ST, Fito');
  });

  it("«Boshlanmagan» tabi bor, sonlar sahifada bir marta yoziladi", async () => {
    await mount();
    await click(/^Boshlanmagan/);
    await later();
    expect(lastParams().get('status')).toBe('new');
    expect(text()).not.toContain('Jami invoys');
    expect(text()).toContain('Shu oy 5 ta yangi · 7 kunda 1 ta yakunlandi');
  });
});

describe('yuklanish', () => {
  it("sahifa va tab bosilishi bilan so'rov ketadi, qidiruv esa yozib bo'lishni kutadi", async () => {
    await mount();
    await click('2');
    await later(20);
    expect(lastParams().get('page')).toBe('2');
    const before = listUrls().length;
    await type('Qidirish', 'al');
    await later(100);
    await type('Qidirish', 'alfa');
    await later(100);
    expect(listUrls()).toHaveLength(before);
    await later(400);
    expect(listUrls()).toHaveLength(before + 1);
    expect(lastParams().get('search')).toBe('alfa');
  });

  it("kutilayotganda eski qatorlar xiralashadi va «Yuklanmoqda» deyiladi", async () => {
    await mount();
    expect(document.querySelector('[aria-busy="true"]')).toBeNull();
    holdStatus = ['run'];
    await click(/^Jarayonda/);
    await later(50);
    expect(document.querySelector('[aria-busy="true"]')).not.toBeNull();
    expect(document.querySelector('[role="status"]')!.textContent).toBe('Yuklanmoqda…');
    await act(async () => held.get('run')!());
    await later();
    expect(document.querySelector('[aria-busy="true"]')).toBeNull();
  });

  it("sahifa almashganda ro'yxat boshidan ko'rinadi", async () => {
    await mount();
    expect(scrollIntoView).not.toHaveBeenCalled();
    await click('Keyingi sahifa');
    expect(scrollIntoView).toHaveBeenCalledOnce();
  });
});

describe('filtrlar', () => {
  it("mijoz yozib qidiriladi, Esc yopadi, hisobot tugmasi filtrning asosiy amali emas", async () => {
    await mount();
    await click('Filtrlar');
    expect(field('Mijoz')!.getAttribute('role')).toBe('combobox');
    expect(numbers()).toHaveLength(20);
    expect(unnamedControls()).toEqual([]);
    expect(buttons().some((b) => controlName(b).startsWith('Hisobot olish'))).toBe(false);
    await act(async () => field('Filial')!.focus());
    await press('Escape');
    expect(field('Filial')).toBeUndefined();
  });

  it("telefonda filtr oynasi ham Esc bilan yopiladi", async () => {
    window.innerWidth = 390;
    await mount();
    await click('Filtrlar');
    expect(dialog()).not.toBeNull();
    await press('Escape');
    await later();
    expect(dialog()).toBeNull();
  });

  it("yoqilgan filtrlar ko'rinib turadi va bittalab olinadi", async () => {
    sessionStorage.setItem('invoices_filters', JSON.stringify({ branchId: '2', clientId: '6', startDate: '2026-10-01', endDate: '2026-10-31' }));
    await mount();
    expect(text()).toContain('Filial: Oltiariq');
    expect(text()).toContain('Mijoz: Beta');
    expect(text()).toContain('01.10.2026 – 31.10.2026');
    await click('Olib tashlash: Filial: Oltiariq');
    await later();
    expect(lastParams().get('branchId')).toBeNull();
    expect(lastParams().get('clientId')).toBe('6');
    await click('Hammasini tozalash');
    await later();
    expect(lastParams().get('clientId')).toBeNull();
  });

  it("hech narsa topilmasa, filtr va qidiruv shu yerdan tozalanadi", async () => {
    sessionStorage.setItem('invoices_searchQuery', 'zzz');
    empty = true;
    await mount();
    expect(text()).toContain('Natija topilmadi');
    empty = false;
    await click('Qidiruv va filtrlarni tozalash');
    await later();
    expect(numbers()).toHaveLength(20);
    expect(lastParams().get('search')).toBeNull();
  });

  it("teskari sana oralig'i aytiladi", async () => {
    sessionStorage.setItem('invoices_filters', JSON.stringify({ branchId: '', clientId: '', startDate: '2026-12-01', endDate: '2026-11-01' }));
    empty = true;
    await mount();
    expect(text()).toContain("Sana oralig'i teskari");
    await click(/^Filtrlar/);
    expect(field('Sanagacha')!.getAttribute('aria-invalid')).toBe('true');
  });

  it("filialga biriktirilgan xodimga ishlamaydigan «Filial» filtri ko'rsatilmaydi", async () => {
    user = { id: 3, name: 'Xodim', role: 'DEKLARANT', branchId: 1 };
    sessionStorage.setItem('invoices_filters', JSON.stringify({ branchId: '2', clientId: '', startDate: '', endDate: '' }));
    await mount();
    expect(lastParams().get('branchId')).toBeNull();
    expect(text()).not.toContain('Filial: Oltiariq');
    await click('Filtrlar');
    expect(field('Filial')).toBeUndefined();
    expect(field('Mijoz')).toBeDefined();
  });

  it("hisobot ustunlari alohida oynada tanlanadi", async () => {
    await mount();
    await click('Filtrlar');
    await click('Hisobot ustunlarini tanlash');
    expect(dialog()!.textContent).toContain('60 ta invoys');
    expect(unnamedControls()).toEqual([]);
  });
});

describe('oynalar', () => {
  it("o'chirishda qaysi mijozniki va yana nima o'chishi aytiladi", async () => {
    firstRow = { task: { ...invoice(1).task!, status: 'BOSHLANMAGAN', stages: [{ name: 'Invoys', status: 'BOSHLANMAGAN' }] } };
    await mount();
    await click("O'chirish");
    expect(dialog()!.textContent).toContain('Alfa');
    expect(dialog()!.textContent).toContain('02.01.2027');
    expect(dialog()!.textContent).toContain('jarayon ham');
  });

  it("shartnomalar yuklanmasa «shartnoma yo'q» demaydi, qayta urinish mumkin", async () => {
    failUrl = /^\/contracts\//;
    await mount();
    await click('Yangi invoys');
    await click(/Beta/);
    await later();
    expect(dialog()!.textContent).toContain("Shartnomalarni yuklab bo'lmadi");
    expect(dialog()!.textContent).not.toContain("shartnoma yo'q");
    failUrl = null;
    await click('Qayta urinish: shartnomalar');
    await later();
    expect(dialog()!.textContent).toContain('BETA-1');
  });

  it('mijozlar va filiallar yuklanmasa ham aytiladi', async () => {
    failUrl = /^\/(clients|branches)/;
    await mount();
    await click('Yangi invoys');
    expect(dialog()!.textContent).toContain("Mijozlarni yuklab bo'lmadi");
    expect(dialog()!.textContent).toContain("Filiallarni yuklab bo'lmadi");
    failUrl = null;
    await click('Qayta urinish: mijozlar');
    await click('Qayta urinish: filiallar');
    await later();
    expect(dialog()!.textContent).toContain('Beta');
    expect(dialog()!.textContent).toContain('Oltiariq');
  });

  it("mijoz tez almashtirilsa, oldingi mijozning shartnomalari chiqmaydi", async () => {
    await mount();
    await click('Yangi invoys');
    holdUrl = /client\/5/;
    await click(/Alfa.*$/);
    await click("O'zgartirish");
    await click(/Beta/);
    await later();
    await act(async () => [...held.values()].forEach((release) => release()));
    await later();
    expect(dialog()!.textContent).toContain('BETA-1');
    expect(dialog()!.textContent).not.toContain('ALFA-1');
  });

  it.each([1440, 390])('nusxada qaysi invoysdan olinayotgani yoziladi (%i px)', async (width) => {
    window.innerWidth = width;
    await mount();
    await click('Nusxasidan yangi invoys');
    await later();
    expect(dialog()!.textContent).toContain('Nusxadan yangi invoys');
    expect(dialog()!.textContent).toContain('№1 invoysdan nusxa olinadi');
  });
});

describe('hamkasblar haqidagi xabar', () => {
  const event = (name: string, data: object) => act(async () => socket.handlers.get(name)!(data));
  const shown = () => vi.mocked(toast).mock.calls.map(([message]) => message);
  const stage = (status: string, over = {}) => ({ taskId: 9136, stage: { name: 'ST', status }, updatedBy: 'Ali', actorId: 7, invoiceNumber: '136', clientName: 'Beta', ...over });

  it("kim, nima va qaysi invoys ekani oddiy so'z bilan", async () => {
    await mount();
    await event('task:stageUpdated', stage('TAYYOR'));
    await event('task:stageUpdated', stage('BOSHLANMAGAN'));
    await event('invoice:saved', { taskId: 9136, isNew: false, savedBy: 'Ali', actorId: 7, invoiceNumber: '136', clientName: 'Beta' });
    expect(shown()).toEqual([
      'Ali «ST» bosqichini tayyor qildi · №136, Beta',
      'Ali «ST» bosqichini qaytardi · №136, Beta',
      'Ali invoysni saqladi · №136, Beta',
    ]);
  });

  it("ovoz faqat bosqich tayyor bo'lganda va yangi ish kelganda chiqadi", async () => {
    await mount();
    await event('invoice:saved', { taskId: 9136, isNew: false, savedBy: 'Ali', actorId: 7, invoiceNumber: '136', clientName: 'Beta' });
    await event('task:errorUpdated', { taskId: 9136 });
    await event('task:stageUpdated', stage('BOSHLANMAGAN'));
    expect(sound).not.toHaveBeenCalled();
    await event('task:stageUpdated', stage('TAYYOR'));
    await event('invoice:saved', { taskId: 9137, isNew: true, savedBy: 'Ali', actorId: 7, invoiceNumber: '137', clientName: 'Beta' });
    expect(sound).toHaveBeenCalledTimes(2);
  });

  it("yangi invoys bir marta aytiladi: uning vazifasi haqida alohida xabar yo'q", async () => {
    await mount();
    await event('task:created', { task: { id: 9137, title: 'Beta 5' }, createdBy: 'Ali', actorId: 7 });
    await event('invoice:saved', { taskId: 9137, isNew: true, savedBy: 'Ali', actorId: 7, invoiceNumber: '137', clientName: 'Beta' });
    expect(shown()).toEqual(['Ali yangi invoys ochdi · №137, Beta']);
  });

  it("o'z ishi haqida xabar ham, ovoz ham yo'q, ro'yxat esa yangilanadi", async () => {
    await mount();
    const before = listUrls().length;
    await event('task:stageUpdated', stage('TAYYOR', { actorId: 1 }));
    expect(shown()).toEqual([]);
    expect(sound).not.toHaveBeenCalled();
    expect(listUrls()).toHaveLength(before + 1);
  });

  it("qaysi invoys ekani noma'lum bo'lsa ekrandagi qatordan topiladi, u yerda ham yo'q bo'lsa jim yangilanadi", async () => {
    await mount();
    await event('task:updated', { taskId: 1001, updatedBy: 'Ali', actorId: 7 });
    await event('task:updated', { taskId: 9136, updatedBy: 'Ali', actorId: 7 });
    expect(shown()).toEqual(["Ali vazifa ma'lumotlarini o'zgartirdi · №1, Alfa"]);
  });
});

describe("bo'sh ro'yxat", () => {
  it.each([[1440, '«Yangi invoys»'], [390, '«Yangi»']])('invoys ocha oladigan xodimga shu ekrandagi tugma aytiladi (%i px)', async (width, button) => {
    window.innerWidth = width;
    empty = true;
    await mount();
    expect(text()).toContain("Hozircha invoys yo'q");
    expect(text()).toContain(`${button} tugmasini bosing`);
    expect(buttons().map(controlName)).toContain(button.slice(1, -1));
    expect(text()).not.toMatch(/invoice/i);
  });

  it("ocha olmaydigan xodimga yo'q tugma aytilmaydi", async () => {
    user = { id: 4, name: 'Xodim', role: 'SELLER', branchId: null };
    empty = true;
    await mount();
    expect(text()).toContain("Hozircha invoys yo'q");
    expect(text()).not.toContain('tugmasini bosing');
  });
});

it.each([1268, 675])('qatordagi matn belgilansa invoys ochilib ketmaydi, oddiy bosilsa ochiladi (%i px)', async (width) => {
  setWidth(width);
  await mount();
  const name = [...document.querySelectorAll<HTMLElement>('div')].find((el) => el.childElementCount === 0 && el.textContent === 'Alfa')!;
  const tap = () => act(async () => name.click());
  window.getSelection()!.selectAllChildren(name);
  await tap();
  expect(router.state.location.pathname).toBe('/invoices');
  window.getSelection()!.removeAllRanges();
  await tap();
  expect(router.state.location.pathname).toBe('/invoices/task/1001');
});

it("boshqa joyda belgilangan matn qatorni ochishga xalaqit bermaydi", async () => {
  await mount();
  window.getSelection()!.selectAllChildren(document.querySelector('h1')!);
  await act(async () => [...document.querySelectorAll<HTMLElement>('div')].find((el) => el.childElementCount === 0 && el.textContent === 'Alfa')!.click());
  expect(router.state.location.pathname).toBe('/invoices/task/1001');
});
