// @vitest-environment jsdom
import { act, createElement as h } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import toast from 'react-hot-toast';
import { RouterProvider, createMemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import apiClient from '../../lib/api';
import { setConfirmHandler } from '../../lib/confirmAction';
import { unnamedControls } from '../../test-controls';
import ContractEditor from './ContractEditor';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
vi.mock('../../lib/api', () => ({ default: { get: vi.fn(), post: vi.fn(), put: vi.fn() } }));

const contract = {
  id: 9, contractNumber: '12', contractDate: '2026-03-01T00:00:00Z', contractCurrency: 'USD', emails: 'a@b.uz', sellerName: 'Sotuvchi', sellerLegalAddress: 'Oltiariq', supplierDirector: 'Karimov A.',
  buyerName: 'Xaridor', buyerAddress: 'Moskva', destinationCountry: 'РОССИЯ', deliveryTerms: 'DAP\nFCA', customsAddress: 'Kashirskoe\nKazan', requirements: 'Talab', sellerBankName: 'Bank', createdAt: '2026-03-01T00:00:00Z',
  specification: [{ productName: 'Olma', quantity: 0, unitPrice: 2 }, { productName: 'Uzum', quantity: 0, unitPrice: 3 }], client: { name: 'Iqbol' },
};
const PRODUCTS = [{ id: '1', name: 'Olma', code: '0808' }, { id: '2', name: 'Uzum', code: '0806' }, { id: '3', name: 'Piyoz', code: '0703' }];

let loaded: object | Error;
let answer: boolean;
let asked: string[];
let root: Root;
let host: HTMLDivElement;
let router: ReturnType<typeof createMemoryRouter>;
const onClose = vi.fn();
const onSaved = vi.fn();
const frame = () => act(async () => { await new Promise((done) => requestAnimationFrame(done)); });
const render = async (props: { contractId?: number | null; copyOf?: number } = {}) => {
  host = document.body.appendChild(document.createElement('div'));
  root = createRoot(host);
  router = createMemoryRouter([{ path: '*', element: h(ContractEditor, { clientId: 5, contractId: null, onClose, onSaved, ...props }) }], { initialEntries: ['/clients', '/clients/5'], initialIndex: 1 });
  await act(async () => root.render(h(RouterProvider, { router })));
};
beforeEach(() => {
  loaded = contract; answer = true; asked = [];
  onClose.mockReset(); onSaved.mockReset();
  setConfirmHandler(async ({ title }) => { asked.push(title); return answer; });
  vi.mocked(apiClient.get).mockReset().mockImplementation(async (url: string) => {
    if (url === '/tnved-products') return { data: PRODUCTS };
    if (loaded instanceof Error) throw loaded;
    return { data: loaded };
  });
  for (const method of ['post', 'put'] as const) vi.mocked(apiClient[method]).mockReset().mockResolvedValue({ data: {} });
});
afterEach(async () => { await act(async () => root.unmount()); host.remove(); setConfirmHandler(null); vi.restoreAllMocks(); });

const nameOf = (b: HTMLElement) => b.getAttribute('aria-label') ?? b.textContent!.trim();
const button = (name: string | RegExp) => {
  const found = [...document.querySelectorAll('button')].find((b) => (typeof name === 'string' ? nameOf(b) === name : name.test(nameOf(b))));
  if (!found) throw new Error(`Tugma topilmadi: ${name}`);
  return found;
};
const click = async (el: HTMLElement) => { await act(async () => el.click()); await frame(); };
const goTo = (step: number) => click(button(new RegExp(`^${step}-qadam`)));
const field = (key: string) => document.getElementById(`contract-${key}`) as HTMLInputElement;
const type = (el: HTMLInputElement, value: string) => act(async () => {
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value')!.set!.call(el, value);
  el.dispatchEvent(new Event('input', { bubbles: true }));
});
const press = async (el: HTMLElement, key: string) => {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
  await act(async () => { el.dispatchEvent(event); });
  return event;
};
const text = () => document.body.textContent!.replace(/\s/g, ' ');
const products = () => [...document.querySelectorAll<HTMLInputElement>('[id$="-productName"]')].map(({ value }) => value);

describe("ma'lumot yo'qolmaydi", () => {
  it("o'zgarish bo'lsa yopishdan oldin so'raydi, bo'lmasa so'ramaydi", async () => {
    await render({ contractId: 9 });
    await click(button('Yopish'));
    expect(asked).toEqual([]);
    expect(onClose).toHaveBeenCalledOnce();
    onClose.mockReset();
    answer = false;
    await type(field('contractNumber'), '13');
    await click(button('Yopish'));
    expect(asked).toEqual(["Kiritilgan ma'lumotlar saqlanmagan"]);
    expect(onClose).not.toHaveBeenCalled();
  });
  it("tugma bilan qilingan o'zgarish ham hisobga olinadi: valyuta, qator o'chirish", async () => {
    answer = false;
    await render({ contractId: 9 });
    await click(button('RUB'));
    await click(button('Yopish'));
    expect(asked).toHaveLength(1);
    await click(button('USD'));
    await click(button('Yopish'));
    expect(asked).toHaveLength(1);
    await goTo(3);
    await click(button("Uzum: o'chirish"));
    await click(button('Yopish'));
    expect(asked).toHaveLength(2);
  });
  it("brauzerning orqaga tugmasi ham so'raydi", async () => {
    answer = false;
    await render({ contractId: 9 });
    await type(field('contractNumber'), '13');
    await act(async () => { await router.navigate(-1); });
    expect(asked).toEqual(['Shartnoma saqlanmagan']);
    expect(router.state.location.pathname).toBe('/clients/5');
  });
  it('Enter saqlamaydi: jadvalda pastdagi katakka tushadi', async () => {
    await render({ contractId: 9 });
    expect((await press(field('contractNumber'), 'Enter')).defaultPrevented).toBe(true);
    await goTo(3);
    const price = field('spec-0-unitPrice');
    price.focus();
    expect((await press(price, 'Enter')).defaultPrevented).toBe(true);
    expect(document.activeElement?.id).toBe('contract-spec-1-unitPrice');
    expect(apiClient.put).not.toHaveBeenCalled();
  });
  it("yangi shartnoma ro'yxati bir marta o'zi to'ladi; o'chirilgan mahsulot qaytib kelmaydi", async () => {
    await render();
    await goTo(3);
    expect(products()).toEqual(['Olma', 'Uzum', 'Piyoz']);
    // O'zi to'lgan ro'yxat hali foydalanuvchi o'zgarishi emas
    await click(button('Yopish'));
    expect(asked).toEqual([]);
    await click(button("Piyoz: o'chirish"));
    await goTo(4);
    await goTo(3);
    expect(products()).toEqual(['Olma', 'Uzum']);
    await click(button("Sozlamalardagi mahsulotlarni qo'shish"));
    expect(products()).toEqual(['Olma', 'Uzum', 'Piyoz']);
  });
  it("mavjud shartnomaga mahsulot so'ramasdan qo'shilmaydi", async () => {
    await render({ contractId: 9 });
    await goTo(3);
    expect(products()).toEqual(['Olma', 'Uzum']);
    expect(apiClient.get).toHaveBeenCalledTimes(1);
  });
  it("shartlar to'liq tozalansa serverga bo'sh bo'lib boradi", async () => {
    await render({ contractId: 9 });
    await goTo(4);
    await click(button("2-qatorni o'chirish"));
    await click(button("1-qatorni o'chirish"));
    await click(button('Saqlash'));
    expect(apiClient.put).toHaveBeenCalledWith('/contracts/9', expect.objectContaining({ deliveryTerms: '', customsAddress: '' }));
  });
});

describe('fayllar', () => {
  it("yuklanayotganda ko'rinadi va saqlab bo'lmaydi; tugagach shartnomaga tushadi", async () => {
    let finish!: (value: unknown) => void;
    vi.mocked(apiClient.post).mockImplementation(() => new Promise((done) => { finish = done; }) as never);
    await render({ contractId: 9 });
    await goTo(5);
    const input = document.querySelector<HTMLInputElement>('input[type="file"][multiple]')!;
    Object.defineProperty(input, 'files', { value: [new File(['x'], 'shartnoma.pdf')], configurable: true });
    Object.defineProperty(input, 'value', { value: '', writable: true, configurable: true });
    await act(async () => { input.dispatchEvent(new Event('change', { bubbles: true })); });
    expect(text()).toContain('Yuklanmoqda…');
    expect(button('Fayl yuklanmoqda…').disabled).toBe(true);
    await act(async () => finish({ data: { files: [{ name: 'shartnoma.pdf', fileUrl: '/uploads/1.pdf' }] } }));
    expect(text()).toContain('shartnoma.pdf');
    await click(button('Saqlash'));
    expect(vi.mocked(apiClient.put).mock.calls[0][1]).toMatchObject({ files: [{ name: 'shartnoma.pdf', fileUrl: '/uploads/1.pdf' }] });
  });
});

describe('xatolar', () => {
  it("birinchi to'ldirilmagan maydonga o'tadi va o'sha maydonni belgilaydi", async () => {
    await render({ contractId: 9 });
    await goTo(2);
    await type(field('sellerName'), '');
    await goTo(5);
    await click(button('Saqlash'));
    expect(apiClient.put).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(field('sellerName'));
    expect(field('sellerName').getAttribute('aria-invalid')).toBe('true');
    expect(document.getElementById(field('sellerName').getAttribute('aria-describedby')!)!.textContent).toBe("To'ldirilmagan");
    expect(field('buyerName').getAttribute('aria-invalid')).toBeNull();
  });
  it("noto'g'ri email qo'shilmaydi va saqlashni to'xtatadi", async () => {
    await render({ contractId: 9 });
    await type(field('emails'), 'x@y');
    await click(button("Qo'shish"));
    expect(text()).toContain("«x@y» email manzilga o'xshamaydi");
    await click(button('Saqlash'));
    expect(apiClient.put).not.toHaveBeenCalled();
    await type(field('emails'), 'x@y.uz, z@y.ru a@b.uz');
    await click(button("Qo'shish"));
    await click(button('Saqlash'));
    expect(vi.mocked(apiClient.put).mock.calls[0][1]).toMatchObject({ emails: 'a@b.uz, x@y.uz, z@y.ru' });
  });
  it("yuklanmasa forma ochilmaydi: bo'sh forma shartnoma ustidan saqlanib ketmaydi", async () => {
    loaded = new Error('500');
    await render({ contractId: 9 });
    expect(document.getElementById('contract-form')).toBeNull();
    expect(text()).toContain("Shartnomani yuklab bo'lmadi");
    loaded = contract;
    await click(button('Qayta urinish'));
    expect(field('contractNumber').value).toBe('12');
    expect(text()).toContain('Iqbol');
  });
});

it("nusxa: hamma maydoni bilan yangi shartnoma bo'lib saqlanadi, asliga tegilmaydi", async () => {
  const success = vi.spyOn(toast, 'success');
  await render({ copyOf: 9 });
  await type(field('contractNumber'), '13');
  await click(button('Saqlash'));
  const [url, body] = vi.mocked(apiClient.post).mock.calls[0];
  expect(url).toBe('/contracts');
  expect(body).toMatchObject({ clientId: 5, contractNumber: '13', contractDate: '2026-03-01', requirements: 'Talab', sellerBankName: 'Bank', deliveryTerms: 'DAP\nFCA' });
  expect(body).not.toHaveProperty('id');
  expect(body).not.toHaveProperty('createdAt');
  expect(apiClient.put).not.toHaveBeenCalled();
  expect(success).toHaveBeenCalledWith("Shartnoma qo'shildi");
  expect(onSaved).toHaveBeenCalledOnce();
  expect(onClose).toHaveBeenCalledOnce();
});

it("har qadamda hamma maydon va tugma nomli; bo'yalgan asosiy tugma bitta", async () => {
  loaded = { ...contract, shipperName: 'Yuk', consigneeName: 'Qabul', sellerSealUrl: '/uploads/images/a.png', files: [{ name: 'a.pdf', fileUrl: '/uploads/a.pdf' }] };
  await render({ contractId: 9 });
  for (const step of [1, 2, 3, 4, 5]) {
    await goTo(step);
    expect(unnamedControls(document.body), `${step}-qadam`).toEqual([]);
    expect([...document.querySelectorAll('button')].filter((b) => b.className.includes('bg-indigo-600')).map(nameOf)).toEqual(['Saqlash']);
  }
});
