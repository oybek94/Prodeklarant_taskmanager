// @vitest-environment jsdom
import { act, createElement as h } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { RouterProvider, createMemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import apiClient from '../lib/api';
import Clients from './Clients';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
vi.mock('../lib/api', () => ({ default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() } }));
vi.mock('../components/clients/ClientWindow', () => ({ default: ({ clientId, startEditing }: { clientId: number; startEditing?: boolean }) => h('section', { 'data-window': clientId, 'data-editing': startEditing }) }));
let user = { id: 1, name: 'Oybek', role: 'ADMIN' };
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ user }) }));

const row = (id: number, over: object = {}) => ({
  id, name: `Mijoz ${id}`, phone: '901234567', inn: null, assignedUser: null, dealAmount: '220', dealAmountCurrency: 'USD', balanceCurrency: 'USD', balance: 0, tasks: [{ id: 1 }], createdAt: '2026-01-10T05:00:00Z', ...over,
});
let list: object[] | Error;
let root: Root;
let host: HTMLDivElement;
let router: ReturnType<typeof createMemoryRouter>;
const render = async (entry: string | { pathname: string; state: unknown } = '/clients') => {
  host = document.body.appendChild(document.createElement('div'));
  root = createRoot(host);
  router = createMemoryRouter([{ path: '/clients/*', element: h(Clients) }], { initialEntries: [entry] });
  await act(async () => root.render(h(RouterProvider, { router })));
};
beforeEach(() => {
  user = { id: 1, name: 'Oybek', role: 'ADMIN' };
  list = [row(1, { balance: 720 }), row(2, { balance: -300 }), row(3)];
  vi.mocked(apiClient.get).mockReset().mockImplementation(async (url: string) => {
    if (url === '/clients/summary') return { data: { totalClients: 3, debtors: 1, usd: { debt: 720, deal: 5000 }, uzs: { debt: 0, deal: 0 } } };
    if (url !== '/clients') return { data: [] };
    if (list instanceof Error) throw list;
    return { data: { data: list, total: list.length, totalPages: 1 } };
  });
  vi.mocked(apiClient.post).mockReset().mockResolvedValue({ data: { id: 77 } });
  vi.mocked(apiClient.put).mockReset().mockResolvedValue({ data: {} });
});
afterEach(async () => { await act(async () => root.unmount()); host.remove(); });

const text = () => document.body.textContent!.replace(/\s/g, ' ');
const button = (name: string) => {
  const found = [...document.querySelectorAll('button')].find((b) => (b.getAttribute('aria-label') ?? b.textContent!.trim()) === name);
  if (!found) throw new Error(`Tugma topilmadi: ${name}`);
  return found;
};
const click = (el: HTMLElement) => act(async () => el.click());
const opened = () => document.querySelector<HTMLElement>('[data-window]')?.dataset;

describe("ro'yxat", () => {
  it("dollarli mijoz dollarda, ortiqcha to'lagan mijoz avans bilan chiqadi", async () => {
    await render();
    expect(text()).not.toContain('UZS');
    expect(text()).toMatch(/Avans .*300/);
    expect(text()).toContain("Qarz yo'q");
  });
  it("yuklanmasa \"mijoz yo'q\" demaydi, qayta urinish bor", async () => {
    list = new Error('tarmoq');
    await render();
    expect(text()).toContain("Mijozlarni yuklab bo'lmadi");
    list = [row(1)];
    await click(button('Qayta urinish'));
    expect(text()).toContain('Mijoz 1');
  });
});

describe('manzil', () => {
  it("lid kartasidan ochilgan formada lid ma'lumoti turadi; saqlangach lid shu mijozga bog'lanadi", async () => {
    await render({ pathname: '/clients/new', state: { openAddForm: true, fromLead: true, leadData: { id: 5, companyName: 'Iqbol', phone: '901112233', inn: '123456789' } } });
    expect([...document.querySelectorAll<HTMLInputElement>('form input')].slice(0, 3).map((i) => i.value)).toEqual(['Iqbol', '901112233', '123456789']);
    await click(button("Mijoz qo'shish"));
    expect(vi.mocked(apiClient.post).mock.calls[0]).toEqual(['/clients', expect.objectContaining({ name: 'Iqbol', phone: '901112233', inn: '123456789', dealAmount: null, dealAmountCurrency: 'UZS' })]);
    expect(apiClient.put).toHaveBeenCalledWith('/leads/5', { stage: 'CLOSED_WON', clientId: 77 });
    expect(opened()).toMatchObject({ window: '77' });
  });
  it('tahrirlash havolasi mijoz oynasini tahrirlash bilan ochadi', async () => {
    await render('/clients/2/edit');
    expect(opened()).toMatchObject({ window: '2', editing: 'true' });
  });
  it('xodim yangi mijoz va tahrirlash havolasidan forma ocholmaydi', async () => {
    user = { id: 2, name: 'Ali', role: 'MANAGER' };
    await render('/clients/new');
    expect(document.querySelector('form')).toBeNull();
    await act(async () => { await router.navigate('/clients/2/edit'); });
    expect(opened()?.editing).toBeUndefined();
  });
});
