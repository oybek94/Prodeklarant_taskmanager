// @vitest-environment jsdom
import { act, createElement as h } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import toast from 'react-hot-toast';
import { RouterProvider, createMemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sectionsFor } from '../components/settings/sections';
import apiClient from '../lib/api';
import { setConfirmHandler, type ConfirmRequest } from '../lib/confirmAction';
import { controlName, unnamedControls } from '../test-controls';
import Settings from './Settings';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
vi.mock('../lib/api', () => ({ default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() } }));
let role = 'ADMIN';
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 1, name: 'Oybek', role } }) }));

const NOW = new Date('2026-12-28T20:30:00Z'); // Toshkentda 29-dekabr 01:30
const COMPANY = { id: 1, name: 'Pro', legalAddress: 'A', actualAddress: 'B', phone: '+998 90', director: 'Aliyev Ali' };
const BXM = [
  { id: 3, amountUzs: '450000', amountUsd: '37', effectiveFrom: '2026-12-31T19:00:00.000Z', note: null },
  { id: 2, amountUzs: '412000', amountUsd: '34.4', effectiveFrom: '2026-07-31T19:00:00.000Z', note: 'Qaror' },
  { id: 1, amountUzs: '375000', amountUsd: '30', effectiveFrom: '2025-07-31T19:00:00.000Z', note: null },
];
const kpi = (id: number, stageName: string, price: number, effectiveFrom: string) => ({ id, stageName, price: String(price), effectiveFrom, note: null });
const KPI = [kpi(9, 'Pochta', 20_000, '2027-01-09T19:00:00.000Z'), kpi(5, 'Invoys', 40_000, '2026-11-30T19:00:00.000Z'), kpi(4, 'Invoys', 30_000, '2026-01-01T00:00:00.000Z'), kpi(3, 'Zayavka', 3, '2026-01-01T00:00:00.000Z'), kpi(2, 'Eski bosqich', 5000, '2025-01-01T00:00:00.000Z')];
const PAYMENTS = [{ id: 2, st1Payment: 200_000, fitoPayment: 1, fumigationPayment: 2, internalCertPayment: 3, createdAt: '2026-06-01T05:00:00.000Z', taskCount: 40 }, { id: 1, st1Payment: 100_000, fitoPayment: 1, fumigationPayment: 2, internalCertPayment: 3, createdAt: '2026-01-01T05:00:00.000Z', taskCount: 7 }];
const FEES = { id: 1, st1Rate: 10_000, fitoRate: 0, aktRate: 0, fumigationRate: 0, hiredWorkerRate: 0, serviceFeeTaxRatePercent: 9.5, createdAt: '2026-06-01T05:00:00.000Z' };
const REGIONS = [{ id: 1, name: 'Oltiariq', internalCode: '11', externalCode: '22' }, { id: 2, name: 'Quva', internalCode: '33', externalCode: '44' }];
const BRANCHES = [{ id: 7, name: 'Markaz', isActive: true, defaultRegionCodeId: 1, defaultRegionCode: REGIONS[0], regionText: 'Ферганская область' }];

let data: Record<string, unknown>;
let fail: RegExp | null;
let asked: ConfirmRequest[];
let answer: boolean;
let root: Root;
let host: HTMLDivElement;
let router: ReturnType<typeof createMemoryRouter>;

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
  role = 'ADMIN';
  data = {
    '/company-settings': COMPANY, '/yearly-goal-config': [{ year: 2026, targetTasks: 2000 }, { year: 2027, targetTasks: 3000 }],
    '/bxm': BXM, '/bxm/current': BXM[1], '/state-payments': PAYMENTS,
    '/certifier-fee-config': [{ branch: BRANCHES[0], current: FEES, previous: { ...FEES, st1Rate: 8000 } }, { branch: { id: 8, name: 'Yangi', isActive: true }, current: null, previous: null }],
    '/kpi/configs/history': KPI, '/branches': BRANCHES, '/region-codes': REGIONS,
    '/tnved-products': [{ id: '1', name: 'Olma', code: '0808', botanicalName: 'Malus' }, { id: '2', name: 'Uzum', code: '0806' }],
    '/packaging-types': [{ id: '1', name: 'Quti', code: '4C', tareMin: 0.5, tareMax: 1.2 }, { id: '2', name: 'Qop', code: '5', tareMin: 1, tareMax: null }],
    '/process/settings': [{ processType: 'TIR', reminder1: 15, reminder2: 90, reminder3: 1500 }],
    '/audit': { rows: [{ id: 1, action: 'DELETE', entity: 'STATE_PAYMENTS', entityId: 1, createdAt: NOW.toISOString(), user: { id: 1, name: 'Oybek' }, payload: { detail: { name: 'ST-1 100000' } } }], nextBefore: null },
    '/users?selectList=true': [{ id: 1, name: 'Oybek' }], '/audit/sessions': [],
  };
  fail = null;
  asked = [];
  answer = true;
  setConfirmHandler(async (request) => { asked.push(request); return answer; });
  vi.mocked(apiClient.get).mockReset().mockImplementation(async (url: string) => {
    if (fail?.test(url)) throw new Error('x');
    if (!(url in data)) throw new Error(`Kutilmagan so'rov: ${url}`);
    return { data: data[url] };
  });
  for (const method of ['post', 'put', 'patch', 'delete'] as const) vi.mocked(apiClient[method]).mockReset().mockResolvedValue({ data: {} });
});
afterEach(async () => { await act(async () => root.unmount()); host.remove(); setConfirmHandler(null); vi.useRealTimers(); vi.restoreAllMocks(); });

const open = async (entry: string) => {
  host = document.body.appendChild(document.createElement('div'));
  root = createRoot(host);
  router = createMemoryRouter([{ path: '/settings/*', element: h(Settings) }, { path: '/boshqa', element: h('p') }], { initialEntries: ['/boshqa', entry] });
  await act(async () => root.render(h(RouterProvider, { router })));
};
const path = () => router.state.location.pathname;
const text = (scope: Element = document.body) => scope.textContent!.replace(/\s+/g, ' ');
const dialog = () => document.querySelector('[role="dialog"]');
const card = (title: string) => [...document.querySelectorAll('section')].find((el) => el.querySelector('h2')?.textContent === title)!;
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
const alerts = () => [...document.querySelectorAll('[role="alert"]')].map((el) => el.textContent);
const network = () => Object.assign(new Error('Network Error'), { name: 'AxiosError', isAxiosError: true, request: {} });

describe("bo'limlar", () => {
  it("har bo'lim o'z manzilida ochiladi, noma'lum manzil birinchisiga o'tadi", async () => {
    await open('/settings');
    expect(path()).toBe('/settings/kompaniya');
    await click('Ish haqi');
    expect(path()).toBe('/settings/ish-haqi');
    expect(document.querySelector('nav [aria-current="page"]')!.textContent).toBe('Ish haqi');
    await type("Sozlamalar bo'limi", 'jurnal');
    expect(path()).toBe('/settings/jurnal');
    await act(async () => { await router.navigate('/settings/yoq'); });
    expect(path()).toBe('/settings/kompaniya');
  });

  it("xodim faqat o'zida ishlaydigan bo'limlarni ko'radi va ruxsatsiz so'rov ketmaydi", async () => {
    role = 'DEKLARANT';
    await open('/settings/zaxira');
    expect(path()).toBe('/settings/tariflar');
    expect([...document.querySelectorAll('nav a')].map((el) => el.textContent)).toEqual(['Tariflar', 'Ish haqi', 'Filial va hududlar', 'Mahsulot va qadoqlar']);
    for (const { slug } of sectionsFor(false)) await act(async () => { await router.navigate(`/settings/${slug}`); });
    const allowed = ['/bxm/current', '/kpi/configs/history', '/branches', '/region-codes', '/tnved-products', '/packaging-types'];
    expect(vi.mocked(apiClient.get).mock.calls.map(([url]) => url).filter((url) => !allowed.includes(url))).toEqual([]);
    expect(text()).toContain('Olma');
    expect([...document.querySelectorAll('button')].map(controlName).filter((name) => name.startsWith("O'chirish"))).toEqual([]);
    expect(control('Tahrirlash: Olma')).toBeTruthy();
    await act(async () => { await router.navigate('/settings/ish-haqi'); });
    expect(() => control("Narxlarni o'zgartirish")).toThrow();
  });

  it.each(sectionsFor(true).map(({ slug }) => slug))("%s: hamma maydon va tugmaning nomi bor", async (slug) => {
    await open(`/settings/${slug}`);
    expect(unnamedControls()).toEqual([]);
  });

  it.each(sectionsFor(true).map(({ slug }) => slug).filter((slug) => slug !== 'zaxira'))("%s: xato bo'sh ro'yxat bo'lib ko'rinmaydi, qayta urinsa ochiladi", async (slug) => {
    fail = /./;
    await open(`/settings/${slug}`);
    expect(alerts().length).toBeGreaterThan(0);
    expect(text()).not.toMatch(/Kiritilmagan|bo'sh\.|yo'q\./);
    expect([...document.querySelectorAll('section button')].map(controlName).filter((name) => /qo'shish|Yangi qiymat|o'zgartirish/i.test(name))).toEqual([]);
    fail = null;
    while (document.querySelector('[role="alert"]')) await act(async () => document.querySelector<HTMLElement>('[role="alert"] button')!.click());
    expect(alerts()).toEqual([]);
  });
});

describe('kompaniya', () => {
  it("bekor qilingan tahrir kartada qolmaydi; bo'shatilgan maydon bo'sh yuboriladi", async () => {
    await open('/settings/kompaniya');
    await click("Kompaniya ma'lumotlarini o'zgartirish");
    expect(unnamedControls(dialog()!)).toEqual([]);
    await type('Direktor', 'Boshqa odam');
    await click('Bekor qilish');
    expect(asked).toHaveLength(1);
    expect(text(card("Kompaniya ma'lumotlari"))).toContain('Aliyev Ali');
    expect(text(card("Kompaniya ma'lumotlari"))).not.toContain('Boshqa odam');
    await click("Kompaniya ma'lumotlarini o'zgartirish");
    await type('Telefon', '');
    await click('Saqlash');
    expect(vi.mocked(apiClient.post).mock.calls[0]).toEqual(['/company-settings', expect.objectContaining({ phone: '', director: 'Aliyev Ali' })]);
    expect(dialog()).toBeNull();
  });

  it("xato maydon ko'rsatiladi, server xatosida oyna ochiq qoladi", async () => {
    const failed = vi.spyOn(toast, 'error');
    await open('/settings/kompaniya');
    await click("Kompaniya ma'lumotlarini o'zgartirish");
    await type('Kompaniya nomi', ' ');
    await click('Saqlash');
    expect(alerts()).toEqual(['Kompaniya nomini yozing']);
    await type('Kompaniya nomi', 'Pro 2');
    vi.mocked(apiClient.post).mockRejectedValueOnce(network());
    await click('Saqlash');
    expect(failed).toHaveBeenCalledTimes(1);
    expect(control('Kompaniya nomi').value).toBe('Pro 2');
  });

  it("saqlanmagan yozuv bilan boshqa bo'limga o'tishdan oldin so'raladi", async () => {
    await open('/settings/kompaniya');
    await click("Kompaniya ma'lumotlarini o'zgartirish");
    await type('Direktor', 'X');
    answer = false;
    await act(async () => { await router.navigate('/settings/jurnal'); });
    expect([asked.length, path(), control('Direktor').value]).toEqual([1, '/settings/kompaniya', 'X']);
  });

  it("keyingi yil maqsadi ham ko'rinadi", async () => {
    await open('/settings/kompaniya');
    expect(text(card('Yillik maqsad'))).toContain('3 000 ta vazifa');
    await click("2027-yil maqsadini o'zgartirish");
    await type('Vazifalar soni', '4500');
    await click('Saqlash');
    expect(vi.mocked(apiClient.post).mock.calls).toEqual([['/yearly-goal-config', { year: 2027, targetTasks: 4500 }]]);
  });
});

describe('tariflar', () => {
  it("BXM: rejadagi, amaldagi va oldingisi sanasi bilan; yangisi qo'shiladi, ustidan yozilmaydi", async () => {
    await open('/settings/tariflar');
    const shown = text(card('BXM'));
    expect(shown).toContain('412 000 so\'m 34,40 $');
    expect(shown).toContain('Amalda, 2026-yil 1-avgustdan · Qaror');
    expect(shown).toContain('Rejada, 2027-yil 1-yanvardan');
    await click('BXM: yangi qiymat');
    expect(unnamedControls(dialog()!)).toEqual([]);
    expect(control('Qachondan').value).toBe('29.12.2026');
    await click("Qo'shish");
    expect(alerts()).toEqual(['Summani yozing', 'Summani yozing']);
    await type("So'mda", '430000');
    await type('Dollarda', '35.5');
    await click("Qo'shish");
    expect(vi.mocked(apiClient.post).mock.calls).toEqual([['/bxm', { amountUzs: 430_000, amountUsd: 35.5, effectiveFrom: NOW.toISOString(), note: '' }]]);
    expect(apiClient.put).not.toHaveBeenCalled();
  });

  it("tanlangan kun Toshkentda 00:00 dan boshlanadi", async () => {
    await open('/settings/tariflar');
    await click('BXM: yangi qiymat');
    await type("So'mda", '1');
    await type('Dollarda', '1');
    await type('Qachondan', '01.02.2027');
    expect(text(dialog()!)).toContain('Shu kungacha hozirgi qiymat amal qiladi');
    await click("Qo'shish");
    expect(vi.mocked(apiClient.post).mock.calls[0][1]).toMatchObject({ effectiveFrom: '2027-01-31T19:00:00.000Z' });
  });

  it("o'chirish oqibati aytiladi: BXM qaysi qiymatga qaytishi, davlat to'lovida nechta vazifa o'zgarishi", async () => {
    await open('/settings/tariflar');
    await click(/^O'chirish: 412 000/);
    expect(asked[0].message).toContain("Joriy BXM 375 000 so'm bo'lib qaytadi");
    answer = false;
    await click(/^O'chirish: Davlat to'lovi, 2026-yil 1-yanvardan/);
    expect(asked[1].message).toContain('7 ta vazifaning foydasi oldingi qiymatlar bilan qayta hisoblanadi');
    expect(vi.mocked(apiClient.delete).mock.calls).toEqual([['/bxm/2']]);
  });

  it("davlat to'lovi va sertifikatchi tarifi saqlangach aytiladi", async () => {
    const success = vi.spyOn(toast, 'success');
    await open('/settings/tariflar');
    await click("Davlat to'lovlari: yangi qiymat");
    expect(control("ST-1, so'm").value).toBe('200 000');
    await type("ST-1, so'm", '250000');
    await click('Saqlash');
    expect(vi.mocked(apiClient.post).mock.calls[0]).toEqual(['/state-payments', { st1Payment: 250_000, fitoPayment: 1, fumigationPayment: 2, internalCertPayment: 3 }]);
    expect(text(card('Sertifikatchi tariflari'))).toContain('oldin 8 000 so\'m');
    await click("Markaz: tarifni o'zgartirish");
    await type("Xizmat haqi solig'i, %", '120');
    await click('Saqlash');
    expect(alerts()).toEqual(["Foiz 0 dan 100 gacha bo'ladi"]);
    await type("Xizmat haqi solig'i, %", '10');
    await click('Saqlash');
    expect(vi.mocked(apiClient.post).mock.calls[1]).toEqual(['/certifier-fee-config', { branchId: 7, st1Rate: 10_000, fitoRate: 0, aktRate: 0, fumigationRate: 0, hiredWorkerRate: 0, serviceFeeTaxRatePercent: 10 }]);
    expect(success.mock.calls.map(([message]) => message)).toEqual(["Davlat to'lovlari saqlandi", 'Sertifikatchi tarifi saqlandi']);
  });
});

describe('ish haqi', () => {
  it("8 ta bosqich doim turadi, 1000 dan kichik narx dollarda ko'rinadi", async () => {
    await open('/settings/ish-haqi');
    const rows = [...card("Bosqich uchun to'lov").querySelectorAll('ul')[0].children].map((el) => text(el));
    expect(rows).toHaveLength(9);
    expect(rows[0]).toBe("Invoys40 000 so'm2026-yil 1-dekabrdan, oldin 30 000 so'm");
    expect(rows[1]).toContain('3 $');
    expect(rows[4]).toContain('odatiy narx');
    expect(rows[8]).toContain('Eski bosqich');
    expect(text()).toContain("Pochta: 20 000 so'm 2027-yil 10-yanvardan");
    await click("Rejani bekor qilish: Pochta, 20 000 so'm");
    expect(vi.mocked(apiClient.delete).mock.calls).toEqual([['/kpi/configs/9']]);
  });

  it("faqat o'zgargan narx yuboriladi; dollar bo'lib qoladigan narx avval so'raladi", async () => {
    await open('/settings/ish-haqi');
    await click("Narxlarni o'zgartirish");
    expect(unnamedControls(dialog()!)).toEqual([]);
    await type('Invoys', '45');
    answer = false;
    await click('Saqlash');
    expect(asked[0].message).toContain('Invoys: 45 $');
    expect(apiClient.post).not.toHaveBeenCalled();
    await type('Invoys', '45000');
    await click('Saqlash');
    expect(asked).toHaveLength(1);
    expect(vi.mocked(apiClient.post).mock.calls).toEqual([['/kpi/configs/batch', { effectiveFrom: NOW.toISOString(), note: '', prices: [{ stageName: 'Invoys', price: 45_000 }] }]]);
    expect(dialog()).toBeNull();
  });
});

describe("filiallar va ro'yxatlar", () => {
  it("yangi filial xatosida oyna va yozilgan nom qoladi", async () => {
    await open('/settings/filiallar');
    await click("Filial qo'shish");
    await type('Filial nomi', 'Quva');
    vi.mocked(apiClient.post).mockRejectedValueOnce(network());
    await click("Qo'shish");
    expect(control('Filial nomi').value).toBe('Quva');
    await type('Tuman', '2');
    await click("Qo'shish");
    expect(vi.mocked(apiClient.post).mock.lastCall).toEqual(['/branches', { name: 'Quva', defaultRegionCodeId: 2, regionText: '' }]);
  });

  it("filial tahriri; hudud kodi o'chsa qaysi filial tumansiz qolishi aytiladi", async () => {
    await open('/settings/filiallar');
    await click('Tahrirlash: Markaz');
    expect(unnamedControls(dialog()!)).toEqual([]);
    await act(async () => dialog()!.querySelectorAll<HTMLInputElement>('input[type="radio"]')[1].click());
    await click('Saqlash');
    expect(vi.mocked(apiClient.patch).mock.calls).toEqual([['/branches/7', { defaultRegionCodeId: 1, regionText: 'Ферганская область', isActive: false }]]);
    await click("O'chirish: Oltiariq");
    await click("O'chirish: Quva");
    expect(asked[0].message).toContain('Markaz filiali tumansiz qoladi');
    expect(asked[1].message).toContain("Hech bir filial unga bog'lanmagan");
  });

  it("mahsulot: muvaffaqiyatsiz saqlashda xabar chiqadi va yozilgani qoladi", async () => {
    const failed = vi.spyOn(toast, 'error');
    await open('/settings/royxatlar');
    await click("Mahsulot qo'shish");
    await click("Qo'shish");
    expect(alerts()).toEqual(['Mahsulot nomini yozing', 'TNVED kodini yozing']);
    await type('Nomi', 'Nok');
    await type('TNVED kodi', '0808');
    vi.mocked(apiClient.post).mockRejectedValueOnce(network());
    await click("Qo'shish");
    expect([failed.mock.calls.length, control('Nomi').value]).toEqual([1, 'Nok']);
    vi.mocked(apiClient.delete).mockRejectedValueOnce(network());
    await click('Bekor qilish');
    await click("O'chirish: Olma");
    expect(failed).toHaveBeenCalledTimes(2);
  });

  it("qadoq: tara oralig'i ikkala chegarasi bilan yoziladi", async () => {
    await open('/settings/royxatlar');
    expect(text(card('Qadoq turlari'))).toContain('Kodi 4C · tara 0,5–1,2 kg');
    expect(text(card('Qadoq turlari'))).toContain("tara tekshirilmaydi: faqat eng kami yozilgan");
    await click('Tahrirlash: Quti');
    await type("Tara eng ko'pi, kg (ixtiyoriy)", '');
    await click('Saqlash');
    expect(alerts()).toEqual(["Eng ko'pini ham yozing"]);
    await type("Tara eng ko'pi, kg (ixtiyoriy)", '1,5');
    await click('Saqlash');
    expect(vi.mocked(apiClient.put).mock.calls).toEqual([['/packaging-types/1', { name: 'Quti', code: '4C', tareMin: 0.5, tareMax: 1.5 }]]);
  });
});

it('eslatmalar daqiqada; keyingisi oldingisidan keyin', async () => {
  await open('/settings/eslatmalar');
  expect(text()).toContain('15 daqiqa, 1 soat 30 daqiqa, 1 kun 1 soatdan keyin');
  expect(text()).toContain('10 daqiqa, 20 daqiqa, 40 daqiqadan keyin'); // saqlanmagani: server ishlatadigan odatiy vaqt
  await click("TIR-SMR: eslatma vaqtini o'zgartirish");
  await type('2-eslatma, daqiqa', '10');
  await click('Saqlash');
  expect(alerts()).toEqual(["15 daqiqadan ko'p bo'lishi kerak"]);
  await type('2-eslatma, daqiqa', '30');
  await click('Saqlash');
  expect(vi.mocked(apiClient.put).mock.calls).toEqual([['/process/settings', { settings: [{ processType: 'TIR', reminder1: 15, reminder2: 30, reminder3: 1500 }] }]]);
});

describe('zaxira va jurnal', () => {
  it("tiklash tugmasi fayl oynasini ochadi, parol so'raladi va oqibati aytiladi", async () => {
    await open('/settings/zaxira');
    const input = document.querySelector<HTMLInputElement>('input[type="file"]')!;
    const picker = vi.spyOn(input, 'click').mockImplementation(() => {});
    await click('Zaxira faylini tanlash');
    expect(picker).toHaveBeenCalledTimes(1);
    Object.defineProperty(input, 'files', { value: [new File(['x'], 'baza.zip')] });
    await act(async () => { input.dispatchEvent(new Event('change', { bubbles: true })); });
    expect(text(dialog()!)).toContain('baza.zip');
    expect(text(dialog()!)).toContain('Google paroli emas');
    expect(apiClient.post).not.toHaveBeenCalled();
  });

  it("jurnalda bo'lim odamcha nom bilan chiqadi va filtrda bor", async () => {
    await open('/settings/jurnal');
    await click('Amallar');
    expect(text(document.querySelector('tbody')!)).toContain("Davlat to'lovlari #1");
    await type("Bo'lim", 'STATE_PAYMENTS');
    expect(vi.mocked(apiClient.get).mock.lastCall![1]!.params).toMatchObject({ type: 'actions', entity: 'STATE_PAYMENTS' });
  });
});
