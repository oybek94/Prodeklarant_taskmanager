// @vitest-environment jsdom
import { act, createElement as h } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import toast from 'react-hot-toast';
import { RouterProvider, createMemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Transaction } from '../components/transactions/types';
import apiClient from '../lib/api';
import { setConfirmHandler, type ConfirmRequest } from '../lib/confirmAction';
import { controlName, unnamedControls } from '../test-controls';
import Transactions from './Transactions';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
vi.mock('../lib/api', () => ({ default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() } }));
let user = { id: 1, name: 'Oybek', role: 'ADMIN' };
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ user }) }));

const NOW = new Date('2026-12-28T06:00:00Z');
const record = (id: number, over: Partial<Transaction> = {}): Transaction => ({
  id, type: 'INCOME', amount: '1250000.50', currency: 'UZS', paymentMethod: 'CASH', comment: 'Avans', date: '2026-12-28T00:00:00.000Z', createdAt: '2026-12-28T05:00:00.000Z', client: { id: 5, name: 'Alfa' }, worker: null, ...over,
});
const sum = (over = {}) => ({ income: 0, expense: 0, salary: 0, skipped: 0, ...over });
const salary = (id: number, over: Partial<Transaction> = {}) => record(id, { type: 'SALARY', client: null, worker: { id: 3, name: 'Xodim' }, amount: '300000', ...over });

let items: Transaction[];
let total: number;
let totals: ReturnType<typeof sum>;
let days: Record<string, ReturnType<typeof sum>>;
let fail: RegExp | null;
let asked: ConfirmRequest[];
let answer: boolean;
let root: Root;
let host: HTMLDivElement;
let router: ReturnType<typeof createMemoryRouter>;

const respond = (url: string): unknown => {
  if (fail?.test(url)) throw Object.assign(new Error('x'), { name: 'AxiosError', request: {} });
  const one = /^\/transactions\/(\d+)$/.exec(url);
  if (one) return items.find(({ id }) => id === Number(one[1])) ?? record(Number(one[1]));
  if (url === '/transactions') return { data: items, total, totals, days };
  if (url === '/transactions/stats/monthly') return { accounting: { comparedTo: '2026-11-28', income: { current: 5_000_000, previous: 4_000_000, change: 25 }, expense: { current: 6_000_000, previous: 0, change: null }, net: { current: -1_000_000, previous: 4_000_000, change: null } } };
  if (url === '/transactions/expense-categories') return ['Internet', 'Ofis'];
  if (url === '/clients') return [{ id: 5, name: 'Alfa' }, { id: 6, name: 'Beta' }];
  if (url === '/workers') return [{ id: 7, name: 'Dilshod', role: 'DEKLARANT' }, { id: 8, name: 'Sotuvchi', role: 'SELLER' }];
  if (url === '/workers/7/client-bonuses') return { totalBonusUzs: 90_000, balanceBonusUzs: 40_000 };
  return {};
};
const render = async (entry = '/transactions', width = 1440) => {
  window.innerWidth = width;
  host = document.body.appendChild(document.createElement('div'));
  root = createRoot(host);
  router = createMemoryRouter([{ path: '/transactions/*', element: h(Transactions) }, { path: '/boshqa', element: h('p') }], { initialEntries: ['/boshqa', entry] });
  await act(async () => root.render(h(RouterProvider, { router })));
};
beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ['Date', 'setTimeout', 'clearTimeout'] });
  user = { id: 1, name: 'Oybek', role: 'ADMIN' };
  items = [record(1), record(2, { type: 'EXPENSE', client: null, expenseCategory: 'Ofis', amount: '200000', virtualCardId: 4, date: '2026-12-26T09:30:00.000Z' })];
  total = 2;
  totals = sum({ income: 1_250_000.5, expense: 200_000 });
  days = { '2026-12-28': sum({ income: 7_000_000 }), '2026-12-26': sum({ expense: 200_000 }) };
  fail = null;
  asked = [];
  answer = true;
  setConfirmHandler(async (request) => { asked.push(request); return answer; });
  sessionStorage.clear();
  vi.mocked(apiClient.get).mockReset().mockImplementation(async (url: string) => ({ data: respond(url) }));
  vi.mocked(apiClient.post).mockReset().mockResolvedValue({ data: { id: 9 } });
  vi.mocked(apiClient.put).mockReset().mockResolvedValue({ data: {} });
  vi.mocked(apiClient.delete).mockReset().mockResolvedValue({ data: {} });
});
afterEach(async () => { await act(async () => root.unmount()); host.remove(); setConfirmHandler(null); vi.useRealTimers(); vi.restoreAllMocks(); });

const text = (scope: Element = document.body) => scope.textContent!.replace(/\s/g, ' ');
const dialog = () => document.querySelector('[role="dialog"]');
const control = <T extends HTMLElement = HTMLInputElement>(name: string | RegExp, scope: ParentNode = dialog() ?? document): T => {
  const all = [...scope.querySelectorAll<T>('input:not([type="date"]), select, textarea, button, a')];
  const found = all.find((el) => (typeof name === 'string' ? controlName(el).replace(/ \*$/, '') === name : name.test(controlName(el))));
  if (!found) throw new Error(`Topilmadi: ${name}. Bor: ${all.map(controlName).join(' | ')}`);
  return found;
};
const click = (name: string | RegExp, scope?: ParentNode) => act(async () => control(name, scope).click());
const type = (name: string, value: string) => act(async () => {
  const el = control(name);
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value')!.set!.call(el, value);
  el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
});
const later = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const listCalls = () => vi.mocked(apiClient.get).mock.calls.filter(([url]) => url === '/transactions').map(([, config]) => config!.params as Record<string, unknown>);
const pickClient = async (name: string) => {
  await click('Mijoz');
  await act(async () => [...document.querySelectorAll<HTMLElement>('[role="option"]')].find((o) => o.textContent === name)!.click());
};
const path = () => router.state.location.pathname;

describe("ro'yxat", () => {
  it("kunlarga bo'linadi: jami butun kunniki, soat faqat haqiqiy bo'lsa chiqadi, karta va tiyin ko'rinadi", async () => {
    await render();
    const groups = [...document.querySelectorAll('tbody')].map((el) => text(el));
    expect(groups[0]).toBe('Bugun, 28-dekabr+7 000 000AlfaKirimAvansNaqd+1 250 000,50');
    expect(groups[1]).toBe('26-dekabr, shanba−200 000OfisChiqim14:30AvansNaqd, Maosh kartam−200 000');
    expect(unnamedControls()).toEqual([]);
    expect(control("O'chirish: Alfa, +1 250 000,50 so'm, 28.12.2026")).toBeTruthy();
  });

  it("telefonda dollar valyutasi bilan, tahrirlanmaydi; izoh to'liq", async () => {
    items = [record(1, { amount: '500', currency: 'USD', comment: 'Uzun izoh '.repeat(20) })];
    await render('/transactions', 390);
    expect(text(document.querySelector('li')!)).toContain('+500 USD');
    expect(document.querySelector('li a')).toBeNull();
    expect(document.querySelector('li .truncate')).toBeNull();
    expect(unnamedControls()).toEqual([]);
  });

  it("yuklanmasa xato aytiladi, qayta urinsa bo'ladi", async () => {
    fail = /./;
    await render();
    expect(text()).toContain("Yozuvlarni yuklab bo'lmadi");
    expect(text()).toContain("Oylik hisobni yuklab bo'lmadi");
    expect(text()).toContain("Xodimlar ro'yxatini yuklab bo'lmadi");
    expect(text()).not.toContain('topilmadi');
    fail = null;
    await act(async () => { for (const b of [...document.querySelectorAll('button')].filter((el) => el.textContent === 'Qayta urinish')) b.click(); });
    expect(text()).toContain('Alfa');
    expect(text()).toContain('5 000 000 so\'m');
    expect(control<HTMLSelectElement>('Xodim').options).toHaveLength(3);
  });

  it("bo'sh ro'yxat: filtr bo'lsa tozalash, bo'lmasa qo'shish taklif qilinadi", async () => {
    items = []; total = 0;
    await render();
    expect(text()).toContain("Hali yozuv yo'q");
    await click('Chiqim');
    expect(text()).toContain('Filtrga mos yozuv topilmadi');
    await click('Filtrni tozalash');
    expect(control('Hammasi').getAttribute('aria-pressed')).toBe('true');
    expect(listCalls().at(-1)).toEqual({ page: 1, limit: 50 });
  });
});

it("oylik hisob: tugamagan oy o'tgan oyning shu kunigacha solishtiriladi, asossiz foiz chiqmaydi", async () => {
  await render();
  const card = document.querySelector('section[aria-label="Oylik hisob"]')!;
  expect(text(card)).toContain("Kirimko'paydi: 25%5 000 000 so'm");
  expect(text(card)).toContain("Chiqim va ish haqi6 000 000 so'mSof foyda−1 000 000 so'm");
  expect(text(card)).toContain('Dekabr. Foizlar noyabrning 1–28-kunlariga nisbatan');
});

describe('filtr', () => {
  it("jami hamma sahifadan, filtr va qidiruv qaytib kelganda joyida turadi", async () => {
    await render();
    expect(text()).not.toContain('ta yozuv');
    await type('Yozuv qidirish', ' alfa ');
    await later(300);
    await pickClient('Alfa');
    expect(listCalls().at(-1)).toEqual({ page: 1, limit: 50, search: 'alfa', clientId: '5' });
    expect(text()).toContain("2 ta yozuvKirim +1 250 001 so'mChiqim −200 000 so'mFarqi 1 050 001 so'm");
    await act(async () => { await router.navigate('/boshqa'); });
    await act(async () => { await router.navigate('/transactions'); });
    expect(listCalls().at(-1)).toEqual({ page: 1, limit: 50, search: 'alfa', clientId: '5' });
    expect(control('Yozuv qidirish').value).toBe('alfa');
    expect(control('Mijoz').value).toBe('Alfa');
  });

  it("telefonda tugma ortida: nechtasi tanlangani ko'rinadi", async () => {
    await render('/transactions', 390);
    expect(document.querySelector('select')).toBeNull();
    await click('Filtr');
    await type("To'lov usuli", 'CARD');
    await click(/^Filtr \(1\)$/);
    expect(document.querySelector('select')).toBeNull();
    expect(listCalls().at(-1)).toMatchObject({ paymentMethod: 'CARD' });
  });

  it("sahifa almashganda eski qatorlar va bosilgan tugma joyida qoladi", async () => {
    total = 120;
    await render();
    let finish = () => {};
    vi.mocked(apiClient.get).mockImplementation((url: string) => (url === '/transactions' ? new Promise((resolve) => { finish = () => resolve({ data: respond(url) }); }) : Promise.resolve({ data: respond(url) })));
    const next = control('Keyingi sahifa');
    next.focus();
    await click('Keyingi sahifa');
    expect(next.isConnected && document.activeElement === next).toBe(true);
    expect(text()).toContain('Alfa');
    expect(listCalls().at(-1)).toMatchObject({ page: 2 });
    await act(async () => finish());
  });
});

describe("o'chirish", () => {
  it("nima o'chayotgani va oqibati aytiladi; rad etilsa hech narsa o'chmaydi", async () => {
    items = [salary(1), salary(2, { salarySource: 'CLIENT_BONUS' }), record(3)];
    await render();
    answer = false;
    for (const el of [...document.querySelectorAll<HTMLElement>('tbody button')]) await act(async () => el.click());
    expect(asked.map(({ title }) => title)).toEqual(["Ish haqi o'chirilsinmi?", "Mijoz bonusi o'chirilsinmi?", "Kirim o'chirilsinmi?"]);
    expect(asked[0].message).toContain("Xodim, −300 000 so'm, 28.12.2026");
    expect(asked[0].message).toContain('berilmagan ish haqi shu summaga oshadi');
    expect(asked[1].message).toContain("bonus qoldig'iga qaytadi");
    expect(asked[2].message).toContain('Mijozning qarzi shu summaga oshadi');
    expect(apiClient.delete).not.toHaveBeenCalled();
  });

  it("sahifadagi oxirgi yozuv o'chsa, oldingi sahifa ochiladi", async () => {
    sessionStorage.setItem('transactions_view', JSON.stringify({ page: 2 }));
    items = [record(1)]; total = 51;
    await render();
    vi.mocked(apiClient.delete).mockImplementation(async () => { items = []; total = 50; return { data: {} }; });
    await click(/^O'chirish: Alfa/);
    expect(listCalls().slice(-2).map(({ page }) => page)).toEqual([2, 1]);
  });
});

describe('forma', () => {
  it("xatolar birdan chiqadi, birinchi xato maydon ochiladi, tanlov ekran o'quvchiga aytiladi", async () => {
    await render();
    await click("Qo'shish");
    expect(path()).toBe('/transactions/new');
    expect(unnamedControls(dialog()!)).toEqual([]);
    expect(control('Kirim').getAttribute('aria-pressed')).toBe('true');
    control('Kirim').focus();
    await click("Qo'shish");
    await act(async () => new Promise<void>((resolve) => { requestAnimationFrame(() => resolve()); }));
    expect([...dialog()!.querySelectorAll('[role="alert"]')].map((el) => el.textContent)).toEqual(['Summani yozing', 'Mijozni tanlang']);
    expect(document.activeElement).toBe(control("Summa, so'm"));
    expect(apiClient.post).not.toHaveBeenCalled();
  });

  it("saqlangach oyna so'ramasdan yopiladi va ro'yxat yangilanadi", async () => {
    const success = vi.spyOn(toast, 'success');
    await render();
    await click("Qo'shish");
    await type("Summa, so'm", '1500000');
    await pickClient('Beta');
    await click("Qo'shish");
    expect(vi.mocked(apiClient.post).mock.calls).toEqual([['/transactions', { type: 'INCOME', amount: 1_500_000, currency: 'UZS', paymentMethod: 'CASH', comment: '', date: '2026-12-28', clientId: 6 }]]);
    expect(success).toHaveBeenCalledWith("Kirim qo'shildi");
    expect([path(), dialog(), asked]).toEqual(['/transactions', null, []]);
    expect(listCalls()).toHaveLength(2);
    // "Orqaga" formani qayta ochmaydi
    await act(async () => { await router.navigate(-1); });
    expect(path()).toBe('/boshqa');
  });

  it("kiritilgan narsa bo'lsa \"Bekor qilish\", yopish belgisi va \"Orqaga\" avval so'raydi", async () => {
    await render('/transactions', 390);
    await click("Qo'shish");
    await click('Bekor qilish');
    expect([asked.length, path()]).toEqual([0, '/transactions']);
    await click("Qo'shish");
    await type("Summa, so'm", '5000');
    answer = false;
    await click('Bekor qilish');
    await click('Yopish');
    await act(async () => { await router.navigate(-1); });
    expect([asked.length, path(), control("Summa, so'm").value]).toEqual([3, '/transactions/new', '5 000']);
    answer = true;
    await click('Bekor qilish');
    // Bir marta so'raladi: yopilgach sahifadan chiqish savoli takrorlanmaydi
    expect([asked.length, path(), dialog()]).toEqual([4, '/transactions', null]);
  });

  it("havoladan ochilgan yozuv ro'yxatda bo'lmasa ham ochiladi; faqat izoh o'zgarsa summa, tiyin va soat joyida", async () => {
    items = [record(77, { date: '2026-12-20T09:30:00.000Z' })];
    await render('/transactions/77/edit');
    await type('Izoh (ixtiyoriy)', 'Yangi izoh');
    await click('Saqlash');
    expect(vi.mocked(apiClient.put).mock.calls).toEqual([['/transactions/77', { type: 'INCOME', amount: 1_250_000.5, currency: 'UZS', paymentMethod: 'CASH', comment: 'Yangi izoh', date: '2026-12-20T09:30:00.000Z', clientId: 5 }]]);
    expect(path()).toBe('/transactions');
  });

  it("yozuv ochilmasa yoki dollarda bo'lsa sababi aytiladi", async () => {
    fail = /^\/transactions\/\d+$/;
    await render('/transactions/77/edit');
    expect(text(dialog()!)).toContain("Yozuv ochilmadi: serverga ulanib bo'lmadi");
    fail = null;
    items = [record(77, { currency: 'USD' })];
    await click('Qayta urinish');
    expect(text(dialog()!)).toContain('Dollardagi eski yozuv tahrirlanmaydi');
  });

  it("yangi kategoriya yozilsa bas, tasdiqlash shart emas; tayyor nomlar yozilganiga qarab saralanadi", async () => {
    await render();
    await click("Qo'shish");
    await click('Chiqim');
    await type("Summa, so'm", '90000');
    await type('Kategoriya', 'inter');
    expect([...dialog()!.querySelectorAll('[aria-label="Tayyor kategoriyalar"] button')].map((el) => el.textContent)).toEqual(['Internet']);
    await type('Kategoriya', 'Ijara');
    await click("Qo'shish");
    expect(vi.mocked(apiClient.post).mock.calls[0][1]).toMatchObject({ type: 'EXPENSE', expenseCategory: 'Ijara', amount: 90_000 });
  });

  it("ish haqi: sotuvchi ham tanlanadi, bonusi bor xodimda hisob tanlanadi, ro'yxatda yo'q xodim nomi yo'qolmaydi", async () => {
    await render();
    await click("Qo'shish");
    await click('Ish haqi');
    expect([...control<HTMLSelectElement>('Xodim').options].map((o) => o.text)).toEqual(['Tanlang', 'Dilshod', 'Sotuvchi']);
    await type('Xodim', '7');
    await type("Summa, so'm", '40000');
    await click(/^Biriktirilgan mijoz bonusi/);
    expect(text(dialog()!)).toContain("Qoldiq: 40 000 so'm");
    await click("Qo'shish");
    expect(vi.mocked(apiClient.post).mock.calls[0][1]).toMatchObject({ workerId: 7, salarySource: 'CLIENT_BONUS' });
    items = [salary(5, { worker: { id: 99, name: 'Ketgan xodim' } })];
    await act(async () => { await router.navigate('/transactions/5/edit'); });
    expect(control<HTMLSelectElement>('Xodim').selectedOptions[0].text).toBe('Ketgan xodim');
  });
});

describe('xodim', () => {
  beforeEach(() => { user = { id: 3, name: 'Xodim', role: 'DEKLARANT' }; });

  it("o'z olgan pullarini ko'radi, faqat bugun qo'shganini o'chiradi, admin ma'lumotlari so'ralmaydi", async () => {
    items = [salary(1), salary(2, { createdAt: '2026-12-27T05:00:00.000Z', date: '2026-12-27T00:00:00.000Z' })];
    await render();
    expect(document.querySelector('table')).toBeNull();
    expect([...document.querySelectorAll('li')].map((li) => li.querySelectorAll('button').length)).toEqual([1, 0]);
    expect(text()).toContain("faqat qo'shgan kuningiz o'chira olasiz");
    expect(vi.mocked(apiClient.get).mock.calls.map(([url]) => url)).toEqual(['/transactions']);
  });

  it("faqat o'ziga yozadi; tahrirlash havolasi ro'yxatga qaytaradi", async () => {
    await render('/transactions/new');
    await type("Summa, so'm", '70000');
    await click("Qo'shish");
    expect(vi.mocked(apiClient.post).mock.calls[0][1]).toEqual({ type: 'SALARY', amount: 70_000, currency: 'UZS', paymentMethod: 'CASH', comment: '', date: '2026-12-28', workerId: 3 });
    await act(async () => { await router.navigate('/transactions/1/edit'); });
    expect([path(), dialog()]).toEqual(['/transactions', null]);
  });
});
