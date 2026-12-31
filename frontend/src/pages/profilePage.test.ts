// @vitest-environment jsdom
import { act, createElement as h } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import toast from 'react-hot-toast';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { dateText, earningBars, givenText, greeting, money, rangeText, realEmail, type Balance, type Work } from '../components/profile/profileText';
import apiClient from '../lib/api';
import { setConfirmHandler, type ConfirmRequest } from '../lib/confirmAction';
import { controlName, unnamedControls } from '../test-controls';
import Profile from './Profile';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
vi.mock('../lib/api', () => ({ default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() } }));
let role = 'DEKLARANT';
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 1, name: 'Ali Valiyev', email: 'a@b.uz', role, branchId: 3 } }) }));
vi.mock('../contexts/SocketContext', () => ({ useSocket: () => null }));

const SEASON = '2026-02-14T19:00:00.000Z';
let balance: Balance;
let work: Work;
let worker: Record<string, unknown>;
let failing: RegExp | null;
let extraMedals: Record<string, unknown>[];
let agree: boolean;
let asked: ConfirmRequest[];
let root: Root;
let host: HTMLDivElement;
let router: ReturnType<typeof createMemoryRouter>;
const success = vi.spyOn(toast, 'success').mockReturnValue('');

beforeEach(() => {
  role = 'DEKLARANT';
  failing = null;
  extraMedals = [];
  agree = true;
  asked = [];
  success.mockClear();
  setConfirmHandler(async (request) => { asked.push(request); return agree; });
  balance = {
    since: SEASON, currency: 'UZS', earned: 10_000_000, paid: 6_000_000, fines: 1_000_000, left: 3_000_000,
    payments: [
      { id: 1, date: '2026-12-01T00:00:00Z', comment: null, amount: 1_265_000, given: { amount: 100, currency: 'USD', rate: 12650 } },
      { id: 2, date: '2026-11-01T09:30:00Z', comment: 'Avans', amount: 4_735_000 },
    ],
  };
  work = {
    since: SEASON, tasks: 25, stages: 70, earnedUzs: 10_000_000,
    rows: [{ stage: 'Invoys', count: 40, earnedUzs: 9_000_000, priceUzs: 40_000 }, { stage: 'Zayavka', count: 30, earnedUzs: 950_000, priceUzs: null }, { stage: null, count: 1, earnedUzs: 50_000, priceUzs: null }],
    days: [{ date: '2026-03-10', amountUzs: 4_000_000 }, { date: '2026-03-11', amountUzs: 1_000_000 }, { date: '2026-04-02', amountUzs: 5_000_000 }],
    errors: [{ id: 1, title: 'AB-7', stage: 'Invoys', comment: "Og'irlik xato", date: '2026-12-02T00:00:00Z', amountUzs: 1_000_000 }],
  };
  worker = { id: 5, name: 'Sardor Bek', email: 'user_1@local.test', phone: '+998901234567', googleEmail: 's@gmail.com', role: 'SELLER', branch: { id: 3, name: 'Oltiariq' }, active: true, salary: '500000' };
  vi.mocked(apiClient.put).mockReset().mockResolvedValue({ data: {} });
  vi.mocked(apiClient.get).mockReset().mockImplementation(async (url: string) => {
    if (failing?.test(url)) throw new Error('network');
    if (url === '/branches') return { data: [{ id: 3, name: 'Oltiariq' }, { id: 4, name: "Farg'ona" }] };
    if (url.startsWith('/users/')) return { data: worker };
    if (url.endsWith('/balance')) return { data: balance };
    if (url.includes('/work?')) return { data: work };
    if (url.includes('/earnings?')) return { data: Array.from({ length: 60 }, (_, i) => ({ key: `s${i}`, title: `AB-${i}`, stage: 'Invoys', date: '2026-12-02T09:00:00Z', amountUzs: 40_000 })) };
    if (url.includes('/stages?')) return { data: [{ id: 1, taskId: 1, title: 'AB-1', stage: 'Invoys', date: '2026-12-02T09:00:00Z' }] };
    if (url.endsWith('/activity')) return { data: [{ date: new Date(Date.now() + 5 * 3_600_000).toISOString().slice(0, 10), count: 4 }] };
    if (url.endsWith('/client-bonuses')) return { data: { totalBonusUzs: 500_000, paidBonusUzs: 200_000, balanceBonusUzs: 300_000, bonuses: [{ id: 8, bonusUzs: 500_000, clientName: 'Agro', taskTitle: 'AB-3', createdAt: '2026-12-05T06:00:00Z' }] } };
    if (url.endsWith('/bonus')) return { data: { earnedUzs: 100_000, paidUzs: 0, balanceUzs: 100_000 } };
    if (url.endsWith('/medals')) return { data: [...extraMedals, { id: 1, userId: 1, medalType: 'SHIELD', period: '2026-W50', xpBonus: 10, awardedAt: '' }] };
    throw new Error(`kutilmagan so'rov: ${url}`);
  });
});
afterEach(async () => { await act(async () => root.unmount()); host.remove(); setConfirmHandler(null); });

const open = async (entry = '/profile') => {
  host = document.body.appendChild(document.createElement('div'));
  root = createRoot(host);
  router = createMemoryRouter([{ path: '/profile', element: h(Profile) }, { path: '/workers', element: h('p', {}, 'ROYXAT') }, { path: '/workers/:id', element: h(Profile) }], { initialEntries: [entry] });
  await act(async () => root.render(h(RouterProvider, { router })));
};
const buttons = () => [...document.querySelectorAll<HTMLElement>('button, a[href]')];
const find = (name: string) => buttons().find((b) => controlName(b).startsWith(name));
const click = (name: string) => act(async () => find(name)!.click());
const card = (title: string) => [...document.querySelectorAll('section')].find((s) => s.querySelector('h2')?.textContent === title)!;
const textOf = (node: Element | null = document.body) => (node?.textContent ?? '').replace(/\s+/g, ' ');
const dialog = () => document.querySelector('[role="dialog"]');
const field = (label: string) => [...document.querySelectorAll<HTMLInputElement | HTMLSelectElement>('[role="dialog"] input, [role="dialog"] select')].find((el) => controlName(el).startsWith(label))!;
const type = (el: HTMLInputElement | HTMLSelectElement, value: string) => act(async () => {
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value')!.set!.call(el, value);
  el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }));
});

describe('qolgan haq', () => {
  it("qayerdan chiqqani ko'rinadi, davrga bog'liq emas", async () => {
    await open();
    const text = textOf(card('Qolgan haq'));
    for (const part of ["3 000 000 so'm", "Ishlangan10 000 000 so'm", "To'langan−6 000 000 so'm", "Jarima−1 000 000 so'm", '15.02.2026 – bugun']) expect(text).toContain(part);
    vi.mocked(apiClient.get).mockClear();
    await click('Hafta');
    expect(vi.mocked(apiClient.get).mock.calls.map(([url]) => url)).toEqual(['/workers/1/work?period=week']);
  });

  it("ko'p berilgan bo'lsa minus emas, izohi bilan", async () => {
    balance = { ...balance, paid: 12_000_000, left: -3_000_000 };
    await open();
    expect(textOf(card('Qolgan haq'))).toContain("3 000 000 so'mOrtiqcha to'langan");
  });

  it("to'lovlar tarixi: dollar o'z kursida, yig'indi jamiga teng, soxta 05:00 yo'q", async () => {
    await open();
    await click("To'lovlar tarixi");
    const text = textOf(dialog());
    expect(text).toContain("2 ta · jami 6 000 000 so'm");
    expect(text).toContain("Ish haqi1 265 000 so'm01.12.2026 · 100 $, kursi 12 650");
    expect(text).toContain("Avans4 735 000 so'm01.11.2026, 14:30");
    expect(text).not.toContain('05:00');
  });
});

describe('davr', () => {
  it('manzilda turadi va tanlangani aytiladi', async () => {
    await open('/profile?davr=oy');
    expect(find('Oy')!.getAttribute('aria-pressed')).toBe('true');
    expect(vi.mocked(apiClient.get).mock.calls.some(([url]) => url === '/workers/1/work?period=month')).toBe(true);
    await click('Hafta');
    expect(router.state.location.search).toBe('?davr=hafta');
  });

  it("kechikkan eski javob tanlangan davr ustiga yozilmaydi", async () => {
    await open();
    const waiting: Record<string, (value: { data: Work }) => void> = {};
    vi.mocked(apiClient.get).mockImplementation((url: string) => new Promise((resolve) => { waiting[url] = resolve; }));
    await click('Hafta');
    await click('Bugun');
    await act(async () => waiting['/workers/1/work?period=day']({ data: { ...work, tasks: 111 } }));
    await act(async () => waiting['/workers/1/work?period=week']({ data: { ...work, tasks: 777 } }));
    expect(textOf(card('Bajarilgan ish'))).toContain('Vazifalar111');
  });

  it("vazifa va bosqich alohida, raqam bosilsa o'sha ro'yxat ochiladi", async () => {
    await open();
    const text = textOf(card('Bajarilgan ish'));
    for (const part of ['Vazifalar25', 'Bosqichlar70', "Ishlangan10 000 000 so'm", "Xatolar1 ta1 000 000 so'm", "Invoys40 000 so'm409 000 000 so'm90%", 'Topshiriq mukofoti—150 000 so']) expect(text).toContain(part);
    await click('Ishlangan');
    expect(textOf(dialog())).toContain("60 ta · jami 2 400 000 so'm");
    expect(dialog()!.querySelectorAll('li')).toHaveLength(50);
    await click('Yana 10 ta');
    expect(dialog()!.querySelectorAll('li')).toHaveLength(60);
    await click('Yopish');
    await click('Xatolar');
    expect(textOf(dialog())).toContain("AB-71 000 000 so'mInvoys · 02.12.2026Og'irlik xato");
  });
});

it("yuklash xatosi 0 bo'lib ko'rinmaydi, har blok o'zi qayta yuklanadi", async () => {
  failing = /\/workers\/|\/medals\//;
  await open();
  expect(document.querySelectorAll('[role="alert"]').length).toBeGreaterThanOrEqual(5);
  expect(textOf()).not.toMatch(/(?<!\d)0 so'm|0 ta|yo'q/);
  failing = null;
  extraMedals = [];
  await click('Qayta urinish: Qolgan haq');
  expect(textOf(card('Qolgan haq'))).toContain("3 000 000 so'm");
  expect(textOf(card('Bajarilgan ish'))).toContain("yuklab bo'lmadi");
});

describe('kim nimani ko‘radi', () => {
  it("o'z profili: filiali bor, tahrirlash yo'q", async () => {
    await open();
    expect(textOf()).toContain('Oltiariq');
    expect(find('Tahrirlash') ?? find('Arxivlash')).toBeUndefined();
    expect(unnamedControls()).toEqual([]);
  });

  it("begona sahifaga so'rov ham ketmaydi, ruxsat yo'qligi aytiladi", async () => {
    await open('/workers/5');
    expect(textOf()).toContain("ruxsat yo'q");
    expect(apiClient.get).not.toHaveBeenCalled();
  });

  it("noto'g'ri manzil: xodim topilmadi", async () => {
    role = 'ADMIN';
    await open('/workers/new');
    expect(textOf()).toContain('Xodim topilmadi');
  });
});

describe('admin xodim sahifasida', () => {
  beforeEach(() => { role = 'ADMIN'; });

  it('arxivdagi xodim belgilangan va qaytariladi', async () => {
    worker.active = false;
    await open('/workers/5');
    expect(textOf()).toContain('Arxivda');
    expect(find('Arxivlash')).toBeUndefined();
    await click('Arxivdan qaytarish');
    expect(asked[0].title).toBe('Sardor Bek arxivdan qaytarilsinmi?');
    expect(apiClient.put).toHaveBeenCalledWith('/users/5', { active: true });
  });

  it("rol to'g'ri ko'rinadi, tozalangan oylik va filial cheklovi yuboriladi, server yasagan email ko'rinmaydi", async () => {
    await open('/workers/5');
    expect(textOf()).not.toContain('@local.test');
    await click('Tahrirlash');
    expect((field('Rol') as HTMLSelectElement).selectedOptions[0].textContent).toBe('Sotuvchi');
    expect([...(field('Rol') as HTMLSelectElement).options].map((o) => o.value)).toEqual(['DEKLARANT', 'SELLER', 'CERTIFICATE_WORKER', 'MANAGER', 'ADMIN']);
    expect(field('Aloqa emaili').value).toBe('');
    expect(field('Oylik maosh').value).toBe('500 000');
    expect(unnamedControls()).toEqual([]);
    await type(field('Oylik maosh'), '');
    await type(field('Filial'), 'all');
    await click('Saqlash');
    expect(vi.mocked(apiClient.put).mock.calls).toEqual([['/users/5', { name: 'Sardor Bek', phone: '+998901234567', googleEmail: 's@gmail.com', role: 'SELLER', branchId: null, salary: null }]]);
    expect(success).toHaveBeenCalledWith("Xodim ma'lumotlari saqlandi");
    expect(dialog()).toBeNull();
  });

  it.each(['MANAGER', 'ADMIN'])("%s boshqa rolga o'tsa, barcha filiallar o'zi berilmaydi", async (from) => {
    worker = { ...worker, role: from, branch: null };
    await open('/workers/5');
    await click('Tahrirlash');
    await type(field('Rol'), 'DEKLARANT');
    expect(field('Filial').value).toBe('');
    await click('Saqlash');
    expect(apiClient.put).not.toHaveBeenCalled();
    expect(field('Filial').getAttribute('aria-invalid')).toBe('true');
    await type(field('Filial'), '4');
    await click('Saqlash');
    expect(vi.mocked(apiClient.put).mock.calls[0][1]).toMatchObject({ role: 'DEKLARANT', branchId: 4 });
  });

  it("yozilgani so'ramay yo'qolmaydi, xato maydon yonida chiqadi", async () => {
    await open('/workers/5');
    await click('Tahrirlash');
    await type(field('Telefon'), '12');
    await click('Saqlash');
    expect(apiClient.put).not.toHaveBeenCalled();
    expect(field('Telefon').getAttribute('aria-invalid')).toBe('true');
    agree = false;
    await click('Bekor qilish');
    expect(asked).toHaveLength(1);
    expect(dialog()).not.toBeNull();
  });
});

describe('ishlangan pul grafigi', () => {
  const chart = () => card('Bajarilgan ish').querySelector<HTMLElement>('figure [role="slider"]');
  it("ustun bosilsa summasi yozuv bo'lib chiqadi, klaviatura bilan ham", async () => {
    await open();
    expect(textOf(card('Bajarilgan ish'))).toContain("Ishlangan pul, oylar bo'yichaEng ko'pi 2026-yil mart: 5 000 000 so'm");
    await act(async () => chart()!.querySelector<HTMLElement>('[data-key="2026-04"]')!.click());
    expect(textOf(card('Bajarilgan ish').querySelector('figcaption'))).toContain("2026-yil aprel: 5 000 000 so'm");
    await act(async () => { chart()!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })); });
    expect(chart()!.getAttribute('aria-valuetext')).toBe('2026-yil may: pul ishlanmagan');
  });

  it("bir kunlik yoki puli yo'q davrda chizilmaydi", async () => {
    work = { ...work, since: new Date().toISOString() };
    await open('/profile?davr=bugun');
    expect(chart()).toBeNull();
  });

  it("qisqa davr kunlarga, uzuni oylarga bo'linadi, bo'sh kun ham ko'rinadi, yig'indi o'zgarmaydi", () => {
    const now = new Date('2026-12-28T20:30:00Z'); // Toshkentda 29-dekabr
    const week = earningBars([{ date: '2026-12-24', amountUzs: 10 }, { date: '2026-12-29', amountUzs: 5 }], '2026-12-22T19:00:00Z', now);
    expect(week.unit).toBe('kun');
    expect(week.bars.map(({ tick, amountUzs }) => [tick, amountUzs])).toEqual([['23', 0], ['24', 10], ['25', 0], ['26', 0], ['27', 0], ['28', 0], ['29', 5]]);
    const season = earningBars(work.days, SEASON, now);
    expect([season.unit, season.bars.length, season.bars[0].label, season.bars.at(-1)!.tick]).toEqual(['oy', 11, '2026-yil fevral', 'Dek']);
    expect(season.bars.reduce((sum, bar) => sum + bar.amountUzs, 0)).toBe(10_000_000);
    expect(earningBars([], '2026-12-14T19:00:00Z', new Date('2027-02-03T06:00:00Z')).bars.map(({ key }) => key)).toEqual(['2026-12', '2027-01', '2027-02']);
  });
});

it('faollik xaritasi klaviatura va bosish bilan ham gapiradi', async () => {
  await open();
  const map = card('Faollik').querySelector<HTMLElement>('[role="slider"]')!;
  const press = (key: string) => act(async () => { map.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true })); });
  await press('End');
  expect(map.getAttribute('aria-valuetext')).toContain('4 ta bosqich');
  await press('ArrowUp');
  expect(map.getAttribute('aria-valuetext')).toContain("ish yo'q");
  const today = [...map.querySelectorAll<HTMLElement>('[data-key]')].at(-1)!;
  await act(async () => today.click());
  expect(textOf(card('Faollik'))).toContain(': 4 ta bosqich');
});

it("1 mln so'mlik sifat mukofoti Top Fragger'dan alohida medal bo'lib turadi", async () => {
  await open();
  await click('Ace');
  expect(textOf(card('Medallar'))).toContain("Mukofoti: 1 000 000 so'm va 100 XP");
  await click('Top Fragger');
  expect(textOf(card('Medallar'))).toContain("Mukofoti: 500 000 so'm va 100 XP");
});

it("medal izohida uni olish sharti ham aytiladi", async () => {
  await open();
  const conditionOf = async (name: string) => { await click(name); return textOf(card('Medallar')); };
  expect(await conditionOf('Entry Fragger')).toContain('Shart: haftada kamida 10 ta fura');
  expect(await conditionOf('Overwatch')).toContain('Shart: haftada kamida 10 ta fura va admin tasdiqlagan 2 ta xato');
  expect(await conditionOf('Midnight Operative')).toContain('Shart: oyda kamida 35 ta fura');
});

it("to'xtatilgan choraklik medallar faqat oldin olgan xodimda ko'rinadi", async () => {
  extraMedals = [{ id: 9, userId: 1, medalType: 'COMPANY_PILLAR', period: '2026-Q3', xpBonus: 300, awardedAt: '' }];
  await open();
  expect(textOf(card('Medallar'))).not.toContain('Clutch Master');
  await click('The Global Elite');
  expect(textOf(card('Medallar'))).toContain('Bu medal endi berilmaydiOlingan: 2026-yil 3-chorak');
});

it("medal bosilsa izohi ochiladi, olinmagani so'z bilan aytiladi", async () => {
  await open();
  expect(textOf(find('Flawless Defuser')!)).toContain('1 marta');
  await click('Entry Fragger');
  expect(textOf(card('Medallar'))).toContain("Mukofoti: 100 000 so'm va 20 XPHali olinmagan");
  await click('Flawless Defuser');
  expect(textOf(card('Medallar'))).toContain('Olingan: 2026-yil 50-hafta');
});

it("bonusi yo'q xodimda bonus kartasi yo'q", async () => {
  await open();
  expect(textOf(card('Mijoz bonusi'))).toContain("300 000 so'm qoldi");
  await act(async () => root.unmount());
  const get = vi.mocked(apiClient.get).getMockImplementation()!;
  vi.mocked(apiClient.get).mockImplementation(async (url, config) => (url.endsWith('/client-bonuses') ? { data: { totalBonusUzs: 0, paidBonusUzs: 0, balanceBonusUzs: 0, bonuses: [] } } : get(url, config)));
  await open();
  expect(card('Mijoz bonusi')).toBeUndefined();
});

it('matnlar', () => {
  expect([money(1_234_567), money(-500), money(1250.5, 'USD'), money(-0.001)]).toEqual(["1 234 567 so'm", "−500 so'm", '1 250,50 $', "0 so'm"]);
  expect([dateText('2026-12-28T00:00:00Z'), dateText('2026-12-28T20:30:00Z')]).toEqual(['28.12.2026', '29.12.2026, 01:30']);
  expect(rangeText('2026-12-28T19:00:00Z', new Date('2026-12-29T06:00:00Z'))).toBe('29.12.2026');
  expect(givenText({ id: 1, date: '', comment: null, amount: 0, given: { amount: 10, currency: 'USD', rate: null } })).toContain('hisobga kirmagan');
  expect([2, 8, 14, 22].map(greeting)).toEqual(['Xayrli tun', 'Xayrli tong', 'Xayrli kun', 'Xayrli kech']);
  expect([realEmail('user_1@local.test'), realEmail('a@b.uz'), realEmail(null)]).toEqual(['', 'a@b.uz', '']);
});
