// @vitest-environment jsdom
import { act, createElement as h } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import toast from 'react-hot-toast';
import { RouterProvider, createMemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { localInput } from '../components/leads/leadDraft';
import type { LeadFull } from '../components/leads/leadStages';
import apiClient from '../lib/api';
import { setConfirmHandler } from '../lib/confirmAction';
import { unnamedControls } from '../test-controls';
import LeadDetail from './LeadDetail';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
vi.mock('../lib/api', () => ({ default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() } }));
let user = { id: 1, name: 'Oybek', role: 'ADMIN' };
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ user }) }));

const days = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString();
const makeLead = (over: Partial<LeadFull> = {}): LeadFull => ({
  id: 5, companyName: 'Iqbol', inn: null, productType: null, phone: '901234567', contactPerson: 'Aziz', estimatedExportVolume: '100 tonna', region: 'Namangan viloyati', district: null,
  exportedCountries: null, partners: null, stage: 'COLD', lostReason: null, nextCallAt: null, hasDiscount: false, createdAt: '2026-12-01T05:00:00Z', clientId: null, client: null, assignedTo: null, activities: [], ...over,
});
const activity = (id: number, type: string, note: string) => ({ id, type, note, createdAt: '2026-12-20T05:00:00Z', user: { id: 7, name: 'Dilshod' } });

let lead: LeadFull | Error;
let queue: number[];
let root: Root;
let host: HTMLDivElement;
let router: ReturnType<typeof createMemoryRouter>;
let asked: string[];
let agree: boolean;
const Elsewhere = () => h('output', null, useLocation().pathname);
const render = async () => {
  host = document.body.appendChild(document.createElement('div'));
  root = createRoot(host);
  router = createMemoryRouter([{ path: '/leads/:id', element: h(LeadDetail) }, { path: '*', element: h(Elsewhere) }], { initialEntries: ['/leads/5'] });
  await act(async () => root.render(h(RouterProvider, { router })));
};
const at = () => router.state.location;
beforeEach(() => {
  user = { id: 1, name: 'Oybek', role: 'ADMIN' };
  lead = makeLead(); queue = []; asked = []; agree = true;
  sessionStorage.clear();
  setConfirmHandler(async ({ title }) => { asked.push(title); return agree; });
  vi.mocked(apiClient.get).mockReset().mockImplementation(async (url: string) => {
    if (url === '/workers') return { data: [{ id: 7, name: 'Dilshod', role: 'SELLER' }, { id: 9, name: 'Ketgan', role: 'SELLER', active: false }] };
    if (url === '/leads') return { data: { data: queue.map((id) => ({ id })), total: queue.length } };
    if (lead instanceof Error) throw lead;
    return { data: { ...lead, id: Number(url.split('/').pop()) } };
  });
  vi.mocked(apiClient.put).mockReset().mockImplementation(async (_url: string, body: unknown) => ({ data: { ...lead, ...(body as object) } }));
  vi.mocked(apiClient.delete).mockReset().mockResolvedValue({ data: { success: true } });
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
const has = (name: string) => [...document.querySelectorAll('button')].some((b) => b.textContent!.trim() === name);
const click = (el: HTMLElement) => act(async () => el.click());
type Field = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
const field = (label: string, scope: ParentNode = document) => {
  const found = [...scope.querySelectorAll('label')].find((l) => l.textContent!.replace('*', '').trim() === label);
  if (!found) throw new Error(`Maydon topilmadi: ${label}`);
  return (found.control ?? document.getElementById(found.htmlFor)) as Field;
};
const type = (el: Field, value: string) => act(async () => {
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value')!.set!.call(el, value);
  el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }));
});
const dialog = () => document.querySelector('[role="dialog"]')!;
const puts = () => vi.mocked(apiClient.put).mock.calls.map(([, body]) => body);
const text = () => document.body.textContent!;

describe('qo‘ng‘iroq natijasi', () => {
  it('yozuv, bosqich va keyingi vaqt bitta so‘rovda; sahifa yo‘qolib qolmaydi, maydonlar tozalanadi', async () => {
    const success = vi.spyOn(toast, 'success');
    await render();
    await type(field('Nima gaplashildi?'), ' Narx so‘radi ');
    await type(field('Bosqich'), 'IN_PROGRESS');
    await click(button('Ertaga'));
    const tomorrow = new Date(); tomorrow.setDate(tomorrow.getDate() + 1); tomorrow.setHours(10, 0, 0, 0);
    const page = document.querySelector('h1');
    await click(button('Saqlash'));
    expect(puts()).toEqual([{ activity: { type: 'call', note: 'Narx so‘radi' }, stage: 'IN_PROGRESS', nextCallAt: tomorrow.toISOString() }]);
    expect(success).toHaveBeenCalledWith("Qo'ng'iroq saqlandi");
    expect(document.querySelector('h1')).toBe(page);
    expect(vi.mocked(apiClient.get).mock.calls.filter(([url]) => url === '/leads/5')).toHaveLength(1);
    expect(field('Nima gaplashildi?').value).toBe('');
    expect(field('Bosqich').value).toBe('IN_PROGRESS');
  });

  it('saqlanmasa yozilgani joyida qoladi', async () => {
    vi.spyOn(toast, 'error');
    vi.mocked(apiClient.put).mockRejectedValue({ request: {} });
    await render();
    await type(field('Nima gaplashildi?'), 'Narx');
    await click(button('Saqlash'));
    expect(field('Nima gaplashildi?').value).toBe('Narx');
    expect(toast.error).toHaveBeenCalledWith("Saqlanmadi: serverga ulanib bo'lmadi. Internetni tekshirib, qayta urinib ko'ring.");
  });

  it('bugungi qo‘ng‘iroq qilindi, yangi vaqt tanlanmadi — navbatdan chiqadi; izoh yozilsa, reja turadi', async () => {
    lead = makeLead({ nextCallAt: days(-2) });
    await render();
    expect(text()).toContain("Qo'ng'iroq: 2 kun kechikdi");
    expect(field("Keyingi qo'ng'iroq").value).toBe('');
    expect(text()).toContain('lid bugungi navbatdan chiqadi');
    await click(button('Izoh'));
    await type(field('Izoh'), 'Direktor safarda');
    await click(button('Saqlash'));
    await click(button("Qo'ng'iroq"));
    await type(field('Nima gaplashildi?'), 'Gaplashdik');
    await click(button('Saqlash'));
    expect(puts()).toEqual([{ activity: { type: 'comment', note: 'Direktor safarda' } }, { activity: { type: 'call', note: 'Gaplashdik' }, nextCallAt: null }]);
  });

  it('kelajakdagi reja maydonda turadi, qo‘ng‘iroq yozilsa ham o‘chmaydi; «Kerak emas» olib tashlaydi', async () => {
    const plan = days(5);
    lead = makeLead({ nextCallAt: plan });
    await render();
    expect(field("Keyingi qo'ng'iroq").value).toBe(localInput(new Date(plan)));
    await type(field('Nima gaplashildi?'), 'Gaplashdik');
    await click(button('Saqlash'));
    await click(button('Kerak emas'));
    await click(button('Saqlash'));
    expect(puts()).toEqual([{ activity: { type: 'call', note: 'Gaplashdik' } }, { nextCallAt: null }]);
  });

  it('o‘tib ketgan vaqt va bo‘sh natija saqlanmaydi, sababi maydon ostida', async () => {
    await render();
    await click(button('Saqlash'));
    expect(document.activeElement).toBe(field('Nima gaplashildi?'));
    await type(field("Keyingi qo'ng'iroq"), localInput(new Date(Date.now() - 3_600_000)));
    await click(button('Saqlash'));
    const plan = field("Keyingi qo'ng'iroq");
    expect(document.getElementById(plan.getAttribute('aria-describedby')!)!.textContent).toBe("Bu vaqt o'tib ketgan, keyingisini tanlang");
    expect(puts()).toEqual([]);
  });

  it('rad etdi: sababi so‘raladi, eski qo‘ng‘iroq vaqti olib tashlanadi', async () => {
    lead = makeLead({ nextCallAt: days(3) });
    await render();
    await type(field('Bosqich'), 'CLOSED_LOST');
    expect(text()).not.toContain("Keyingi qo'ng'iroq");
    await type(field('Rad etish sababi'), 'Narx');
    await click(button('Saqlash'));
    expect(puts()).toEqual([{ stage: 'CLOSED_LOST', lostReason: 'Narx', nextCallAt: null }]);
  });
});

describe('mijozga o‘tkazish', () => {
  it('sotuvchi: lid darhol o‘tadi, sahifada qoladi', async () => {
    user = { id: 7, name: 'Dilshod', role: 'SELLER' };
    await render();
    await type(field('Bosqich'), 'CLOSED_WON');
    expect(text()).toContain('adminga karta ochish haqida xabar boradi');
    await click(button('Saqlash'));
    expect(puts()).toEqual([{ stage: 'CLOSED_WON' }]);
    expect(at().pathname).toBe('/leads/5');
    expect(text()).toContain('Mijoz kartasi hali ochilmagan, uni admin ochadi.');
    expect(has('Mijoz kartasini ochish')).toBe(false);
  });

  it('admin: yozuv saqlanadi, bosqichni mijoz formasi o‘zgartiradi; chiqishda so‘ralmaydi', async () => {
    await render();
    await type(field('Nima gaplashildi?'), 'Kelishdik');
    await type(field('Bosqich'), 'CLOSED_WON');
    await click(button('Mijoz kartasini ochish'));
    expect(puts()).toEqual([{ activity: { type: 'call', note: 'Kelishdik' } }]);
    expect(at().pathname).toBe('/clients/new');
    expect(at().state).toMatchObject({ openAddForm: true, fromLead: true, leadData: { id: 5 } });
    expect(asked).toEqual([]);
  });

  it('kartasi bor mijozga ikkinchisi taklif qilinmaydi', async () => {
    lead = makeLead({ stage: 'CLOSED_WON', clientId: 3, client: { id: 3, name: 'Iqbol MCHJ' } });
    await render();
    expect(text()).toContain('Mijoz kartasi: Iqbol MCHJ');
    expect(has('Mijoz kartasini ochish')).toBe(false);
    await click(button("Kartani ko'rish"));
    expect(at()).toMatchObject({ pathname: '/clients', state: { openClientId: 3 } });
  });
});

describe('ma‘lumotlarni tahrirlash', () => {
  it('faqat o‘zgargani yuboriladi: importdagi viloyat va «100 tonna» yo‘qolmaydi, yozilayotgan natija ham', async () => {
    lead = makeLead({ assignedTo: { id: 9, name: 'Ketgan' } });
    await render();
    await type(field('Nima gaplashildi?'), 'Yozib turibman');
    await click(button('Tahrirlash'));
    expect(field('Viloyat', dialog()).value).toBe('Namangan viloyati');
    expect(field('Taxminiy hajmi, tonna', dialog()).value).toBe('100 tonna');
    expect([...(field('Sotuvchi', dialog()) as HTMLSelectElement).options].map((o) => o.textContent)).toEqual(['Biriktirilmagan', 'Ketgan', 'Dilshod']);
    expect(field('Sotuvchi', dialog()).value).toBe('9');
    expect(unnamedControls(dialog())).toEqual([]);
    await type(field('STIR', dialog()), '123456789');
    await click(field('Chegirma berilgan', dialog()));
    await click(button('Saqlash', dialog()));
    expect(puts()).toEqual([{ inn: '123456789', hasDiscount: true }]);
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(field('Nima gaplashildi?').value).toBe('Yozib turibman');
  });

  it('bekor qilingan qiymat qayta ochilganda turmaydi', async () => {
    await render();
    await click(button('Tahrirlash'));
    await type(field('Firma nomi', dialog()), 'Boshqa');
    await click(button('Bekor qilish', dialog()));
    await click(button('Tahrirlash'));
    expect(field('Firma nomi', dialog()).value).toBe('Iqbol');
  });
});

describe('sahifadan chiqish', () => {
  it('saqlanmagan yozuv bo‘lsa so‘raladi, rad etilsa joyida qoladi', async () => {
    agree = false;
    await render();
    await type(field('Nima gaplashildi?'), 'Narx');
    await act(async () => { await router.navigate('/leads'); });
    expect(asked).toEqual(["Qo'ng'iroq natijasi saqlanmagan"]);
    expect(at().pathname).toBe('/leads/5');
    expect(field('Nima gaplashildi?').value).toBe('Narx');
    agree = true;
    await act(async () => { await router.navigate('/leads'); });
    expect(at().pathname).toBe('/leads');
  });

  it('bugungi navbat: keyingi lidga ro‘yxatga qaytmasdan o‘tiladi, ro‘yxat filtri saqlanadi', async () => {
    sessionStorage.setItem('leads_view', JSON.stringify({ seller: '7', search: 'Iqbol' }));
    queue = [5, 8];
    await render();
    expect(vi.mocked(apiClient.get).mock.calls.find(([url]) => url === '/leads')![1]).toEqual({ params: { assignedToId: '7', reminder: 'due', limit: 100 } });
    expect(text()).toContain('Bugungi navbat: 1 / 2');
    await click(button('Keyingi lid'));
    expect(at().pathname).toBe('/leads/8');
    expect(text()).toContain('Bugungi navbat: 2 / 2');
    expect(has('Keyingi lid')).toBe(false);
  });
});

describe('yuklanmadi', () => {
  it('internet uzilgan: «topilmadi» deyilmaydi, sahifadan chiqarilmaydi', async () => {
    lead = new Error('Network Error');
    await render();
    expect(document.querySelector('[role="alert"]')!.textContent).toContain("Lidni yuklab bo'lmadi");
    expect(at().pathname).toBe('/leads/5');
    lead = makeLead();
    await click(button('Qayta urinish'));
    expect(document.querySelector('h1')!.textContent).toBe('Iqbol');
  });

  it('o‘chirilgan lid: qayta urinish taklif qilinmaydi', async () => {
    lead = Object.assign(new Error('404'), { response: { status: 404 } });
    await render();
    expect(document.querySelector('[role="alert"]')!.textContent).toContain('Lid topilmadi');
    expect(has('Qayta urinish')).toBe(false);
  });
});

describe('tarix va huquqlar', () => {
  it('yozuv turi so‘z bilan ko‘rinadi; uzun tarix qisqartiriladi; hamma tugma va maydon nomlangan', async () => {
    lead = makeLead({ activities: [activity(1, 'call', 'Gaplashdik'), activity(2, 'stage_change', 'Bosqich: Yangi → Aloqada'), activity(3, 'created', 'Lid yaratildi'), ...[4, 5, 6].map((id) => activity(id, 'comment', `Izoh ${id}`))] });
    await render();
    const items = () => [...document.querySelectorAll('[aria-labelledby="lead-history"] li')].map((li) => li.textContent!);
    expect(items()).toHaveLength(5);
    expect(items()[0]).toMatch(/^Qo'ng'iroqGaplashdikDilshod, /);
    expect(items()[1]).toMatch(/^Bosqich o'zgardiYangi → Aloqada/);
    expect(items()[2]).toMatch(/^Lid yaratildiDilshod/);
    expect(unnamedControls()).toEqual([]);
    await click(button("Hammasini ko'rish (6)"));
    expect(items()).toHaveLength(6);
    await click(button(/^Yozuvni o'chirish: Qo'ng'iroq/));
    expect(apiClient.delete).toHaveBeenCalledWith('/leads/5/activities/1');
    expect(items()).toHaveLength(5);
  });

  it('o‘chirish tugmasi faqat huquqi borga: admin, menejer yoki lid egasi', async () => {
    user = { id: 7, name: 'Dilshod', role: 'SELLER' };
    lead = makeLead({ assignedTo: { id: 8, name: 'Boshqa' }, activities: [activity(1, 'call', 'x')] });
    await render();
    expect(has("Lidni o'chirish")).toBe(false);
    expect(document.querySelector('[aria-label^="Yozuvni o\'chirish"]')).toBeNull();
    await act(async () => root.unmount()); host.remove();
    lead = makeLead({ assignedTo: { id: 7, name: 'Dilshod' } });
    await render();
    await click(button("Lidni o'chirish"));
    expect(at().pathname).toBe('/leads');
  });
});
