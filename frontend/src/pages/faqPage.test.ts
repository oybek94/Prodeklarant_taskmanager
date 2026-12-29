// @vitest-environment jsdom
import { act, createElement as h } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import toast from 'react-hot-toast';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getPageLabel } from '../hooks/usePresence';
import apiClient from '../lib/api';
import { setConfirmHandler, type ConfirmRequest } from '../lib/confirmAction';
import { controlName, unnamedControls } from '../test-controls';
import FAQ from './FAQ';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
vi.mock('../lib/api', () => ({ default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() } }));
let role = 'ADMIN';
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 1, name: 'A', role } }) }));

const item = (id: number, over = {}) => ({ id, question: `Savol ${id}`, answer: `Javob ${id}`, topic: null, imageUrl: null, imageDescription: null, orderIndex: 0, ...over });
let list: ReturnType<typeof item>[];
let fail: boolean;
let agree: boolean;
let asked: ConfirmRequest[];
let root: Root;
let host: HTMLDivElement;
let router: ReturnType<typeof createMemoryRouter>;
const success = vi.spyOn(toast, 'success');
const failure = vi.spyOn(toast, 'error');

beforeEach(() => {
  role = 'ADMIN';
  fail = false;
  agree = true;
  asked = [];
  success.mockClear();
  failure.mockClear();
  URL.createObjectURL = () => 'blob:x';
  URL.revokeObjectURL = () => {};
  list = [
    item(1, { topic: 'CMR', question: 'CMR 5-grafasi', answer: "Yuk soni yoziladi\n[RASM JOYI: grafa]\nhttps://customs.uz" }),
    item(2, { topic: 'CMR', question: 'CMR nusxalari', answer: 'Davlat to‘lovi bank orqali', imageUrl: '/uploads/images/a.png' }),
    item(3, { topic: 'Tranzit', question: 'Tranzit muddati', imageUrl: '/uploads/videos/t.mp4' }),
  ];
  setConfirmHandler(async (request) => { asked.push(request); return agree; });
  vi.mocked(apiClient.get).mockReset().mockImplementation(async (url: string) => {
    if (fail) throw new Error('network');
    return { data: url === '/faq' ? list : new Blob(['x']) };
  });
  for (const method of ['post', 'put', 'delete'] as const) vi.mocked(apiClient[method]).mockReset().mockResolvedValue({ data: { id: 9 } });
});
afterEach(async () => { await act(async () => root.unmount()); host.remove(); setConfirmHandler(null); });

const open = async (entry = '/faq') => {
  host = document.body.appendChild(document.createElement('div'));
  root = createRoot(host);
  router = createMemoryRouter([{ path: '/faq', element: h(FAQ) }, { path: '/boshqa', element: h('p') }], { initialEntries: [entry] });
  await act(async () => root.render(h(RouterProvider, { router })));
};
const text = (scope: Element = document.body) => scope.textContent!.replace(/\s+/g, ' ');
const dialog = () => document.querySelector('[role="dialog"]');
const names = () => [...document.querySelectorAll('button')].map(controlName);
const control = <T extends HTMLElement = HTMLInputElement>(name: string | RegExp, scope: ParentNode = dialog() ?? document): T => {
  const all = [...scope.querySelectorAll<T>('input, textarea, button')];
  const found = all.find((el) => (typeof name === 'string' ? controlName(el).replace(/ \*$/, '') === name : name.test(controlName(el))));
  if (!found) throw new Error(`Topilmadi: ${name}. Bor: ${all.map(controlName).join(' | ')}`);
  return found;
};
const click = (name: string | RegExp) => act(async () => control<HTMLButtonElement>(name).click());
const type = (name: string | RegExp, value: string) => act(async () => {
  const el = control(name);
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value')!.set!.call(el, value);
  el.dispatchEvent(new Event('input', { bubbles: true }));
});
const search = (value: string) => type('Savollar ichidan qidirish', value);
const questions = () => [...document.querySelectorAll('h3')].map((el) => el.querySelector('[id$="-question"]')!.textContent);
const requested = () => vi.mocked(apiClient.get).mock.calls.map(([url]) => url);

describe("ro'yxat", () => {
  it("xato bo'sh ro'yxat bo'lib ko'rinmaydi, qayta urinsa ochiladi", async () => {
    fail = true;
    await open();
    expect(document.querySelector('[role="alert"]')!.textContent).toContain("Savollarni yuklab bo'lmadi");
    expect(text()).not.toMatch(/yo'q|topilmadi/);
    expect(names()).toEqual(['Qayta urinish']);
    fail = false;
    await click('Qayta urinish');
    expect(document.querySelector('[role="alert"]')).toBeNull();
    expect(questions()).toHaveLength(3);
  });

  it("bo'sh baza bilan natijasiz qidiruv har xil aytiladi", async () => {
    list = [];
    await open();
    expect(text()).toContain("Hali birorta savol-javob yo'q");
  });

  it("yopiq savolning rasmi yuklanmaydi, video esa faqat bosilganda, himoyalangan yo'ldan", async () => {
    await open();
    expect(requested()).toEqual(['/faq']);
    await click('CMR nusxalari');
    expect(requested()).toContain('/secure-uploads/images/a.png');
    await click('Tranzit muddati');
    expect(requested().some((url) => url.includes('videos'))).toBe(false);
    await click(/^Videoni ochish/);
    expect(requested()).toContain('/secure-uploads/videos/t.mp4');
    expect(document.querySelector('video')!.getAttribute('src')).toBe('blob:x');
  });

  it("ochiq savol manzilda turadi, havola bilan kirilsa o'zi ochiladi", async () => {
    await open('/faq?savol=2');
    expect(control('CMR nusxalari').getAttribute('aria-expanded')).toBe('true');
    expect(text()).toContain('Davlat to‘lovi');
    await click('CMR 5-grafasi');
    expect(router.state.location.search).toBe('?savol=1');
    expect(document.querySelector<HTMLAnchorElement>('h3 ~ div a')!.href).toBe('https://customs.uz/');
    await click('CMR 5-grafasi');
    expect(router.state.location.search).toBe('');
    expect(control('CMR nusxalari').getAttribute('aria-expanded')).toBe('true');
  });

  it("o'chirilgan savol havolasi tushuntiriladi", async () => {
    await open('/faq?savol=77');
    expect(text()).toContain('Havoladagi savol topilmadi');
  });

  it('mavzu bo\'yicha saralanadi, sahifa nomi hamma joyda "Yordam"', async () => {
    await open();
    expect([...document.querySelectorAll('h2')].map((el) => el.textContent)).toEqual(['CMR', 'Tranzit']);
    await click('Tranzit');
    expect(questions()).toEqual(['Tranzit muddati']);
    await click('Hammasi');
    expect(questions()).toHaveLength(3);
    expect(document.querySelector('h1')!.textContent).toBe('Yordam');
    expect(getPageLabel('/faq')).toBe('Yordam');
  });

  it.each(['ADMIN', 'DEKLARANT'])('%s: hamma maydon va tugmaning nomi bor, javob ochiq turganda ham', async (who) => {
    role = who;
    await open('/faq?savol=1');
    expect(unnamedControls()).toEqual([]);
    await click(who === 'ADMIN' ? "Savol qo'shish" : 'Savol yuborish');
    expect(unnamedControls()).toEqual([]);
  });
});

describe('qidiruv', () => {
  it("apostrofdan qat'i nazar topadi, javobdagi joyi belgilanadi", async () => {
    await open();
    await search(" to'lov ");
    expect(questions()).toEqual(['CMR nusxalari']);
    expect([...document.querySelectorAll('mark')].map((el) => el.textContent)).toEqual(['to‘lov']);
    expect(text()).toContain('1 ta savol topildi');
  });

  it("tanlangan mavzuda bo'lmasa, boshqa mavzulardagi natija aytiladi", async () => {
    await open();
    await click('CMR');
    await search('muddati');
    await click('Hamma mavzularda: 1 ta');
    expect(questions()).toEqual(['Tranzit muddati']);
  });
});

describe('savol yuborish', () => {
  beforeEach(() => { role = 'DEKLARANT'; });

  it("natijasiz qidiruv so'zi savolga tayyor qo'yiladi va serverga ketadi", async () => {
    await open();
    await search('fumigatsiya');
    expect(text()).toContain(`"fumigatsiya" bo'yicha javob topilmadi`);
    await click('Savol yuborish');
    expect(control('Savolingiz').value).toBe('fumigatsiya');
    await type('Savolingiz', ' Fumigatsiya qachon kerak? ');
    await click('Yuborish');
    expect(vi.mocked(apiClient.post).mock.calls).toEqual([['/faq/questions', { question: 'Fumigatsiya qachon kerak?' }]]);
    expect(success).toHaveBeenCalledWith('Savol adminlarga yuborildi');
    expect(dialog()).toBeNull();
  });

  it('yetib bormasa "yuborildi" demaydi, yozilgani oynada qoladi', async () => {
    vi.mocked(apiClient.post).mockRejectedValue(new Error('x'));
    await open();
    await click('Savol yuborish');
    await click('Yuborish');
    expect(document.querySelector('[role="alert"]')!.textContent).toBe("Savolingizni to'liqroq yozing");
    await type('Savolingiz', 'Qanday qilinadi?');
    await click('Yuborish');
    expect(success).not.toHaveBeenCalled();
    expect(failure).toHaveBeenCalled();
    expect(control('Savolingiz').value).toBe('Qanday qilinadi?');
  });

  it("xodimga admin amallari va tugallanmagan rasm yozuvi ko'rinmaydi", async () => {
    await open('/faq?savol=1');
    expect(names().filter((name) => /^(Tahrirlash|O'chirish|Yuqoriga|Pastga|Savol qo'shish|Mavzuni)/.test(name))).toEqual([]);
    expect(text()).not.toMatch(/RASM JOYI|Rasm qo'yilmagan/);
  });

  it("bildirishnoma havolasi xodimda formani ochmaydi", async () => {
    await open('/faq?yangi=Salom');
    expect(dialog()).toBeNull();
  });
});

describe('admin', () => {
  it("bildirishnomadagi savol tayyor to'ldirilgan formada ochiladi", async () => {
    await open(`/faq?yangi=${encodeURIComponent("Fito qachon kerak?")}`);
    expect(control('Savol').value).toBe('Fito qachon kerak?');
    expect(router.state.location.search).toBe('');
  });

  it("tugallanmagan rasm yozuvini ko'radi", async () => {
    await open('/faq?savol=1');
    expect(text()).toContain("Rasm qo'yilmagan: grafa");
  });

  it("ikki marta bosilsa ham bir marta saqlanadi, bor mavzu nomi olinadi, saqlangan savol ochiladi", async () => {
    let done = () => {};
    vi.mocked(apiClient.post).mockImplementation(() => new Promise((resolve) => { done = () => { list = [...list, item(9, { question: 'Yangi' })]; resolve({ data: { id: 9 } }); }; }));
    await open();
    await click("Savol qo'shish");
    await click("Qo'shish");
    expect([...document.querySelectorAll('[role="alert"]')].map((el) => el.textContent)).toEqual(['Savolni yozing', 'Javobni yozing']);
    await type('Savol', 'Yangi');
    await type('Javob', 'Matn');
    await type('Mavzu (ixtiyoriy)', 'cmr ');
    await click("Qo'shish");
    await click("Qo'shish");
    expect(vi.mocked(apiClient.post).mock.calls).toEqual([['/faq', { question: 'Yangi', answer: 'Matn', topic: 'CMR', imageUrl: '', imageDescription: '' }]]);
    await act(async () => done());
    expect(dialog()).toBeNull();
    expect(control('Yangi').getAttribute('aria-expanded')).toBe('true');
    expect(router.state.location.search).toBe('?savol=9');
  });

  it("yozilgani bor oyna so'ramasdan yopilmaydi, yozuv bo'lmasa darrov yopiladi", async () => {
    agree = false;
    await open();
    await click("Savol qo'shish");
    await type('Savol', 'Uzun savol');
    await click('Bekor qilish');
    await click('Yopish');
    expect(asked).toHaveLength(2);
    expect(control('Savol').value).toBe('Uzun savol');
    agree = true;
    await click('Bekor qilish');
    await click("Savol qo'shish");
    await click('Bekor qilish');
    expect(asked).toHaveLength(3);
    expect(dialog()).toBeNull();
  });

  it("fayl yuklanayotganda saqlab bo'lmaydi; noto'g'ri fayl sababi aytiladi", async () => {
    let done = () => {};
    vi.mocked(apiClient.post).mockImplementation(() => new Promise((resolve) => { done = () => resolve({ data: { fileUrl: '/uploads/images/b.png' } }); }));
    await open('/faq?savol=1');
    await click(/^Tahrirlash/);
    const pick = (file: File) => act(async () => {
      const input = control('Rasm yoki video fayli');
      Object.defineProperty(input, 'files', { value: [file], configurable: true });
      input.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await pick(new File(['x'], 'a.pdf', { type: 'application/pdf' }));
    expect(document.querySelector('[role="alert"]')!.textContent).toContain("Bu turdagi fayl qo'yilmaydi");
    expect(apiClient.post).not.toHaveBeenCalled();
    await pick(new File(['x'], 'a.png', { type: 'image/png' }));
    expect(control<HTMLButtonElement>('Saqlash').disabled).toBe(true);
    await act(async () => done());
    await click('Saqlash');
    expect(vi.mocked(apiClient.put).mock.calls[0]).toEqual(['/faq/1', { question: list[0].question, answer: list[0].answer, topic: 'CMR', imageUrl: '/uploads/images/b.png', imageDescription: '' }]);
  });

  it("tartib darhol o'zgaradi va saqlanadi, saqlanmasa eskisi qaytadi", async () => {
    await open('/faq?savol=1');
    expect(control<HTMLButtonElement>(/^Yuqoriga surish/).disabled).toBe(true);
    await click(/^Pastga surish/);
    expect(questions()).toEqual(['CMR nusxalari', 'CMR 5-grafasi', 'Tranzit muddati']);
    await act(async () => { await new Promise((resolve) => requestAnimationFrame(resolve)); });
    // Eng pastga yetdi: "Pastga" o'chdi, fokus yo'qolmay "Yuqoriga"ga o'tdi
    expect(controlName(document.activeElement!)).toBe('Yuqoriga surish: CMR 5-grafasi');
    expect(vi.mocked(apiClient.put).mock.calls).toEqual([['/faq/order', { ids: [2, 1, 3] }]]);
    vi.mocked(apiClient.put).mockRejectedValue(new Error('x'));
    await click('Mavzuni yuqoriga surish: Tranzit');
    expect(failure).toHaveBeenCalled();
    expect(questions()).toEqual(['CMR nusxalari', 'CMR 5-grafasi', 'Tranzit muddati']);
  });

  it("o'chirishda qaysi savol ekani aytiladi", async () => {
    await open('/faq?savol=2');
    await click(/^O'chirish/);
    expect(asked[0].message).toContain('"CMR nusxalari"');
    expect(vi.mocked(apiClient.delete).mock.calls).toEqual([['/faq/2']]);
  });
});
