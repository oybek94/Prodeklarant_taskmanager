// @vitest-environment jsdom
import { act, createElement as h } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import toast from 'react-hot-toast';
import { createMemoryRouter, Navigate, RouterProvider } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { findWorkers, payables, sortWorkers, type WorkerRow } from '../components/workers/workerList';
import apiClient from '../lib/api';
import { setConfirmHandler, type ConfirmRequest } from '../lib/confirmAction';
import { controlName, unnamedControls } from '../test-controls';
import Workers from './Workers';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
vi.mock('../lib/api', () => ({ default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() } }));
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 1, name: 'Admin', role: 'ADMIN' } }) }));
let online: { id: number }[];
vi.mock('../hooks/usePresence', () => ({ usePresence: () => ({ onlineUsers: online }) }));

const person = (id: number, name: string, over: Partial<WorkerRow> = {}): WorkerRow => ({
  id, name, role: 'DEKLARANT', active: true, left: 0, salaryCurrency: 'UZS', phone: `+99890123450${id}`, googleEmail: `x${id}@gmail.com`, email: `user_${id}@local.test`, branch: { id: 3, name: 'Oltiariq' }, ...over,
});
let workers: WorkerRow[];
let failing: boolean;
let agree: boolean;
let asked: ConfirmRequest[];
let root: Root;
let host: HTMLDivElement;
let router: ReturnType<typeof createMemoryRouter>;
const success = vi.spyOn(toast, 'success').mockReturnValue('');
const failure = vi.spyOn(toast, 'error').mockReturnValue('');

beforeEach(() => {
  sessionStorage.clear();
  online = [{ id: 1 }, { id: 2 }];
  failing = false;
  agree = true;
  asked = [];
  success.mockClear();
  failure.mockClear();
  setConfirmHandler(async (request) => { asked.push(request); return agree; });
  workers = [
    person(1, 'Admin', { role: 'ADMIN' }),
    person(2, 'Ali Valiyev', { left: 3_000_000 }),
    person(3, 'Bek Bekov', { role: 'SELLER', left: -500_000, branch: null, googleEmail: null }),
    person(4, "To'lqin Usta", { left: null }),
    person(5, 'Eski Xodim', { active: false, left: 7_000_000 }),
  ];
  vi.mocked(apiClient.put).mockReset().mockResolvedValue({ data: {} });
  vi.mocked(apiClient.delete).mockReset().mockResolvedValue({ data: '' });
  vi.mocked(apiClient.get).mockReset().mockImplementation(async (url: string) => {
    if (failing) throw new Error('network');
    if (url === '/workers') return { data: workers };
    if (url === '/branches') return { data: [{ id: 3, name: 'Oltiariq' }] };
    if (url.endsWith('/balance')) return { data: { left: workers.find(({ id }) => url === `/workers/${id}/balance`)!.left, currency: 'UZS' } };
    throw new Error(`kutilmagan so'rov: ${url}`);
  });
});
afterEach(async () => { await act(async () => root.unmount()); host.remove(); setConfirmHandler(null); });

const open = async (entry = '/workers') => {
  host = document.body.appendChild(document.createElement('div'));
  root = createRoot(host);
  router = createMemoryRouter([
    { path: '/workers', element: h(Workers) },
    { path: '/workers/:id', element: h('p', {}, 'PROFIL') },
    { path: '/workers/:id/report', element: h(Navigate, { to: '..', relative: 'path', replace: true }) },
  ], { initialEntries: [entry] });
  await act(async () => root.render(h(RouterProvider, { router })));
};
const textOf = (node: Element | null = document.body) => (node?.textContent ?? '').replace(/\s+/g, ' ');
const find = (name: string) => [...document.querySelectorAll<HTMLElement>('button, a[href]')].find((el) => controlName(el).startsWith(name));
const click = (name: string) => act(async () => find(name)!.click());
const names = () => [...document.querySelectorAll('tbody a')].map((a) => a.textContent);
const row = (name: string) => [...document.querySelectorAll('tbody tr')].find((tr) => textOf(tr).includes(name))!;
const input = <T extends HTMLInputElement | HTMLSelectElement>(label: string) => [...document.querySelectorAll<T>('input, select')].find((el) => controlName(el) === label)!;
const type = (el: HTMLInputElement | HTMLSelectElement, value: string) => act(async () => {
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value')!.set!.call(el, value);
  el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }));
});

describe('kimga qancha to‘lash kerak', () => {
  it("jamiga arxivdagi ham kiradi, ortiqchasi va hisoblanmagani alohida aytiladi", async () => {
    await open();
    const summary = textOf(document.querySelector('section'));
    for (const part of ["10 000 000 so'm2 kishiga", "Shundan 7 000 000 so'm arxivdagi 1 kishiga", "Ortiqcha to'langan: 500 000 so'm, 1 kishi", '1 kishining haqi hisoblanmadi', 'Hozir onlayn2 kishi']) expect(summary).toContain(part);
  });

  it("qatorda ham: ortiqcha to'lov va hisoblanmagan haq «qarz yo'q» bo'lib ko'rinmaydi", async () => {
    await open();
    expect(textOf(row('Bek Bekov'))).toContain("Ortiqcha to'langan500 000 so'm");
    expect(textOf(row("To'lqin"))).toContain('Hisoblanmadi');
    expect(textOf(row('Ali Valiyev'))).toContain("3 000 000 so'm");
  });

  it("dollar va so'm qo'shilmaydi", () => {
    expect(payables([person(1, 'A', { left: 200, salaryCurrency: 'USD' }), person(2, 'B', { left: 1000 })]).total).toBe("1 000 so'm va 200 $");
    expect(payables([]).total).toBe("0 so'm");
  });
});

it("yuklash xatosi «0 xodim» bo'lib ko'rinmaydi va qayta yuklanadi", async () => {
  failing = true;
  await open();
  expect(textOf(document.querySelector('[role="alert"]'))).toContain("yuklab bo'lmadi");
  expect(textOf()).not.toMatch(/\d|topilmadi/);
  failing = false;
  await click('Qayta urinish');
  expect(names()).toHaveLength(4);
});

describe('qator', () => {
  it("filial cheklovi yo'qligi va kira olmasligi aytiladi, server yasagan email ko'rinmaydi", async () => {
    await open();
    expect(textOf(row('Bek Bekov'))).toContain('Tizimga kira olmaydi');
    expect(textOf(row('Bek Bekov'))).toContain('Barcha filiallar');
    expect(textOf(row('Ali Valiyev'))).toContain('Deklarant' + 'Onlayn' + '+998901234502');
    expect(textOf(row('Bek Bekov'))).toContain('Oflayn');
    expect(textOf()).not.toContain('@local.test');
    expect(unnamedControls()).toEqual([]);
  });

  it("ulanish kelmagan bo'lsa hech kim «Oflayn» deyilmaydi", async () => {
    online = [];
    await open();
    expect(textOf()).not.toMatch(/Oflayn|onlayn/i);
  });

  it("o'z qatorida arxivlash yo'q", async () => {
    await open();
    expect(find('Tahrirlash: Admin')).toBeDefined();
    expect(find('Arxivlash: Admin')).toBeUndefined();
  });

  it('bosilsa profil ochiladi, eski hisobot havolasi ham', async () => {
    await open();
    await act(async () => (row('Ali Valiyev') as HTMLElement).click());
    expect(router.state.location.pathname).toBe('/workers/2');
    await act(async () => router.navigate('/workers/3/report'));
    expect(router.state.location.pathname).toBe('/workers/3');
  });
});

describe('qidirish, filtr va tartib', () => {
  it("qaytib kelganda saqlanib turadi", async () => {
    await open();
    await type(input('Xodim qidirish'), 'bek');
    expect(names()).toEqual(['Bek Bekov']);
    await act(async () => router.navigate('/workers/3'));
    await act(async () => router.navigate('/workers'));
    expect(input('Xodim qidirish').value).toBe('bek');
    expect(names()).toEqual(['Bek Bekov']);
  });

  it('telefon, filial va apostrof bilan topadi', () => {
    const search = (text: string) => findWorkers(workers, { search: text, archived: false, role: '' }).map(({ id }) => id);
    expect(search('90 123-45-02')).toEqual([2]);
    expect(search('+998901234503')).toEqual([3]);
    expect(search('barcha')).toEqual([3]);
    expect(search('to‘lqin')).toEqual([4]);
    expect(search('valiyev ali')).toEqual([2]);
    expect(search('  ')).toHaveLength(4);
  });

  it("birinchi eng ko'p haqi qolgan turadi, sarlavha bosilsa tartib almashadi", async () => {
    await open();
    expect(names()).toEqual(['Ali Valiyev', 'Admin', 'Bek Bekov', "To'lqin Usta"]);
    const header = () => [...document.querySelectorAll('th')].find((th) => th.textContent === 'Qolgan haq')!;
    expect(header().getAttribute('aria-sort')).toBe('descending');
    await click('Qolgan haq');
    expect(header().getAttribute('aria-sort')).toBe('ascending');
    expect(names()).toEqual(['Bek Bekov', 'Admin', 'Ali Valiyev', "To'lqin Usta"]);
    await act(async () => document.querySelector<HTMLElement>('th button')!.click());
    expect(names()).toEqual(['Admin', 'Ali Valiyev', 'Bek Bekov', "To'lqin Usta"]);
    expect(sortWorkers([person(1, 'A', { left: 5_000_000 }), person(2, 'B', { left: 1000, salaryCurrency: 'USD' })], 'left-desc')[0].name).toBe('B');
  });

  it("faqat bor rollar chiqadi; arxivda bo'lsa o'sha yerga yo'l ko'rsatiladi", async () => {
    await open();
    expect([...input<HTMLSelectElement>('Rol').options].map((o) => o.textContent)).toEqual(['Barcha rollar', 'Deklarant', 'Sotuvchi', 'Admin']);
    expect(find('Faol')!.getAttribute('aria-pressed')).toBe('true');
    await type(input('Xodim qidirish'), 'eski');
    expect(textOf()).toContain('Mos xodim topilmadi');
    await click('Arxivda 1 ta bor');
    expect(names()).toEqual(['Eski Xodim']);
  });
});

describe('arxivlash va o‘chirish', () => {
  it("haqi qolgan bo'lsa savolda aytiladi; ro'yxat o'rnida turib yangilanadi", async () => {
    await open();
    let finish: (value: unknown) => void = () => {};
    await act(async () => { find('Arxivlash: Ali')!.click(); });
    expect(asked[0].message).toContain("Unga 3 000 000 so'm to'lanishi kerak");
    expect(apiClient.put).toHaveBeenCalledWith('/users/2', { active: false });
    vi.mocked(apiClient.get).mockImplementation(((url: string) => (url === '/workers' ? new Promise((resolve) => { finish = resolve; }) : Promise.resolve({ data: { left: 0, currency: 'UZS' } }))) as never);
    await click('Arxivlash: Bek');
    expect(asked[1].message).not.toContain("to'lanishi kerak");
    expect(names()).toHaveLength(4);
    await act(async () => finish({ data: workers.filter(({ id }) => id !== 3) }));
    expect(names()).toHaveLength(3);
  });

  it("haqini tekshirib bo'lmasa, shu ham aytiladi", async () => {
    await open();
    agree = false;
    failing = true;
    await click('Arxivlash: Ali');
    expect(asked[0].message).toContain("tekshirib bo'lmadi");
    expect(apiClient.put).not.toHaveBeenCalled();
  });

  it("o'chmagan xodimning sababi chiqadi, o'chgani haqida xabar beriladi", async () => {
    await open();
    await click('Arxiv');
    vi.mocked(apiClient.delete).mockRejectedValueOnce({ response: { status: 409, data: { error: 'Bu xodimning ish tarixi bor' } } });
    await click("O'chirish: Eski");
    expect(asked[0].title).toBe("Eski Xodim butunlay o'chirilsinmi?");
    expect(failure).toHaveBeenCalledWith('Bu xodimning ish tarixi bor');
    expect(success).not.toHaveBeenCalled();
    await click("O'chirish: Eski");
    expect(success).toHaveBeenCalledWith("Eski Xodim o'chirildi");
  });
});

it("o'zini tahrirlaganda roli qulflangan", async () => {
  await open();
  await click('Tahrirlash: Admin');
  expect(document.querySelector<HTMLSelectElement>('[role="dialog"] select')!.disabled).toBe(true);
});
