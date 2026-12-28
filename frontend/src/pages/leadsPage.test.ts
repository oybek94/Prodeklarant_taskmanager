// @vitest-environment jsdom
import { act, createElement as h } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import toast from 'react-hot-toast';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import apiClient from '../lib/api';
import { setConfirmHandler } from '../lib/confirmAction';
import { unnamedControls } from '../test-controls';
import Leads from './Leads';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
vi.mock('../lib/api', () => ({ default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() } }));
let mobile = false;
vi.mock('../utils/useIsMobile', () => ({ useIsMobile: () => mobile }));

const lead = (id: number, over = {}) => ({
  id, companyName: `Firma ${id}`, inn: null, productType: null, phone: '90 123 45 67', contactPerson: 'Aziz Karimov', estimatedExportVolume: '25',
  region: 'Namangan', district: 'Uychi', exportedCountries: 'Rossiya', partners: null, stage: 'COLD', lostReason: null, nextCallAt: null,
  createdAt: '2026-12-01T05:00:00Z', updatedAt: '2026-12-01T05:00:00Z', assignedTo: null, _count: { activities: 0 }, activities: [], ...over,
});
type Params = Record<string, string | number | undefined>;
let rows: ReturnType<typeof lead>[];
let respond: (params: Params) => unknown;
let counts: unknown;
const requests = (url = '/leads') => vi.mocked(apiClient.get).mock.calls.filter(([u]) => u === url).map(([, config]) => (config?.params ?? {}) as Params);

let root: Root;
let host: HTMLDivElement;
const Where = () => { const { pathname, search } = useLocation(); return h('output', { title: pathname + search }); };
const at = () => document.querySelector('output')!.title;
const settle = (ms = 0) => act(async () => { await new Promise((done) => setTimeout(done, ms)); });
const render = async (entry = '/leads') => {
  host = document.body.appendChild(document.createElement('div'));
  root = createRoot(host);
  await act(async () => root.render(h(MemoryRouter, { initialEntries: [entry] }, h(Leads), h(Where))));
  await settle();
};
beforeEach(() => {
  mobile = false; rows = [lead(1), lead(2)];
  respond = () => ({ data: rows, total: rows.length });
  counts = { total: 40, due: 3, byStage: { COLD: 30, MEETING: 7 } };
  sessionStorage.clear();
  setConfirmHandler(async () => true);
  vi.mocked(apiClient.get).mockReset().mockImplementation(async (url: string, config?: { params?: unknown }) => {
    if (url === '/workers') return { data: [{ id: 7, name: 'Dilshod', role: 'SELLER' }, { id: 8, name: 'Deklarant', role: 'DEKLARANT' }] };
    const value = url === '/leads/counts' ? counts : respond((config?.params ?? {}) as Params);
    if (value instanceof Error) throw value;
    return { data: value };
  });
  vi.mocked(apiClient.post).mockReset().mockResolvedValue({ data: {} });
});
afterEach(async () => { await act(async () => root.unmount()); host.remove(); setConfirmHandler(null); vi.restoreAllMocks(); });

const button = (name: string | RegExp, scope: ParentNode = document) => {
  const found = [...scope.querySelectorAll('button')].find((b) => {
    const label = b.getAttribute('aria-label') ?? b.textContent!.trim();
    return typeof name === 'string' ? label === name : name.test(label);
  });
  if (!found) throw new Error(`Tugma topilmadi: ${name}`);
  return found;
};
const click = (el: HTMLElement) => act(async () => el.click());
const field = (label: string, scope: ParentNode = document) => {
  const byLabel = [...scope.querySelectorAll('label')].find((l) => l.textContent!.replace('*', '').trim() === label);
  const found = byLabel ? document.getElementById(byLabel.htmlFor) : scope.querySelector(`[aria-label="${label}"]`);
  if (!found) throw new Error(`Maydon topilmadi: ${label}`);
  return found as HTMLInputElement;
};
const type = (el: HTMLInputElement | HTMLSelectElement, value: string) => act(async () => {
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value')!.set!.call(el, value);
  el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }));
});
const dialog = () => document.querySelector('[role="dialog"]')!;

describe('kompyuterdagi ro‘yxatdan ham qo‘ng‘iroq qilish mumkin', () => {
  it('raqam bosiladi, mas‘ul shaxs firma nomi ostida', async () => {
    await render();
    const call = document.querySelector<HTMLAnchorElement>('a[href="tel:+998901234567"]')!;
    expect(call.textContent).toBe('90 123 45 67');
    expect(document.querySelector('tbody tr')!.textContent).toContain('Aziz Karimov');
  });

  it('hamma katakcha, maydon va tugmaning nomi bor', async () => {
    await render();
    expect(unnamedControls()).toEqual([]);
    expect(field('Tanlash: Firma 1').type).toBe('checkbox');
  });
});

describe('CRM voronkasidan o‘tish', () => {
  it('havoladagi bosqich ochiladi, oldingi filtrlar aralashmaydi, manzil tozalanadi', async () => {
    sessionStorage.setItem('leads_view', JSON.stringify({ tab: 'COLD', search: 'eski qidiruv', page: 4 }));
    await render('/leads?stage=MEETING');
    expect(requests().at(-1)).toMatchObject({ stage: 'MEETING', page: 1 });
    expect(requests().every((params) => params.search === undefined)).toBe(true);
    expect(at()).toBe('/leads');
  });

  it('notanish bosqich e‘tiborga olinmaydi', async () => {
    await render('/leads?stage=YOQ');
    expect(requests().at(-1)!.stage).toBeUndefined();
  });
});

describe('yangi lid oynasi', () => {
  const open = async () => { await render(); await click(button('Yangi lid')); };

  it('telefon va mas‘ul shaxs yuboriladi', async () => {
    await open();
    await type(field('Firma nomi', dialog()), 'Iqbol Trade');
    await type(field('Telefon', dialog()), '+998 90 123 45 67');
    await type(field("Mas'ul shaxs", dialog()), 'Aziz');
    await type(field('Viloyat', dialog()), "Farg'ona");
    await click(button("Lid qo'shish"));
    expect(apiClient.post).toHaveBeenCalledWith('/leads', expect.objectContaining({ companyName: 'Iqbol Trade', phone: '+998 90 123 45 67', contactPerson: 'Aziz', region: "Farg'ona" }));
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });

  it('firma nomi bo‘sh: xato maydon ostida, fokus o‘sha yerda, so‘rov ketmaydi', async () => {
    const error = vi.spyOn(toast, 'error');
    await open();
    await click(button("Lid qo'shish"));
    const name = field('Firma nomi', dialog());
    expect(name.getAttribute('aria-invalid')).toBe('true');
    expect(document.getElementById(name.getAttribute('aria-describedby')!)!.textContent).toBe('Firma nomini yozing');
    expect(document.activeElement).toBe(name);
    expect(apiClient.post).not.toHaveBeenCalled();
    expect(error).not.toHaveBeenCalled();
  });

  it('hajm maydoni faqat son qabul qiladi, birligi yozilgan', async () => {
    await open();
    expect(field('Taxminiy hajmi, tonna', dialog()).type).toBe('number');
    expect(unnamedControls(dialog())).toEqual([]);
  });
});

const hours = (n: number) => new Date(Date.now() + n * 3_600_000).toISOString();
const tab = (name: string) => button(new RegExp(`^${name}`), document.querySelector('[aria-label="Bosqichlar"]')!);
const rowOf = (name: string) => [...document.querySelectorAll('tbody tr')].find((tr) => tr.textContent!.includes(name))!;
const offline = () => new Error('Network Error');

describe('tablarda nechta lid borligi ko‘rinadi', () => {
  it('bugungi qo‘ng‘iroqlar va bosqichlar soni; lid yo‘q bosqichda 0', async () => {
    await render();
    expect(tab("Bugun qo'ng'iroq").textContent).toBe("Bugun qo'ng'iroq3");
    expect(tab('Barchasi').textContent).toBe('Barchasi40');
    expect(tab('Uchrashuv').textContent).toBe('Uchrashuv7');
    expect(tab('Rad etdi').textContent).toBe('Rad etdi0');
  });

  it('sonlar ro‘yxat bilan bir xil filtrda; sonlar kelmasa sahifa ishlayveradi', async () => {
    counts = offline();
    await render();
    await type(field('Viloyat'), 'Namangan');
    expect(requests('/leads/counts').at(-1)).toEqual({ region: 'Namangan' });
    expect(tab('Uchrashuv').textContent).toBe('Uchrashuv');
    expect(document.querySelectorAll('tbody tr')).toHaveLength(2);
  });

  it('«Bugun qo‘ng‘iroq»: tartibni server belgilaydi, ustun tanlansa — ustun', async () => {
    await render();
    await click(tab("Bugun qo'ng'iroq"));
    expect(requests().at(-1)).toEqual({ reminder: 'due', page: 1, limit: 25 });
    await click(button("Keyingi qo'ng'iroq"));
    expect(requests().at(-1)).toMatchObject({ sortField: 'nextCallAt', sortOrder: 'asc' });
    expect(document.querySelector('th[aria-sort="ascending"]')!.textContent).toBe("Keyingi qo'ng'iroq");
  });
});

describe('qo‘ng‘iroq vaqti', () => {
  it('kechikkani so‘z bilan ham aytiladi, miltillamaydi; ishi tugagan lidda ko‘rsatilmaydi', async () => {
    rows = [lead(1, { nextCallAt: hours(-72) }), lead(2, { nextCallAt: hours(30 * 24) }), lead(3, { stage: 'WRONG_NUMBER', nextCallAt: hours(-72) })];
    await render();
    expect(rowOf('Firma 1').textContent).toContain('3 kun kechikdi');
    expect(rowOf('Firma 2').textContent).toMatch(/\d\d\.\d\d(\.\d{4})?, \d\d:\d\d/);
    expect(rowOf('Firma 3').textContent).not.toContain('kechikdi');
    expect(document.querySelector('tbody')!.innerHTML).not.toContain('animate-pulse');
  });
});

describe('holatlar bir-biridan farq qiladi', () => {
  it('yuklanmadi: «topilmadi» deyilmaydi, qayta urinish mumkin', async () => {
    respond = () => offline();
    await render();
    const alert = document.querySelector('[role="alert"]')!;
    expect(alert.textContent).toContain("Lidlarni yuklab bo'lmadi");
    expect(document.body.textContent).not.toContain('topilmadi');
    respond = () => ({ data: rows, total: 2 });
    await click(button('Qayta urinish'));
    expect(document.querySelectorAll('tbody tr')).toHaveLength(2);
  });

  it('filtrga mos kelmadi: tozalash tugmasi filtrni olib tashlaydi', async () => {
    respond = (params) => (params.region ? { data: [], total: 0 } : { data: rows, total: 2 });
    await render();
    await type(field('Viloyat'), 'Navoiy');
    expect(document.body.textContent).toContain('Filtrga mos lid topilmadi');
    await click(button('Filtrni tozalash'));
    expect(field('Viloyat').value).toBe('');
    expect(document.querySelectorAll('tbody tr')).toHaveLength(2);
  });

  it('hali lid yo‘q: birinchisini qo‘shish taklif qilinadi', async () => {
    rows = [];
    await render();
    await click(button("Birinchi lidni qo'shish"));
    expect(dialog().getAttribute('aria-label')).toBe('Yangi lid');
  });

  it('bo‘sh bosqichda «hali lid yo‘q» deyilmaydi', async () => {
    rows = [];
    await render('/leads?stage=MEETING');
    expect(document.body.textContent).toContain("Bu bosqichda lid yo'q");
  });

  it('oxirgi sahifadagi lidlar o‘chirilgan bo‘lsa, mavjud sahifaga qaytadi', async () => {
    sessionStorage.setItem('leads_view', JSON.stringify({ page: 5 }));
    respond = (params) => ({ data: params.page === 5 ? [] : rows, total: 30 });
    await render();
    expect(requests().at(-1)!.page).toBe(2);
    expect(document.querySelectorAll('tbody tr')).toHaveLength(2);
  });
});

describe('filtrlar', () => {
  it('yozish to‘xtagach bitta so‘rov ketadi, shu payt eski qatorlar joyida turadi', async () => {
    await render();
    const before = requests().length;
    for (const value of ['R', 'Ro', 'Ros']) await type(field('Eksport davlati'), value);
    expect(requests()).toHaveLength(before);
    let finish = () => {};
    vi.mocked(apiClient.get).mockImplementation((url: string) => (url === '/leads' ? new Promise((done) => { finish = () => done({ data: { data: [], total: 0 } }); }) : Promise.resolve({ data: { total: 0, due: 0, byStage: {} } })));
    await settle(450);
    expect(requests()).toHaveLength(before + 1);
    expect(requests().at(-1)).toMatchObject({ exportedCountries: 'Ros', page: 1 });
    expect(document.querySelectorAll('tbody tr')).toHaveLength(2);
    expect(document.querySelector('[aria-busy="true"]')).not.toBeNull();
    await act(async () => finish());
    expect(document.querySelector('[aria-busy="true"]')).toBeNull();
  });

  it('sotuvchi: faqat lid bilan ishlaydiganlar va biriktirilmaganlar', async () => {
    await render();
    const options = [...field('Sotuvchi').querySelectorAll('option')].map((o) => o.textContent);
    expect(options).toEqual(['Sotuvchi', 'Biriktirilmagan', 'Dilshod']);
    await type(field('Sotuvchi'), 'none');
    expect(requests().at(-1)).toMatchObject({ assignedToId: 'none' });
  });

  it('sahifa qayta ochilganda filtr va tab joyida', async () => {
    await render();
    await click(tab('Uchrashuv'));
    await type(field('Viloyat'), 'Buxoro');
    await act(async () => root.unmount()); host.remove();
    await render();
    expect(requests().at(-1)).toMatchObject({ stage: 'MEETING', region: 'Buxoro' });
    expect(tab('Uchrashuv').getAttribute('aria-pressed')).toBe('true');
  });
});

describe('import', () => {
  const pick = async (response: unknown) => {
    await render();
    await click(button("Excel'dan import"));
    vi.mocked(apiClient.post).mockResolvedValue({ data: response });
    const input = field('Import fayli', dialog());
    Object.defineProperty(input, 'files', { value: [new File(['x'], 'lidlar.xlsx')], configurable: true });
    Object.defineProperty(input, 'value', { value: '', writable: true, configurable: true });
    await act(async () => { input.dispatchEvent(new Event('change', { bubbles: true })); });
  };

  it('ustunlar tartibi ko‘rsatiladi, natijada nechta qo‘shilgani va o‘tkazib yuborilgani aytiladi', async () => {
    const success = vi.spyOn(toast, 'success');
    await render();
    await click(button("Excel'dan import"));
    expect([...dialog().querySelectorAll('li')].map((li) => li.textContent).slice(0, 5)).toEqual(['AFirma nomi(majburiy)', 'BViloyat', 'CTuman', 'DSTIR', 'ETelefon']);
    await act(async () => root.unmount()); host.remove();
    await pick({ imported: 12, skipped: 2 });
    expect(success).toHaveBeenCalledWith("12 ta lid qo'shildi. 2 ta qator o'tkazib yuborildi: firma nomi yozilmagan");
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });
});

describe('tor ekran', () => {
  beforeEach(() => { mobile = true; });

  it('bugungi qo‘ng‘iroqlar tepada, qolganlari pastda; hamma tugma nomlangan', async () => {
    respond = (params) => (params.reminder === 'due' ? { data: [lead(9, { nextCallAt: hours(-48) })], total: 1 } : { data: [lead(1)], total: 1 });
    await render();
    expect([...document.querySelectorAll('h2')].map((el) => el.textContent)).toEqual(["Bugun qo'ng'iroq qilish kerak", 'Qolgan lidlar 1 ta']);
    expect(document.querySelector('table')).toBeNull();
    expect(unnamedControls()).toEqual([]);
  });

  it('import filtrlar ichida emas, sarlavha yonida', async () => {
    await render();
    expect(button('Filtrlar').getAttribute('aria-expanded')).toBe('false');
    await click(button("Excel'dan import"));
    expect(dialog().getAttribute('aria-label')).toBe("Excel'dan import");
  });
});

it('tanlanganlarni o‘chirish: faqat belgilanganlar yuboriladi', async () => {
  await render();
  await click(field('Tanlash: Firma 2'));
  expect((field('Sahifadagi barcha lidlarni tanlash') as HTMLInputElement).indeterminate).toBe(true);
  await click(button("1 tani o'chirish"));
  expect(apiClient.post).toHaveBeenCalledWith('/leads/bulk-delete', { ids: [2] });
});
