// @vitest-environment jsdom
import { act, createElement as h } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { RouterProvider, createMemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Invoice } from '../components/invoices/types';
import apiClient from '../lib/api';
import { controlName, unnamedControls } from '../test-controls';
import Invoices from './Invoices';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
vi.mock('../lib/api', () => ({ default: { get: vi.fn(), post: vi.fn(), delete: vi.fn() } }));
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 1, name: 'Xodim', role: 'ADMIN' } }) }));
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
const STATS = { all: TOTAL, run: 40, done: 20, err: 0, monthTotal: 5, weekDone: 1 };

let fail = false;
/** Javobi qo'lda beriladigan so'rovlar: kalit — so'rovdagi holat tabi */
let held: Map<string, () => void>;
let holdStatus: string[];
let root: Root;
let host: HTMLDivElement;
let router: ReturnType<typeof createMemoryRouter>;

const listRespond = (url: string) => {
  const q = new URL(url, 'http://x').searchParams;
  const page = Number(q.get('page') ?? 1);
  const done = q.get('status') === 'done';
  const total = done ? 20 : TOTAL;
  const invoices = page > total / 20 ? [] : Array.from({ length: 20 }, (_, i) => invoice((done ? 500 : 0) + (page - 1) * 20 + i + 1, done ? 'YAKUNLANDI' : 'JARAYONDA'));
  return { invoices, stats: STATS, pagination: { page, limit: 20, total, totalPages: total / 20 } };
};
const respond = async (url: string) => {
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
    expect(text()).not.toContain("hozircha yo'q");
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
  await click(/^Tugallangan/);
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
  await click(/^Tugallangan/);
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
