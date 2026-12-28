// @vitest-environment jsdom
import { act, createElement as h } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import toast from 'react-hot-toast';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import apiClient from '../../lib/api';
import { setConfirmHandler } from '../../lib/confirmAction';
import { unnamedControls } from '../../test-controls';
import ClientWindow from './ClientWindow';
import type { ClientDetail } from './clientTypes';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
vi.mock('../../lib/api', () => ({ default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() } }));
vi.mock('../tasks/TaskProcessModal', () => ({ default: () => null }));
vi.mock('./ContractWorkspaceModal', () => ({ default: ({ form, onSubmit }: { form: { contractNumber: string }; onSubmit: (e: { preventDefault: () => void }) => void }) => h('section', { 'data-contract': form.contractNumber }, h('button', { onClick: () => onSubmit({ preventDefault: () => {} }) }, 'Shartnomani saqlash')) }));
let user = { id: 1, name: 'Oybek', role: 'ADMIN' };
vi.mock('../../contexts/AuthContext', () => ({ useAuth: () => ({ user }) }));

const makeClient = (over: Partial<ClientDetail> = {}): ClientDetail => ({
  id: 5, name: 'Iqbol', phone: '90 123 45 67', inn: '123456789', assignedUserId: null, assignedUser: null, dealAmount: '220', dealAmountCurrency: 'USD', balanceCurrency: 'USD',
  contractPaymentType: 'CASH_ALL_INCLUSIVE', serviceFeeTransferUzs: null, initialDebt: '1000', initialDebtCurrency: 'USD', creditType: null, creditLimit: null, creditStartDate: null,
  defaultAfterHoursPayer: 'CLIENT', emailSubjectInvoiceOnly: false, createdAt: '2026-01-10T05:00:00Z',
  tasks: [{ id: 1, title: 'Ish', status: 'TAYYOR', createdAt: '2026-12-01T05:00:00Z', branch: null }], transactions: [],
  stats: { totalDealAmount: 220, totalIncome: 500, initialDebt: 1000, balance: 720, totalTasks: 1, tasksByBranch: { Unknown: 1 }, tasksWithPsr: 0, overCredit: false }, ...over,
});
const contract = { id: 9, contractNumber: '12', contractDate: '2026-03-01T00:00:00Z', sellerName: 'Sotuvchi', buyerName: 'Xaridor' };

let client: ClientDetail | Error;
let contracts: object[] | Error;
let fullContract: object | Error;
let root: Root;
let host: HTMLDivElement;
let asked: string[];
const onClose = vi.fn();
const onChanged = vi.fn();
const render = async (props: object = {}) => {
  host = document.body.appendChild(document.createElement('div'));
  root = createRoot(host);
  await act(async () => root.render(h(MemoryRouter, null, h(ClientWindow, { clientId: 5, onClose, onChanged, ...props }))));
};
beforeEach(() => {
  user = { id: 1, name: 'Oybek', role: 'ADMIN' };
  client = makeClient(); contracts = [contract]; fullContract = contract; asked = [];
  onClose.mockReset(); onChanged.mockReset();
  setConfirmHandler(async ({ title }) => { asked.push(title); return true; });
  vi.mocked(apiClient.get).mockReset().mockImplementation(async (url: string) => {
    const answer = url === '/clients/5' ? client : url.startsWith('/contracts/client/') ? contracts : url === '/contracts/9' ? fullContract : url.includes('agreements') ? { items: [] } : [];
    if (answer instanceof Error) throw answer;
    return { data: answer };
  });
  for (const method of ['post', 'put', 'patch', 'delete'] as const) vi.mocked(apiClient[method]).mockReset().mockResolvedValue({ data: {} });
});
afterEach(async () => { await act(async () => root.unmount()); host.remove(); setConfirmHandler(null); vi.restoreAllMocks(); });

const buttons = () => [...document.querySelectorAll('button')];
const nameOf = (b: HTMLElement) => b.getAttribute('aria-label') ?? b.textContent!.trim();
const button = (name: string | RegExp) => {
  const found = buttons().filter((b) => (typeof name === 'string' ? nameOf(b) === name : name.test(nameOf(b)))).at(-1);
  if (!found) throw new Error(`Tugma topilmadi: ${name}`);
  return found;
};
const click = (el: HTMLElement) => act(async () => el.click());
const field = (label: string) => {
  const found = [...document.querySelectorAll('label')].find((l) => l.textContent!.replace('*', '').trim() === label);
  if (!found) throw new Error(`Maydon topilmadi: ${label}`);
  return (found.control ?? document.getElementById(found.htmlFor)) as HTMLInputElement;
};
const type = (el: HTMLInputElement | HTMLSelectElement, value: string) => act(async () => {
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value')!.set!.call(el, value);
  el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }));
});
const text = () => document.body.textContent!.replace(/\s/g, ' ');
const pressed = () => buttons().find((b) => b.getAttribute('aria-pressed') === 'true' && b.closest('[aria-label="Mijoz bo\'limlari"]'))?.textContent;
const calls = (url: string) => vi.mocked(apiClient.get).mock.calls.filter(([u]) => u === url).length;

describe('hisob', () => {
  it("dollar dollar bo'lib chiqadi va eski qarz ham ko'rinadi: 220 + 1000 − 500 = 720", async () => {
    await render();
    expect(text()).not.toContain('UZS');
    for (const sum of ['220', '1 000', '500', '720']) expect(text().replace(/[,\u00a0]/g, ' ')).toContain(sum);
    expect(text()).toContain('Eski qarz');
    expect(unnamedControls(document.body)).toEqual([]);
  });
  it('ortiqcha to‘lov — avans', async () => {
    client = makeClient({ stats: { ...makeClient().stats, balance: -300 } });
    await render();
    expect(text()).toContain('Avans');
  });
  it('nasiya limiti dollarda yoziladi, oshgani belgilanadi', async () => {
    client = makeClient({ creditType: 'AMOUNT', creditLimit: '500', creditStartDate: '2026-02-01T00:00:00Z', stats: { ...makeClient().stats, overCredit: true } });
    await render();
    expect(text()).toContain('Nasiya limitidan oshgan');
    expect(text()).toMatch(/Limit.{0,3}\$\s?500/);
  });
  it("xodimga summa, to'lov va tahrirlash ko'rinmaydi", async () => {
    user = { id: 2, name: 'Ali', role: 'DEKLARANT' };
    await render();
    expect(pressed()).toContain('Shartnomalar');
    await click(button('Umumiy'));
    expect(text()).not.toMatch(/Bir ish narxi|Eski qarz|Jami hisoblangan|\*\*\*/);
    expect(buttons().map(nameOf)).not.toEqual(expect.arrayContaining(["To'lov qabul qilish"]));
    expect(buttons().some((b) => nameOf(b) === 'Tahrirlash' || nameOf(b).startsWith("To'lovlar"))).toBe(false);
  });
});

describe("to'lov", () => {
  it("doim so'mda ketadi; bo'lim o'zgarmaydi, raqamlar yangilanadi", async () => {
    const success = vi.spyOn(toast, 'success');
    await render();
    await click(button(/^To'lovlar/));
    await click(button("To'lov qabul qilish"));
    expect(text()).toContain("to'lov sanasidagi kurs");
    await type(field("Summa, so'm"), '1500000');
    await click(button('Qabul qilish'));
    expect(vi.mocked(apiClient.post).mock.calls).toEqual([['/transactions', expect.objectContaining({ type: 'INCOME', clientId: 5, amount: 1_500_000, currency: 'UZS', paymentMethod: 'CASH' })]]);
    expect(success).toHaveBeenCalledWith("To'lov qabul qilindi");
    expect(pressed()).toContain("To'lovlar");
    expect(calls('/clients/5')).toBe(2);
    expect(onChanged).toHaveBeenCalledOnce();
  });
  it('summasiz yuborilmaydi', async () => {
    await render();
    await click(button("To'lov qabul qilish"));
    await click(button('Qabul qilish'));
    expect(text()).toContain('Summani yozing');
    expect(apiClient.post).not.toHaveBeenCalled();
  });
});

describe('shartnoma', () => {
  it("yuklanmasa forma ochilmaydi: bo'sh forma shartnoma ustidan saqlanib ketmaydi", async () => {
    fullContract = new Error('500');
    await render({ contractId: 9 });
    expect(document.querySelector('[data-contract]')).toBeNull();
    expect(text()).toContain("Shartnomani yuklab bo'lmadi");
    fullContract = contract;
    await click(button('Qayta urinish'));
    expect(document.querySelector('[data-contract="12"]')).not.toBeNull();
  });
  it("saqlangach shartnomalar bo'limida qolinadi", async () => {
    await render();
    await click(button(/^Shartnomalar/));
    await click(button(/^№ 12.*Sotuvchi/));
    await click(button('Shartnomani saqlash'));
    expect(apiClient.put).toHaveBeenCalledWith('/contracts/9', expect.objectContaining({ clientId: 5, contractNumber: '12' }));
    expect(document.querySelector('[data-contract]')).toBeNull();
    expect(pressed()).toContain('Shartnomalar');
  });
  it("ro'yxat kelmasa \"shartnoma yo'q\" demaydi", async () => {
    contracts = new Error('500');
    await render();
    await click(button('Shartnomalar'));
    expect(text()).toContain("Shartnomalarni yuklab bo'lmadi");
  });
});

describe('tahrirlash', () => {
  it("telefonni o'chirsa bo'ladi, qolganiga tegilmaydi", async () => {
    await render({ startEditing: true });
    await type(field('Telefon'), '');
    await click(button('Saqlash'));
    expect(vi.mocked(apiClient.patch).mock.calls).toEqual([['/clients/5', { phone: null }]]);
    expect(onChanged).toHaveBeenCalledOnce();
  });
  it("eski qarz valyutasi ko'rinib turadi; so'mdagi summa dollarda saqlanmaydi", async () => {
    await render({ startEditing: true });
    expect(field("Eski qarz (dasturgacha bo'lgan)").value).toBe('1 000');
    expect(document.querySelector<HTMLSelectElement>('[aria-label^="Eski qarz"]')!.value).toBe('USD');
    await type(field("Eski qarz (dasturgacha bo'lgan)"), '5000000');
    await click(button('Saqlash'));
    expect(text()).toContain("So'mda bo'lsa");
    expect(apiClient.patch).not.toHaveBeenCalled();
    await type(document.querySelector<HTMLSelectElement>('[aria-label^="Eski qarz"]')!, 'UZS');
    await click(button('Saqlash'));
    expect(vi.mocked(apiClient.patch).mock.calls[0][1]).toEqual({ initialDebt: 5_000_000, initialDebtCurrency: 'UZS' });
  });
});

describe('ulanishlar', () => {
  const connections = (portal: () => object) => {
    const base = vi.mocked(apiClient.get).getMockImplementation()!;
    vi.mocked(apiClient.get).mockImplementation(async (url: string) => {
      if (url === '/clients/5/portal-access') return { data: portal() };
      if (url === '/clients/5/bot-link') return { data: { linked: true, code: null, codeExpiresAt: null } };
      if (url === '/clients/5/econtract') return { data: { clientIp: null, accounts: [{ id: 3, companyName: 'Iqbol MChJ', companyInn: null, username: 'iqbol', lastError: 'AUTH', snapshotAt: null }] } };
      return base(url);
    });
  };
  it("yuklanmagan karta yo'qolmaydi, qayta urinish bor", async () => {
    let down = true;
    connections(() => { if (down) throw new Error('500'); return { login: '901234567', loginValid: true, hasPassword: false }; });
    await render();
    await click(button('Ulanishlar'));
    expect(text()).toContain("Holatini bilib bo'lmadi");
    down = false;
    await click(button('Qayta urinish'));
    expect(text()).toContain('Kirish berilmagan');
    expect(text()).toContain('Login yoki parol rad etildi');
    expect(unnamedControls(document.body)).toEqual([]);
  });
  it("yangi parol so'ralib yaratiladi; keyingi yangilash uzilsa ham ekranda qoladi", async () => {
    let down = false;
    connections(() => { if (down) throw new Error('500'); return { login: '901234567', loginValid: true, hasPassword: true }; });
    vi.mocked(apiClient.post).mockImplementation(async () => { down = true; return { data: { login: '901234567', password: 'abc-123' } }; });
    await render();
    await click(button('Ulanishlar'));
    await click(button('Yangi parol yaratish'));
    expect(asked).toEqual(['Yangi parol yaratilsinmi?']);
    expect(text()).toContain('abc-123');
  });
});

describe('ishlar', () => {
  it("oy ustuni bosilsa ro'yxat o'sha oyniki bo'ladi, qayta bosilsa hammasi", async () => {
    client = makeClient({ tasks: [...makeClient().tasks, { id: 2, title: 'Eski ish', status: 'YAKUNLANDI', createdAt: '2026-10-05T05:00:00Z', branch: { name: 'Oltiariq' } }] });
    const base = vi.mocked(apiClient.get).getMockImplementation()!;
    vi.mocked(apiClient.get).mockImplementation(async (url: string) => (url.endsWith('/monthly-tasks') ? { data: [{ month: 'okt 2026', count: 1, year: 2026, monthIndex: 9 }, { month: 'dek 2026', count: 1, year: 2026, monthIndex: 11 }] } : base(url)));
    await render();
    await click(button(/^Ishlar/));
    const titles = () => [...document.querySelectorAll('li')].map((li) => li.querySelector('button span')!.textContent);
    expect(titles()).toEqual(['Ish', 'Eski ish']);
    await click(button('okt 2026: 1 ta ish'));
    expect(titles()).toEqual(['Eski ish']);
    expect(button('okt 2026: 1 ta ish').getAttribute('aria-pressed')).toBe('true');
    await click(button('okt 2026: 1 ta ish'));
    expect(titles()).toHaveLength(2);
  });
});

describe('xatolar va o‘chirish', () => {
  it("mijoz yuklanmasa qayta urinish chiqadi", async () => {
    client = new Error('tarmoq');
    await render();
    expect(text()).toContain("Mijozni yuklab bo'lmadi");
    client = makeClient();
    await click(button('Qayta urinish'));
    expect(document.querySelector('h2')!.textContent).toBe('Iqbol');
  });
  it("tarixi bor mijozda o'chirish yo'q; bo'sh mijozda nomi bilan so'raladi", async () => {
    await render();
    expect(buttons().some((b) => nameOf(b) === "Mijozni o'chirish")).toBe(false);
    await act(async () => root.unmount()); host.remove();
    client = makeClient({ tasks: [] }); contracts = [];
    await render();
    await click(button("Mijozni o'chirish"));
    expect(asked).toEqual(["«Iqbol» o'chirilsinmi?"]);
    expect(apiClient.delete).toHaveBeenCalledWith('/clients/5');
    expect(onClose).toHaveBeenCalledOnce();
  });
});
