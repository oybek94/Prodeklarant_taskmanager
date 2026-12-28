// @vitest-environment jsdom
import { act, createElement as h } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import toast from 'react-hot-toast';
import { RouterProvider, createMemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import apiClient from '../../lib/api';
import { setConfirmHandler } from '../../lib/confirmAction';
import { unnamedControls } from '../../test-controls';
import ClientWindow from './ClientWindow';
import type { ClientDetail } from './clientTypes';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
vi.mock('../../lib/api', () => ({ default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() } }));
vi.mock('../tasks/TaskProcessModal', () => ({ default: () => null }));
let user = { id: 1, name: 'Oybek', role: 'ADMIN' };
vi.mock('../../contexts/AuthContext', () => ({ useAuth: () => ({ user }) }));

const makeClient = (over: Partial<ClientDetail> = {}): ClientDetail => ({
  id: 5, name: 'Iqbol', phone: '90 123 45 67', inn: '123456789', assignedUserId: null, assignedUser: null, dealAmount: '220', dealAmountCurrency: 'USD', balanceCurrency: 'USD',
  contractPaymentType: 'CASH_ALL_INCLUSIVE', serviceFeeTransferUzs: null, initialDebt: '1000', initialDebtCurrency: 'USD', creditType: null, creditLimit: null, creditStartDate: null,
  defaultAfterHoursPayer: 'CLIENT', emailSubjectInvoiceOnly: false, createdAt: '2026-01-10T05:00:00Z',
  tasks: [{ id: 1, title: 'Ish', status: 'TAYYOR', createdAt: '2026-12-01T05:00:00Z', branch: null }], transactions: [],
  stats: { totalDealAmount: 220, totalIncome: 500, initialDebt: 1000, balance: 720, totalTasks: 1, tasksByBranch: { Unknown: 1 }, tasksWithPsr: 0, overCredit: false }, ...over,
});
const contract = { id: 9, contractNumber: '12', contractDate: '2026-03-01T00:00:00Z', sellerName: 'Sotuvchi', buyerName: 'Xaridor', sellerLegalAddress: 'Oltiariq', buyerAddress: 'Moskva', destinationCountry: 'РОССИЯ', supplierDirector: 'Karimov A.' };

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
  const router = createMemoryRouter([{ path: '*', element: h(ClientWindow, { clientId: 5, onClose, onChanged, ...props }) }]);
  await act(async () => root.render(h(RouterProvider, { router })));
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
  it("ro'yxatda usuli ko'rinadi va tuzatiladi; tegilmagan summa va vaqt o'zgarmaydi", async () => {
    client = makeClient({ transactions: [
      { id: 7, amount: '1500000.50', currency: 'UZS', date: '2026-12-01T09:30:00.000Z', comment: 'Avans', paymentMethod: 'CASH' },
      { id: 8, amount: '500', currency: 'USD', date: '2025-12-01T09:30:00.000Z', paymentMethod: null },
    ] });
    await render();
    await click(button(/^To'lovlar/));
    expect(text()).toContain('Naqd, 01.12.2026');
    // Dollardagi eski to'lov so'mga aylanib ketmasin
    expect(buttons().filter((b) => nameOf(b).startsWith('Tuzatish'))).toHaveLength(1);
    await click(button(/^Tuzatish/));
    await click(button('Karta'));
    await click(button('Saqlash'));
    expect(vi.mocked(apiClient.put).mock.calls).toEqual([['/transactions/7', { type: 'INCOME', clientId: 5, amount: 1_500_000.5, currency: 'UZS', date: '2026-12-01T09:30:00.000Z', comment: 'Avans', paymentMethod: 'CARD' }]]);
    expect(apiClient.post).not.toHaveBeenCalled();
    expect(calls('/clients/5')).toBe(2);
  });
});

describe('shartnoma', () => {
  it("saqlangach shartnomalar bo'limida qolinadi", async () => {
    await render();
    await click(button(/^Shartnomalar/));
    await click(button(/^№ 12.*Sotuvchi/));
    await click(button('Saqlash'));
    expect(apiClient.put).toHaveBeenCalledWith('/contracts/9', expect.objectContaining({ clientId: 5, contractNumber: '12' }));
    expect(document.getElementById('contract-form')).toBeNull();
    expect(pressed()).toContain('Shartnomalar');
  });
  it("nusxa darhol tahrirlashga ochiladi, saqlanmaguncha yaratilmaydi", async () => {
    await render();
    await click(button(/^Shartnomalar/));
    await click(button('№ 12: nusxa olish'));
    expect(asked).toEqual([]);
    expect(apiClient.post).not.toHaveBeenCalled();
    expect(text()).toContain('Shartnoma nusxasi');
    expect(field('Shartnoma raqami').value).toBe('12');
  });
  it("invoysi bor shartnomada o'chirish tugmasi yo'q, invoyslar soni yozilgan", async () => {
    contracts = [{ ...contract, invoicesCount: 3 }, { ...contract, id: 10, contractNumber: '14', invoicesCount: 0 }];
    await render();
    await click(button(/^Shartnomalar/));
    expect(text()).toContain('3 ta invoys');
    expect(text()).not.toContain('0 ta invoys');
    expect(buttons().map(nameOf).filter((name) => name.endsWith("o'chirish"))).toEqual(["№ 14: o'chirish"]);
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
  beforeEach(() => { vi.useFakeTimers({ now: new Date('2026-12-28T10:00:00'), toFake: ['Date'] }); });
  afterEach(() => { vi.useRealTimers(); });
  const task = (id: number, createdAt: string, branch: string) => ({ id, title: `Ish ${id}`, status: 'YAKUNLANDI', createdAt, branch: { name: branch } });
  const titles = () => [...document.querySelectorAll('li button span.block:first-child')].map((el) => el.textContent);

  it("oy ustuni bosilsa ro'yxat o'sha oyniki bo'ladi, qayta bosilsa hammasi", async () => {
    client = makeClient({ tasks: [task(1, '2026-12-01T10:00:00', 'Toshkent'), task(2, '2026-10-05T10:00:00', 'Oltiariq')] });
    await render();
    await click(button(/^Ishlar/));
    expect(titles()).toEqual(['Ish 1', 'Ish 2']);
    await click(button('okt 2026: 1 ta ish'));
    expect(titles()).toEqual(['Ish 2']);
    expect(button('okt 2026: 1 ta ish').getAttribute('aria-pressed')).toBe('true');
    await click(button('okt 2026: 1 ta ish'));
    expect(titles()).toHaveLength(2);
  });
  it("grafik, filiallar va ro'yxatdagi sonlar bir-biriga mos", async () => {
    client = makeClient({ tasks: [task(1, '2026-12-01T10:00:00', 'Toshkent'), task(2, '2026-12-05T10:00:00', 'Oltiariq'), task(3, '2026-12-06T10:00:00', 'Oltiariq'), task(4, '2026-11-06T10:00:00', 'Oltiariq')] });
    await render();
    await click(button(/^Ishlar/));
    expect(button('dek 2026: 3 ta ish')).toBeTruthy();
    await click(button('Toshkent 1'));
    expect(titles()).toEqual(['Ish 1']);
    await click(button('dek 2026: 1 ta ish'));
    expect(titles()).toEqual(['Ish 1']);
    await click(button('Oltiariq 2'));
    expect(titles()).toEqual(['Ish 2', 'Ish 3']);
    expect(button('noy 2026: 1 ta ish')).toBeTruthy();
  });
});

describe('oyna', () => {
  it("bo'lim almashsa qidiruv joyida qoladi", async () => {
    contracts = Array.from({ length: 5 }, (_, i) => ({ ...contract, id: i + 1, contractNumber: `A${i}` }));
    await render();
    await click(button(/^Shartnomalar/));
    const search = () => document.querySelector<HTMLInputElement>('input[type="search"]')!;
    await type(search(), 'A3');
    await click(button('Umumiy'));
    await click(button(/^Shartnomalar/));
    expect(search().value).toBe('A3');
  });
  it("yangilash uzilsa eski raqamlar ekani aytiladi, qayta urinsa yo'qoladi", async () => {
    await render();
    client = new Error('tarmoq'); contracts = new Error('tarmoq');
    await click(button("To'lov qabul qilish"));
    await type(field("Summa, so'm"), '1000');
    await click(button('Qabul qilish'));
    expect(text()).toContain("Yangilab bo'lmadi");
    client = makeClient(); contracts = [contract];
    await click(button('Qayta urinish'));
    expect(text()).not.toContain("Yangilab bo'lmadi");
  });
  it("tahrirlash havolasi faqat formani ochadi, yopilsa ro'yxatga qaytadi", async () => {
    await render({ startEditing: true });
    expect([...document.querySelectorAll('[role="dialog"]')].map((el) => el.getAttribute('aria-label'))).toEqual(['Mijozni tahrirlash']);
    await click(button('Bekor qilish'));
    expect(onClose).toHaveBeenCalledOnce();
  });
  it("xodimga ham qo'ng'iroq tugmasi bor; ma'lumot kelguncha sarlavhada mijoz nomi", async () => {
    user = { id: 2, name: 'Ali', role: 'DEKLARANT' };
    vi.mocked(apiClient.get).mockImplementation(() => new Promise(() => {}));
    await render({ clientName: 'Iqbol' });
    expect(document.querySelector('h2')!.textContent).toBe('Iqbol');
    await act(async () => root.unmount()); host.remove();
    vi.mocked(apiClient.get).mockImplementation(async (url: string) => ({ data: url === '/clients/5' ? client : [] }));
    await render();
    expect(document.querySelector('a[aria-label^="Qo\'ng\'iroq qilish"]')!.getAttribute('href')).toMatch(/^tel:/);
  });
  it("qarz qolgan bo'lsa \"100%\" yozilmaydi", async () => {
    client = makeClient({ stats: { ...makeClient().stats, totalDealAmount: 1000, initialDebt: 0, totalIncome: 996, balance: 4 } });
    await render();
    expect(text()).toContain("To'langan, 99%");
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
