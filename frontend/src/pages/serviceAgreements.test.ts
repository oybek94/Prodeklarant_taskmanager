// @vitest-environment jsdom
import { act, createElement as h } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import toast from 'react-hot-toast';
import { RouterProvider, createMemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import apiClient from '../lib/api';
import { setConfirmHandler } from '../lib/confirmAction';
import { newAgreement } from '../features/serviceAgreement/agreementForm';
import type { ServiceAgreement } from '../features/serviceAgreement/types';
import { renderAgreementPdf } from '../features/serviceAgreement/pdf/renderAgreementPdf';
import { controlName, unnamedControls } from '../test-controls';
import ServiceAgreementEditor from './ServiceAgreementEditor';
import ServiceAgreements from './ServiceAgreements';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
vi.mock('../lib/api', () => ({ default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() } }));
vi.mock('../features/serviceAgreement/pdf/renderAgreementPdf', () => ({ renderAgreementPdf: vi.fn(async () => new Blob(['pdf'])) }));

const company = { name: 'PRODEKLARANT', inn: '311953399', director: 'Tursunboyev O.', legalAddress: 'Oltiariq', bankName: 'Universalbank', bankAccount: '2020', mfo: '00973', phone: '+998911187007', email: 'a@b.uz' };
const card = (id: number, name: string) => ({ id, name, inn: `30000000${id}`, address: `${name} manzili`, bankName: `${name} banki`, bankAccount: `2020${id}`, email: null, phone: null, director: `${name} direktori`, mfo: '00491', oked: null });
const saved: ServiceAgreement = {
  ...newAgreement('2026-03-12', '2026/014'), id: 5, clientId: 1, status: 'ACTIVE', customerName: 'Alfa', customerInn: '300000001', customerRequisites: 'Банк: Alfa banki',
  executorName: 'PRODEKLARANT', paymentModel: 'MONTHLY', monthlyDueDay: 10, creditLimit: '20000000',
};
const summary = (id: number, status: ServiceAgreement['status'], extra: Partial<ServiceAgreement> = {}) => ({ ...saved, id, status, agreementNumber: `2026/0${id}`, customerName: `Korxona ${id}`, ...extra });
const failure = (status?: number, error?: string) => Object.assign(new Error('x'), { name: 'AxiosError', request: {}, response: status ? { status, data: { error } } : undefined });

let answers: Record<string, unknown>;
let root: Root;
let host: HTMLDivElement;
let router: ReturnType<typeof createMemoryRouter>;
let asked: string[];
let agree: boolean;

const settle = () => act(async () => { await new Promise((done) => setTimeout(done, 20)); });
const open = async (...entries: string[]) => {
  host = document.body.appendChild(document.createElement('div'));
  root = createRoot(host);
  router = createMemoryRouter([
    { path: '/shartnomalar', element: h(ServiceAgreements) },
    { path: '/shartnomalar/yangi', element: h(ServiceAgreementEditor) },
    { path: '/shartnomalar/:id', element: h(ServiceAgreementEditor) },
    { path: '*', element: h('p', null, 'boshqa sahifa') },
  ], { initialEntries: entries, initialIndex: entries.length - 1 });
  await act(async () => root.render(h(RouterProvider, { router })));
  await settle();
};
beforeEach(() => {
  asked = []; agree = true;
  sessionStorage.clear();
  window.matchMedia = vi.fn((query: string) => ({ matches: false, media: query, addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn() })) as never;
  Object.defineProperty(window, 'innerWidth', { value: 1400, configurable: true });
  Element.prototype.scrollIntoView = vi.fn();
  URL.createObjectURL = vi.fn(() => 'blob:x');
  URL.revokeObjectURL = vi.fn();
  vi.mocked(renderAgreementPdf).mockClear();
  setConfirmHandler(async ({ title }) => { asked.push(title); return agree; });
  answers = {
    '/bxm/current': { amountUzs: '412000' },
    '/clients': [{ id: 1, name: 'Alfa' }, { id: 2, name: 'Beta' }],
    '/clients/1/requisites': card(1, 'Alfa'),
    '/clients/2/requisites': card(2, 'Beta'),
    '/company-settings/requisites': company,
    '/service-agreements/next-number': { agreementNumber: '2026/015' },
    '/service-agreements/5': saved,
    '/service-agreements': { items: [summary(11, 'ACTIVE'), summary(12, 'DRAFT'), summary(13, 'TERMINATED')], total: 3, counts: { ACTIVE: 1, DRAFT: 1, TERMINATED: 1 } },
  };
  vi.mocked(apiClient.get).mockReset().mockImplementation(async (url: string) => {
    if (answers[url] instanceof Error) throw answers[url];
    return { data: answers[url] };
  });
  // Prisma Decimal JSON'da matn bo'lib keladi
  const echo = async (url: string, body: unknown) => ({
    data: {
      ...saved,
      ...Object.fromEntries(Object.entries(body as object).map(([key, value]) => [key, /^(creditLimit|mainTariff|perAmountThreshold)/.test(key) && value !== null ? String(value) : value])),
      id: Number(url.split('/')[2]) || 77,
    },
  });
  vi.mocked(apiClient.post).mockReset().mockImplementation(echo as never);
  vi.mocked(apiClient.patch).mockReset().mockImplementation(echo as never);
  vi.mocked(apiClient.delete).mockReset().mockResolvedValue({ data: null });
});
afterEach(async () => { await act(async () => root.unmount()); host.remove(); setConfirmHandler(null); vi.restoreAllMocks(); });

const text = () => document.body.textContent!.replace(/\s/g, ' ');
const named = <T extends HTMLElement>(selector: string, name: string | RegExp) => {
  const el = [...document.querySelectorAll<T>(selector)].find((node) => (typeof name === 'string' ? controlName(node) === name : name.test(controlName(node))));
  if (!el) throw new Error(`Topilmadi: ${name}`);
  return el;
};
const button = (name: string | RegExp) => named<HTMLButtonElement>('button', name);
const field = (name: string | RegExp) => named<HTMLInputElement>('input, textarea', name);
const click = async (el: HTMLElement) => { await act(async () => el.click()); await settle(); };
const type = (el: HTMLInputElement, value: string) => act(async () => {
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value')!.set!.call(el, value);
  el.dispatchEvent(new Event('input', { bubbles: true }));
});
const press = (el: HTMLElement, key: string) => act(async () => { el.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })); });
const pick = async (name: string) => {
  await click(field('Mijoz'));
  await click([...document.querySelectorAll<HTMLElement>('[role="option"]')].find((option) => option.textContent === name)!);
};
const radio = (name: RegExp) => click(named<HTMLInputElement>('input[type="radio"]', name));
const sent = (method: 'post' | 'patch') => vi.mocked(apiClient[method]).mock.lastCall![1] as Record<string, unknown> & { tariffs: { bhm: number }[] };

describe('shartnoma oynasi', () => {
  it("mijoz almashsa hamma rekvizit yangisiniki bo'ladi", async () => {
    await open('/shartnomalar/yangi');
    await pick('Alfa');
    await pick('Beta');
    expect(asked).toEqual([]);
    expect(field('Korxona nomi').value).toBe('Beta');
    expect(field('Rekvizitlar').value).toContain('Beta banki');
    expect(field('Rekvizitlar').value).not.toContain('Alfa');
  });

  it("qo'lda yozilgan rekvizit so'ramasdan almashtirilmaydi, rad etilsa mijoz ham o'zgarmaydi", async () => {
    await open('/shartnomalar/yangi');
    await pick('Alfa');
    await type(field('Rekvizitlar'), "Банк: qo'lda yozilgan");
    agree = false;
    await pick('Beta');
    expect(asked).toHaveLength(1);
    expect([field('Mijoz').value, field('Korxona nomi').value, field('Rekvizitlar').value]).toEqual(['Alfa', 'Alfa', "Банк: qo'lda yozilgan"]);
    agree = true;
    await pick('Beta');
    expect([field('Mijoz').value, field('Rekvizitlar').value.includes('Beta banki')]).toEqual(['Beta', true]);
  });

  it("tozalangan limit bazada ham tozalanadi, oldindan to'lovda limit qolmaydi", async () => {
    await open('/shartnomalar/5');
    expect(field(/^Kredit limiti/).value).toBe('20 000 000');
    await type(field(/^Kredit limiti/), '');
    await click(button('Saqlash'));
    expect(sent('patch').creditLimit).toBeNull();
    await type(field(/^Kredit limiti/), '5 000 000');
    await radio(/^Oldindan/);
    await click(button('Saqlash'));
    expect(sent('patch')).toMatchObject({ creditLimit: null, paymentModel: 'PREPAID' });
  });

  it('tarifni vergul bilan yozsa ham tushunadi, bo\'sh va nol tarif saqlanmaydi', async () => {
    await open('/shartnomalar/5');
    const tariff = () => field(/BYuD tarifi/);
    for (const wrong of ['', '0']) {
      await type(tariff(), wrong);
      await click(button('Saqlash'));
      expect(tariff().getAttribute('aria-invalid')).toBe('true');
    }
    expect(apiClient.patch).not.toHaveBeenCalled();
    await type(tariff(), '1,5');
    await click(button('Saqlash'));
    expect(sent('patch')).toMatchObject({ mainTariffBhm: 1.5, tariffs: [{ bhm: 1.5 }] });
  });

  it("hamma xato birdan ko'rsatiladi va birinchisiga o'tiladi", async () => {
    await open('/shartnomalar/yangi');
    await radio(/^Ish soni/);
    await click(button('Saqlash'));
    const invalid = [...document.querySelectorAll('[aria-invalid="true"]')].map(controlName);
    expect(invalid).toEqual(['Mijoz', 'Korxona nomi', 'Nechta ishdan keyin', 'Necha bank kuni ichida']);
    expect(document.activeElement).toBe(field('Mijoz'));
    expect(apiClient.post).not.toHaveBeenCalled();
  });

  it("band raqam o'z maydonida ko'rsatiladi", async () => {
    await open('/shartnomalar/5');
    vi.mocked(apiClient.patch).mockRejectedValue(failure(409));
    await type(field('Shartnoma raqami'), '2026/001');
    await click(button('Saqlash'));
    expect(text()).toContain('Bu raqam band');
    expect(document.activeElement).toBe(field('Shartnoma raqami'));
    await type(field('Shartnoma raqami'), '2026/002');
    expect(text()).not.toContain('Bu raqam band');
  });

  it("yangi shartnomada holat tanlanadi, saqlangach qayta so'ralmaydi", async () => {
    await open('/shartnomalar/yangi');
    expect(field('Shartnoma raqami').value).toBe('2026/015');
    expect(text()).toContain('faqat faol shartnoma raqami');
    await pick('Alfa');
    await radio(/^Faol/);
    await click(button('Saqlash'));
    expect(sent('post')).toMatchObject({ status: 'ACTIVE', executorName: 'PRODEKLARANT', clientId: 1 });
    expect(router.state.location.pathname).toBe('/shartnomalar/77');
    expect(asked).toEqual([]);
    expect(vi.mocked(apiClient.get).mock.calls.map(([url]) => url)).not.toContain('/service-agreements/77');
    expect(button('Saqlangan').disabled).toBe(true);
    // Faol shartnoma qoralamaga qaytmaydi
    expect(document.querySelector('input[type="radio"]')).not.toBeNull();
    expect(text()).not.toContain('Qoralama');
  });

  it("saqlanmagan o'zgarish bilan menyu yoki orqaga orqali chiqishdan oldin so'raydi", async () => {
    await open('/clients', '/shartnomalar/5');
    await type(field('Korxona nomi'), 'Boshqa');
    agree = false;
    await act(async () => { await router.navigate('/tasks'); });
    await act(async () => { await router.navigate(-1); });
    await settle();
    expect([asked.length, router.state.location.pathname]).toEqual([2, '/shartnomalar/5']);
    agree = true;
    await act(async () => { await router.navigate('/tasks'); });
    await settle();
    expect(router.state.location.pathname).toBe('/tasks');
  });

  it("aloqa uzilsa \"topilmadi\" demaydi va qayta urinish mumkin", async () => {
    answers['/service-agreements/5'] = failure();
    await open('/shartnomalar/5');
    expect(text()).toContain("Shartnomani yuklab bo'lmadi");
    answers['/service-agreements/5'] = saved;
    await click(button('Qayta urinish'));
    expect(field('Korxona nomi').value).toBe('Alfa');
    await act(async () => root.unmount());
    answers['/service-agreements/5'] = failure(404);
    await open('/shartnomalar/5');
    expect(text()).toContain('Shartnoma topilmadi');
  });

  it("Bajaruvchi rekvizitlari yuklanmasa sababi aytiladi, qayta olinadi va saqlanadi", async () => {
    answers['/company-settings/requisites'] = failure();
    const error = vi.spyOn(toast, 'error');
    await open('/shartnomalar/yangi');
    await pick('Alfa');
    await click(button('Saqlash'));
    expect(apiClient.post).not.toHaveBeenCalled();
    expect(error.mock.lastCall![0]).toContain('yuklanmagan');
    expect(text()).toContain("Rekvizitlarni Sozlamalardan yuklab bo'lmadi");
    answers['/company-settings/requisites'] = company;
    await click(button('Qayta urinish'));
    await click(button('Saqlash'));
    expect(sent('post').executorMfo).toBe('00973');
  });

  it("mijozlar ro'yxati kelmasa \"topilmadi\" demaydi; strelka bilan tanlangan qator ko'rinadi", async () => {
    answers['/clients'] = failure();
    await open('/shartnomalar/yangi');
    await click(field('Mijoz'));
    expect(text()).toContain("Mijozlar ro'yxatini yuklab bo'lmadi");
    answers['/clients'] = [{ id: 1, name: 'Alfa' }, { id: 2, name: 'Beta' }];
    await click(button('Qayta urinish'));
    await press(field('Mijoz'), 'ArrowDown');
    expect(Element.prototype.scrollIntoView).toHaveBeenCalled();
    expect(document.getElementById(field('Mijoz').getAttribute('aria-activedescendant')!)!.textContent).toBe('Beta');
    await press(field('Mijoz'), 'Enter');
    await settle();
    expect(field('Korxona nomi').value).toBe('Beta');
  });

  it('tugatish: sababsiz yuborilmaydi, keyin faqat o\'qiladi', async () => {
    await open('/shartnomalar/5');
    await click(button('Shartnomani tugatish'));
    const confirm = () => [...document.querySelectorAll<HTMLButtonElement>('[role="dialog"] button')].find((b) => b.textContent === 'Shartnomani tugatish')!;
    await click(confirm());
    expect(apiClient.post).not.toHaveBeenCalled();
    await type(field('Tugatish sababi'), 'Kelishuv');
    answers['/service-agreements/5'] = { ...saved, status: 'TERMINATED', terminationReason: 'Kelishuv', terminatedAt: '2026-12-28T10:00:00.000Z' };
    await click(confirm());
    expect(vi.mocked(apiClient.post).mock.calls).toEqual([['/service-agreements/5/terminate', { terminationReason: 'Kelishuv' }]]);
    expect(text()).toContain('Sababi: Kelishuv');
    expect(document.querySelector('fieldset')!.disabled).toBe(true);
    expect([...document.querySelectorAll('button')].map(controlName)).not.toContain('Saqlash');
  });

  it('nomsiz maydon va tugma yo\'q', async () => {
    await open('/shartnomalar/5');
    expect(unnamedControls()).toEqual([]);
  });
});

describe("shartnomalar ro'yxati", () => {
  const listCalls = () => vi.mocked(apiClient.get).mock.calls.filter(([url]) => url === '/service-agreements').map(([, config]) => config!.params as Record<string, unknown>);
  const buttons = () => [...document.querySelectorAll('button')].map(controlName);

  it("faqat qoralama o'chiriladi, tugmalar nomi har qatorda o'ziniki", async () => {
    await open('/shartnomalar');
    expect(buttons().filter((name) => name.includes("o'chirish"))).toEqual(["№ 2026/012: qoralamani o'chirish"]);
    expect(buttons().filter((name) => name.includes('PDF'))).toHaveLength(3);
    expect(unnamedControls()).toEqual([]);
    expect(text()).toContain("Oylik");
    expect(text()).not.toContain('INN');
    await click(button(/qoralamani o'chirish/));
    expect(asked).toEqual(["№ 2026/012 qoralamasi o'chirilsinmi?"]);
    expect(apiClient.delete).toHaveBeenCalledWith('/service-agreements/12');
    expect(listCalls()).toHaveLength(2);
  });

  it("sahifadagi oxirgi qoralama o'chsa oldingi sahifaga qaytadi", async () => {
    sessionStorage.setItem('agreements_view', JSON.stringify({ page: 2 }));
    answers['/service-agreements'] = { items: [summary(12, 'DRAFT')], total: 51, counts: { ACTIVE: 50, DRAFT: 1, TERMINATED: 0 } };
    await open('/shartnomalar');
    vi.mocked(apiClient.delete).mockImplementation(async () => {
      answers['/service-agreements'] = { items: [], total: 50, counts: { ACTIVE: 50, DRAFT: 0, TERMINATED: 0 } };
      return { data: null };
    });
    await click(button(/qoralamani o'chirish/));
    expect(listCalls().map(({ page }) => page)).toEqual([2, 2, 1]);
  });

  it('shartnomadan qaytganda filtr va qidiruv joyida turadi', async () => {
    await open('/shartnomalar');
    await click(button(/^Faol/));
    expect(button(/^Faol/).getAttribute('aria-pressed')).toBe('true');
    await act(async () => { await router.navigate('/shartnomalar/5'); });
    await settle();
    await click(named('a', 'Shartnomalar'));
    expect(button(/^Faol/).getAttribute('aria-pressed')).toBe('true');
    expect(listCalls().at(-1)).toMatchObject({ status: 'ACTIVE' });
  });

  it("aloqa uzilsa eski qatorlar yangidek turmaydi, qayta urinish mumkin", async () => {
    await open('/shartnomalar');
    answers['/service-agreements'] = failure();
    await click(button(/^Faol/));
    expect(document.querySelector('[role="alert"]')!.textContent).toContain("Shartnomalarni yuklab bo'lmadi");
    expect(document.querySelector('table')).toBeNull();
    answers['/service-agreements'] = { items: [summary(11, 'ACTIVE')], total: 1, counts: { ACTIVE: 1, DRAFT: 0, TERMINATED: 0 } };
    await click(button('Qayta urinish'));
    expect(document.querySelectorAll('tbody tr')).toHaveLength(1);
  });

  it("ro'yxatdan olingan PDF muharrirdagi bilan bir xil: bo'sh Bajaruvchi qatorlari to'ldiriladi", async () => {
    answers['/service-agreements/11'] = { ...saved, id: 11 };
    await open('/shartnomalar');
    await click(button('№ 2026/011: PDF yuklab olish'));
    await vi.waitFor(() => expect(renderAgreementPdf).toHaveBeenCalled());
    expect(vi.mocked(renderAgreementPdf).mock.lastCall![0]).toMatchObject({ executorMfo: '00973', executorBankName: 'Universalbank' });
  });

  it("tor ekranda jadval o'rniga ro'yxat, hamma tugmasi nomli", async () => {
    Object.defineProperty(window, 'innerWidth', { value: 390, configurable: true });
    window.matchMedia = vi.fn((query: string) => ({ matches: true, media: query, addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn() })) as never;
    await open('/shartnomalar');
    expect(document.querySelector('table')).toBeNull();
    expect(unnamedControls()).toEqual([]);
    expect(text()).toContain('Tugatilgan');
  });
});
