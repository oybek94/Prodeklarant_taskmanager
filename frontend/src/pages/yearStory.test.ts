// @vitest-environment jsdom
import { act, createElement as h } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import toast from 'react-hot-toast';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import apiClient from '../lib/api';
import { unnamedControls } from '../test-controls';
import type { YearReview } from '../components/year/slides';
import { setConfirmHandler, type ConfirmRequest } from '../lib/confirmAction';

let me = { id: 7, name: 'Ali', role: 'DEKLARANT' };
vi.mock('../lib/api', () => ({ default: { get: vi.fn(), put: vi.fn(), post: vi.fn() } }));
const listeners = new Map<string, Set<() => void>>();
const socket = {
  on: (name: string, run: () => void) => { listeners.set(name, (listeners.get(name) ?? new Set()).add(run)); },
  off: (name: string, run: () => void) => { listeners.get(name)?.delete(run); },
};
vi.mock('../contexts/SocketContext', () => ({ useSocket: () => socket }));
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ user: me }) }));

import YearStory from './YearStory';
import YearReviewPage from './YearReview';
import { GoalCard, YearBanner, YearRing } from '../components/year/YearLinks';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const review: YearReview = {
  year: 2026, name: 'Ali', unit: 'FURA', thanks: 'Oktabrdagi navbatlarda yelkadosh bo‘ldingiz', since: '2026-01-05T06:00:00.000Z', total: 412, details: 1280,
  months: [20, 25, 30, 35, 30, 28, 32, 36, 40, 61, 45, 30], bestMonth: { month: 9, count: 61 }, bestDay: { date: '2026-11-14', count: 9 },
  flawlessDays: 47, foundErrors: 12, wonClients: null, medals: [{ type: 'SHIELD', count: 2, period: '2026-W45' }], team: 3900, goal: null, suggestedGoal: 450, monthlyAverage: 34,
};
const list = {
  year: 2026, canStart: true, openedAt: null, star: null,
  workers: [{ id: 7, name: 'Ali', role: 'DEKLARANT', unit: 'FURA', total: 412, thanks: null, goal: null }, { id: 8, name: 'Nodira', role: 'SELLER', unit: 'CALL', total: 640, thanks: 'Rahmat', goal: 12 }],
};

const storage = new Map<string, string>();
let box: HTMLDivElement;
let root: Root;
const failure = vi.spyOn(toast, 'error').mockReturnValue('');
const success = vi.spyOn(toast, 'success').mockReturnValue('');

const text = () => box.textContent ?? '';
const button = (name: string) => [...box.querySelectorAll('button')].find((el) => (el.getAttribute('aria-label') ?? el.textContent) === name)!;
const click = (el: Element) => act(async () => { el.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
const key = (name: string) => act(async () => { window.dispatchEvent(new KeyboardEvent('keydown', { key: name })); });
const wait = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const type = (el: HTMLInputElement | HTMLTextAreaElement, value: string) => act(async () => {
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value')!.set!.call(el, value);
  el.dispatchEvent(new Event('input', { bubbles: true }));
});

/** Serverdagi holat: direktor boshlaganmi */
let opened = false;
const emit = (name: string) => act(async () => { listeners.get(name)?.forEach((run) => run()); });

let router: ReturnType<typeof createMemoryRouter>;
const open = async (path: string) => {
  router = createMemoryRouter([
    { path: '/yilim/:id?', element: h(YearStory) },
    { path: '/yil-yakuni', element: h(YearReviewPage) },
    { path: '*', element: h('div', null, 'boshqa sahifa') },
  ], { initialEntries: [path] });
  await act(async () => root.render(h(RouterProvider, { router, key: path })));
};

beforeEach(() => {
  me = { id: 7, name: 'Ali', role: 'DEKLARANT' };
  storage.clear();
  opened = true;
  listeners.clear();
  vi.stubGlobal('localStorage', { getItem: (key: string) => storage.get(key) ?? null, setItem: (key: string, value: string) => void storage.set(key, value) });
  failure.mockClear();
  vi.useFakeTimers({ now: new Date('2027-01-02T06:00:00Z') });
  vi.mocked(apiClient.put).mockReset().mockResolvedValue({ data: {} });
  vi.mocked(apiClient.get).mockReset().mockImplementation(async (url: string) => ({ data: url === '/year-review' ? list : url === '/year-review/status' ? { year: 2026, open: opened } : url.endsWith('/goal') ? { year: 2027, unit: 'FURA', goal: 450, done: 120 } : review }));
  box = document.body.appendChild(document.createElement('div'));
  root = createRoot(box);
});
afterEach(async () => {
  await act(async () => root.unmount());
  box.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("Boshlash bosilmaguncha turadi, keyin o'zi o'tadi, oxirida to'xtaydi", async () => {
  await open('/yilim');
  expect(text()).toContain("Ali, 2026-yil sizniki bo'ldi");
  await wait(20_000);
  expect(text()).toContain("sizniki bo'ldi");
  await click(button('Boshlash'));
  expect(text()).toContain('Direktordan sizga');
  await wait(8000);
  expect(text()).toContain('ta furada ishladingiz');
  for (let i = 0; i < 12; i += 1) await wait(6000);
  expect(text()).toContain('2027-yilda nechta fura?');
  expect(storage.get('yearStorySeen:2026')).toBe('1');
});

it("pauza to'xtatadi, o'qlar har istoriyani ochadi, hamma tugma nomli", async () => {
  await open('/yilim');
  await key('ArrowRight');
  await click(button("To'xtatib turish"));
  await wait(60_000);
  expect(text()).toContain('Direktordan sizga');
  for (const expected of ['412', 'Oktabr', '14-noyabr', '47', 'ta xatoni siz topdingiz', '2 ta medal oldingiz', '3 900', 'nechta fura?']) {
    await key('ArrowRight');
    expect(text().replace(/\u00a0/g, ' ')).toContain(expected);
    expect(unnamedControls(box)).toEqual([]);
  }
  await key('ArrowLeft');
  expect(text()).toContain('birgalikda rasmiylashtirdik');
  await key('Escape');
  expect(router.state.location.pathname).toBe('/profile');
});

it("maqsad saqlanmasa yozilgani qoladi, qayta bosilsa saqlanadi", async () => {
  await open('/yilim');
  for (let i = 0; i < 9; i += 1) await key('ArrowRight');
  await click(button("10 taga ko'paytirish"));
  expect(box.querySelector('input')!.value).toBe('460');
  vi.mocked(apiClient.put).mockRejectedValueOnce(new Error('tarmoq'));
  await click(button('Maqsadni saqlash'));
  expect(failure).toHaveBeenCalled();
  expect(box.querySelector('input')!.value).toBe('460');
  await click(button('Maqsadni saqlash'));
  expect(apiClient.put).toHaveBeenLastCalledWith('/year-review/7/goal', { goal: 460 });
  expect(text()).toContain('Maqsad saqlandi');
});

it("ochilmagan bo'lsa server xabari chiqadi, sahifa oq qolmaydi", async () => {
  vi.mocked(apiClient.get).mockRejectedValue({ isAxiosError: true, response: { status: 403, data: { error: '2026-yil yakuni hali ochilmagan. Ochilganda sizga xabar keladi' } } });
  await open('/yilim');
  expect(box.querySelector('[role=alert]')!.textContent).toContain('Yopish');
});

it("direktor: rahmat yozadi, oldindan ko'radi, maqsadni o'zgartira olmaydi", async () => {
  me = { id: 1, name: 'Direktor', role: 'ADMIN' };
  await open('/yilim');
  expect(router.state.location.pathname).toBe('/yil-yakuni');
  expect(text()).toContain('2 xodimdan 1 tasiga rahmat yozildi');
  expect(text()).toContain('47 kun ketma-ket xatosiz');
  expect(unnamedControls(box)).toEqual([]);
  await type(box.querySelector('textarea')!, 'Ali, rahmat!');
  expect(text()).toContain('Saqlanmagan');
  await click(button('Yozish: Ali'));
  expect(box.querySelector('textarea')!.value).toBe('Ali, rahmat!');
  vi.mocked(apiClient.put).mockResolvedValue({ data: { thanks: 'Ali, rahmat!' } });
  await click(button('Saqlash'));
  expect(apiClient.put).toHaveBeenCalledWith('/year-review/7/thanks', { thanks: 'Ali, rahmat!' });

  await open('/yilim/7');
  for (let i = 0; i < 9; i += 1) await key('ArrowRight');
  expect(button("10 taga ko'paytirish").disabled).toBe(true);
  expect(storage.has('yearStorySeen:2026')).toBe(false);
});

it("direktor: «Boshlash» avval so'raydi, keyin yil deklarantini ko'rsatadi", async () => {
  me = { id: 1, name: 'Direktor', role: 'ADMIN' };
  const asked: ConfirmRequest[] = [];
  let sure = false;
  setConfirmHandler(async (request) => { asked.push(request); return sure; });
  await open('/yil-yakuni');
  await click(button('Boshlash'));
  expect(asked[0].message).toContain('1 xodimga rahmat yozilmagan');
  expect(asked[0].message).toContain("qaytarib bo'lmaydi");
  expect(asked[0].message).not.toContain('saqlanmagan');
  expect(apiClient.post).not.toHaveBeenCalled();

  await type(box.querySelector('textarea')!, 'Ali, rahmat!');
  sure = true;
  vi.mocked(apiClient.post).mockRejectedValueOnce({ isAxiosError: true, response: { status: 400, data: { error: 'Baza band' } } });
  await click(button('Boshlash'));
  expect(asked[1].message).toContain('saqlanmagan');
  expect(failure).toHaveBeenCalledWith('Baza band');
  expect(button('Boshlash').disabled).toBe(false);
  expect(box.querySelector('textarea')!.value).toBe('Ali, rahmat!');

  const started = { openedAt: '2026-12-31T12:04:00.000Z', star: 'Ali' };
  vi.mocked(apiClient.post).mockResolvedValue({ data: started });
  vi.mocked(apiClient.get).mockImplementation(async (url: string) => ({ data: url === '/year-review' ? { ...list, ...started } : review }));
  await click(button('Boshlash'));
  expect(apiClient.post).toHaveBeenLastCalledWith('/year-review/start');
  expect(success).toHaveBeenLastCalledWith('Boshlandi. Yil deklaranti: Ali');
  expect(text()).toContain('31-dekabr, 17:04 da boshlangan');
  expect(text()).toContain('Yil deklaranti: Ali');
  expect(button('Boshlash')).toBeUndefined();
  setConfirmHandler(null);
});

it("25-dekabrgacha «Boshlash» yo'q, sababi yozilgan", async () => {
  me = { id: 1, name: 'Direktor', role: 'ADMIN' };
  vi.mocked(apiClient.get).mockImplementation(async (url: string) => ({ data: url === '/year-review' ? { ...list, canStart: false } : review }));
  await open('/yil-yakuni');
  expect(button('Boshlash')).toBeUndefined();
  expect(text()).toContain('25-dekabrdan boshlash mumkin');
});

it("saytda o'tirgan xodimga boshlangan zahoti xabar chiqadi, aloqa uzilgan bo'lsa qayta ulanganda", async () => {
  const card = () => document.querySelector('[role=status]');
  const show = async () => {
    router = createMemoryRouter([{ path: '*', element: h(YearRing) }]);
    await act(async () => root.render(h(RouterProvider, { router, key: Math.random() })));
  };
  opened = false;
  await show();
  expect([box.querySelector('a'), card()]).toEqual([null, null]);
  await emit('year-review:opened');
  expect(box.querySelector('a')!.getAttribute('href')).toBe('/yilim');
  expect(card()!.textContent).toContain('Ali, 2026-yilingiz tayyor');
  expect(unnamedControls(card() as HTMLElement)).toEqual([]);
  await click([...card()!.querySelectorAll('button')].find((el) => el.textContent === 'Keyinroq')!);
  expect(card()).toBeNull();
  expect(router.state.location.pathname).toBe('/');

  await show();
  expect(card()).toBeNull();
  opened = true;
  await emit('connect');
  await click(card()!.querySelector('a')!);
  expect(router.state.location.pathname).toBe('/yilim');

  await show(); // keyin kirgan xodimga faqat doiracha
  expect(card()).toBeNull();
  expect(box.querySelector('a')).not.toBeNull();
  me = { id: 1, name: 'Direktor', role: 'ADMIN' };
  opened = false;
  await show();
  await emit('year-review:opened');
  expect(card()).toBeNull();
});

it('havolalar: xodimga ochilgach, direktorga boshlaguncha; profilda maqsad', async () => {
  const show = async () => {
    router = createMemoryRouter([{ path: '*', element: h('div', null, h(YearBanner), h(YearRing), h(GoalCard, { workerId: 7, own: true })) }]);
    await act(async () => root.render(h(RouterProvider, { router, key: Math.random() })));
    return [...box.querySelectorAll('a')].map((a) => a.getAttribute('href'));
  };
  expect(await show()).toEqual(['/yilim', '/yilim', '/yilim']);
  expect(text()).toContain('120 / 450 fura');
  expect(text()).toContain('Yana 330 ta fura qoldi');
  opened = false; // yangi yil kelgan, lekin direktor boshlamagan
  expect(await show()).toEqual(['/yilim']);
  me = { id: 1, name: 'Direktor', role: 'ADMIN' };
  expect(await show()).toEqual(['/yil-yakuni', '/yil-yakuni', '/yilim']);
  opened = true; // boshlangach direktorda ish qolmaydi: faqat profildagi havola
  expect(await show()).toEqual(['/yilim']);
  vi.setSystemTime(new Date('2027-12-05T06:00:00Z')); // endi /yilim yangi yil haqida
  opened = false;
  expect(await show()).toEqual(['/yil-yakuni', '/yil-yakuni']);
  vi.mocked(apiClient.get).mockClear();
  vi.setSystemTime(new Date('2027-02-05T06:00:00Z'));
  expect(await show()).toEqual(['/yilim']); // yanvardan keyin faqat profildagi havola qoladi
  expect(apiClient.get).not.toHaveBeenCalledWith('/year-review/status');
});
