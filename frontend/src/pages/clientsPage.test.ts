// @vitest-environment jsdom
import { act, createElement as h } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { RouterProvider, createMemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import apiClient from '../lib/api';
import { unnamedControls } from '../test-controls';
import Clients from './Clients';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
vi.mock('../lib/api', () => ({ default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() } }));
vi.mock('../components/clients/ClientWindow', () => ({
  default: ({ clientId, startEditing, onClose, onChanged }: { clientId: number; startEditing?: boolean; onClose: () => void; onChanged: () => void }) =>
    h('section', { 'data-window': clientId, 'data-editing': startEditing }, h('button', { onClick: onClose }, 'Yopish'), h('button', { onClick: onChanged }, "O'zgardi")),
}));
let user = { id: 1, name: 'Oybek', role: 'ADMIN' };
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ user }) }));

const row = (id: number, over: object = {}) => ({
  id, name: `Mijoz ${id}`, phone: '90 123 45 67', inn: '123456789', assignedUser: null, dealAmount: '220', dealAmountCurrency: 'USD', balanceCurrency: 'USD', balance: 0, tasksCount: 4, overCredit: false, createdAt: '2026-01-10T05:00:00Z', ...over,
});
let list: object[] | Error;
let total: number;
let root: Root;
let host: HTMLDivElement;
let router: ReturnType<typeof createMemoryRouter>;
const render = async (entry: string | { pathname: string; state: unknown } = '/clients', width = 1440) => {
  window.innerWidth = width;
  host = document.body.appendChild(document.createElement('div'));
  root = createRoot(host);
  router = createMemoryRouter([{ path: '/clients/*', element: h(Clients) }], { initialEntries: [entry] });
  await act(async () => root.render(h(RouterProvider, { router })));
};
const unmount = async () => { await act(async () => root.unmount()); host.remove(); };
beforeEach(() => {
  user = { id: 1, name: 'Oybek', role: 'ADMIN' };
  list = [row(1, { balance: 720, overCredit: true }), row(2, { balance: -300 }), row(3)];
  total = 3;
  sessionStorage.clear();
  vi.mocked(apiClient.get).mockReset().mockImplementation(async (url: string) => {
    if (url === '/clients/summary') return { data: { debtors: 1, usd: { debt: 720, deal: 5000 }, uzs: { debt: 0, deal: 0 } } };
    if (url.startsWith('/users')) return { data: [{ id: 7, name: 'Dilshod' }] };
    if (list instanceof Error) throw list;
    return { data: { data: list, total } };
  });
  vi.mocked(apiClient.post).mockReset().mockResolvedValue({ data: { id: 77 } });
  vi.mocked(apiClient.put).mockReset().mockResolvedValue({ data: {} });
});
afterEach(async () => { await unmount(); vi.useRealTimers(); });

const text = (scope: Element = document.body) => scope.textContent!.replace(/\s/g, ' ');
const button = (name: string | RegExp) => {
  const found = [...document.querySelectorAll('button')].find((b) => {
    const label = b.getAttribute('aria-label') ?? b.textContent!.trim();
    return typeof name === 'string' ? label === name : name.test(label);
  });
  if (!found) throw new Error(`Tugma topilmadi: ${name}`);
  return found;
};
const click = (el: Element) => act(async () => (el as HTMLElement).click());
const type = (label: string, value: string) => act(async () => {
  const el = document.querySelector<HTMLInputElement | HTMLSelectElement>(`[aria-label="${label}"]`)!;
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value')!.set!.call(el, value);
  el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }));
});
const requests = () => vi.mocked(apiClient.get).mock.calls.filter(([url]) => url === '/clients').map(([, config]) => config!.params as Record<string, unknown>);
const opened = () => document.querySelector<HTMLElement>('[data-window]')?.dataset;
const rows = () => [...document.querySelectorAll('tbody tr')];
const panel = () => document.querySelector('aside');

describe("ro'yxat", () => {
  it("dollarli mijoz dollarda, ortiqcha to'lagan mijoz avans bilan, limitdan oshgani belgi bilan chiqadi", async () => {
    await render();
    expect(text()).not.toContain('UZS');
    expect(text(rows()[0])).toMatch(/\$\s?720.*Nasiya limitidan oshgan/);
    expect(text(rows()[1])).toMatch(/Avans \$\s?300/);
    expect(text(rows()[2])).toContain("Qarz yo'q");
    expect(document.querySelector('tbody a[href^="tel:"]')).not.toBeNull();
    expect(unnamedControls(document.body)).toEqual([]);
  });

  it('keng ekranda qatorning istalgan joyi panelda ko‘rsatadi, tor ekranda mijozni ochadi', async () => {
    await render();
    await click(rows()[1].lastElementChild!);
    expect(panel()!.querySelector('h2')!.textContent).toBe('Mijoz 2');
    expect(text(panel()!)).toContain('123456789');
    expect(document.querySelector('[aria-current="true"]')!.textContent).toBe('Mijoz 2');
    expect(opened()).toBeUndefined();
    await unmount();
    await render('/clients', 1100);
    expect(panel()).toBeNull();
    await click(rows()[1].lastElementChild!);
    expect(opened()).toMatchObject({ window: '2' });
  });

  it("telefonda jadval o'rniga ro'yxat: qarz ko'rinadi, bosilsa mijoz ochiladi, tartib tanlanadi", async () => {
    await render('/clients', 390);
    expect(document.querySelector('table')).toBeNull();
    expect(text(document.querySelector('li')!)).toMatch(/Qarz \$\s?720/);
    await type('Tartib', 'debt-desc');
    expect(requests().at(-1)).toMatchObject({ sortField: 'debt', sortOrder: 'desc' });
    await click(document.querySelector('li a')!);
    expect(router.state.location.pathname).toBe('/clients/1');
    expect(opened()).toMatchObject({ window: '1' });
  });

  it('ustun bosilsa saralanadi: qarz kattasidan, qayta bosilsa teskari', async () => {
    await render();
    await click(button('Qarz'));
    await click(button('Qarz'));
    await click(button('Mijoz'));
    expect(requests().slice(1).map(({ sortField, sortOrder }) => `${sortField}-${sortOrder}`)).toEqual(['debt-desc', 'debt-asc', 'name-asc']);
    expect(document.querySelector('th[aria-sort]')!.textContent).toBe('Mijoz');
  });

  it('qidiruv yozib bo‘lingach bir marta ketadi, eski qatorlar va panel joyida turadi', async () => {
    await render();
    vi.useFakeTimers();
    for (const value of ['i', 'iq', 'iqb ']) await type('Mijoz qidirish', value);
    expect(requests()).toHaveLength(1);
    vi.mocked(apiClient.get).mockReturnValueOnce(new Promise(() => {}));
    await act(async () => { vi.advanceTimersByTime(300); });
    expect(requests()).toHaveLength(2);
    expect(requests()[1]).toMatchObject({ search: 'iqb', page: 1 });
    expect(rows()).toHaveLength(3);
    expect(panel()).not.toBeNull();
  });

  it('filtr boshqa sahifadan qaytganda ham turadi', async () => {
    await render();
    await click(button('Qarzdorlar'));
    await type("Mas'ul xodim", '7');
    await unmount();
    await render();
    expect(requests().at(-1)).toMatchObject({ hasDebt: 'yes', assignedUserId: '7' });
    expect(button('Qarzdorlar').getAttribute('aria-pressed')).toBe('true');
  });

  it("yuklanmasa \"mijoz yo'q\" demaydi; topilmasa filtr tozalanadi", async () => {
    list = new Error('tarmoq');
    await render();
    expect(text()).toContain("Mijozlarni yuklab bo'lmadi");
    list = []; total = 0;
    await click(button('Qayta urinish'));
    expect(text()).toContain("Hali mijoz yo'q");
    await click(button('Qarzdorlar'));
    expect(text()).toContain('Filtrga mos mijoz topilmadi');
    await click(button('Filtrni tozalash'));
    expect(requests().at(-1)).toMatchObject({ hasDebt: undefined, search: undefined });
  });

  it("xodimga pul ustunlari umuman chiqmaydi, \"***\" ham yo'q", async () => {
    user = { id: 2, name: 'Ali', role: 'DEKLARANT' };
    await render();
    expect(text()).not.toMatch(/\*\*\*|Qarz|narxi|Yangi mijoz|\$/);
    expect(text(rows()[0])).toMatch(/Admin4$/);
    expect(vi.mocked(apiClient.get).mock.calls.some(([url]) => url === '/clients/summary')).toBe(false);
  });
});

describe('manzil', () => {
  it("mijoz o'z manzilida ochiladi; yopilsa ro'yxatga, brauzerning orqaga tugmasi ham shunday", async () => {
    await render();
    await click([...document.querySelectorAll('aside a')].find((a) => a.textContent === "To'liq ochish")!);
    expect(router.state.location.pathname).toBe('/clients/1');
    await click(button('Yopish'));
    expect(router.state.location.pathname).toBe('/clients');
    expect(opened()).toBeUndefined();
    await unmount();
    await render('/clients/3');
    expect(opened()).toMatchObject({ window: '3', editing: 'false' });
    await click(button('Yopish'));
    expect(router.state.location.pathname).toBe('/clients');
  });

  it("oynada o'zgarish bo'lsa ro'yxat va jami summalar yangilanadi", async () => {
    await render('/clients/1');
    await click(button("O'zgardi"));
    expect(requests()).toHaveLength(2);
    expect(vi.mocked(apiClient.get).mock.calls.filter(([url]) => url === '/clients/summary')).toHaveLength(2);
  });

  it("lid kartasidan ochilgan formada lid ma'lumoti turadi; saqlangach lid shu mijozga bog'lanadi", async () => {
    await render({ pathname: '/clients/new', state: { leadData: { id: 5, companyName: 'Iqbol', phone: '901112233', inn: '123456789' } } });
    expect([...document.querySelectorAll<HTMLInputElement>('form input')].slice(0, 3).map((i) => i.value)).toEqual(['Iqbol', '901112233', '123456789']);
    await click(button("Mijoz qo'shish"));
    expect(vi.mocked(apiClient.post).mock.calls[0]).toEqual(['/clients', expect.objectContaining({ name: 'Iqbol', phone: '901112233', inn: '123456789', dealAmount: null, dealAmountCurrency: 'UZS' })]);
    expect(apiClient.put).toHaveBeenCalledWith('/leads/5', { stage: 'CLOSED_WON', clientId: 77 });
    expect(router.state.location.pathname).toBe('/clients/77');
  });

  it("yangi forma har safar bo'sh ochiladi", async () => {
    await render();
    await click(button('Yangi mijoz'));
    await type('Bir ish narxi: valyuta', 'USD');
    await act(async () => { await router.navigate(-1); });
    await click(button('Yangi mijoz'));
    expect(document.querySelector<HTMLSelectElement>('[aria-label="Bir ish narxi: valyuta"]')!.value).toBe('UZS');
  });

  it('tahrirlash havolasi admin uchun formani ochadi, xodim uchun faqat kartani', async () => {
    await render('/clients/2/edit');
    expect(opened()).toMatchObject({ window: '2', editing: 'true' });
    await unmount();
    user = { id: 2, name: 'Ali', role: 'MANAGER' };
    await render('/clients/2/edit');
    expect(opened()).toMatchObject({ window: '2', editing: 'false' });
    await act(async () => { await router.navigate('/clients/new'); });
    expect(router.state.location.pathname).toBe('/clients');
    expect(document.querySelector('form')).toBeNull();
  });
});
