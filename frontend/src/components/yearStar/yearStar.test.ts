// @vitest-environment jsdom
import { act, createElement as h } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import apiClient from '../../lib/api';
import { fetchUnreadNotifications } from '../../lib/unreadNotifications';
import MedalAnimation from '../notifications/MedalAnimation';
import { laurel } from './art';
import { nameSize, spaced, starYear } from './text';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
vi.mock('../../lib/api', () => ({ default: { get: vi.fn(), patch: vi.fn() } }));
vi.mock('../../lib/unreadNotifications', () => ({ fetchUnreadNotifications: vi.fn() }));
vi.mock('../../contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 7, name: 'Ali Valiyev', role: 'DEKLARANT' } }) }));
const listeners: Record<string, (payload: object) => void> = {};
const socket = { on: (name: string, run: (payload: object) => void) => { listeners[name] = run; }, off: vi.fn() };
vi.mock('../../contexts/SocketContext', () => ({ useSocket: () => socket }));
vi.mock('react-confetti', () => ({ default: () => null }));

const medal = (id: number, medalType: string, over: object = {}) => ({ id, metadata: { isMedalAnimation: true, medalType, period: '2026', cashBonus: 10000000, xpBonus: 1000, ...over } });
let root: Root;
let host: HTMLDivElement;
const render = async (...unread: object[]) => {
  vi.mocked(fetchUnreadNotifications).mockResolvedValue(unread);
  host = document.body.appendChild(document.createElement('div'));
  root = createRoot(host);
  await act(async () => root.render(h(MedalAnimation)));
  await act(async () => { await import('./YearStar'); });
};
const button = (name: string) => [...host.querySelectorAll('button')].find((b) => (b.getAttribute('aria-label') ?? b.textContent) === name)!;
const click = (name: string) => act(async () => button(name).click());
const stage = () => host.querySelector('.ys');
const text = () => host.textContent!.replace(/\u00a0/g, ' ');

beforeEach(() => {
  // "Harakatni kamaytirish": sahifa darhol yakuniy ko'rinishda ochiladi
  window.matchMedia = ((query: string) => ({ matches: query.includes('reduce'), media: query, addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn() })) as unknown as typeof window.matchMedia;
  HTMLCanvasElement.prototype.getContext = (() => null) as unknown as typeof HTMLCanvasElement.prototype.getContext;
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('tarmoq yo‘q')));
  vi.mocked(apiClient.patch).mockReset().mockResolvedValue({ data: {} });
});
afterEach(async () => { await act(async () => root.unmount()); host.remove(); vi.unstubAllGlobals(); });

describe('Yil deklaranti sahifasi', () => {
  it("g'olibga yopiq parda chiqadi, ochgach ismi va mukofoti ko'rinadi, «Davom etish» bildirishnomani yopadi", async () => {
    await render(medal(5, 'YEAR_STAR'));
    expect(host.querySelector('.ys-intro')!.textContent).toBe("2026-yilning bosh mukofotiAli Valiyev, pardani o'zingiz oching. Ovozni yoqib qo'ying.Pardani ochish");
    expect(stage()!.classList.contains('ys-open')).toBe(false);
    await click('Pardani ochish');
    expect(stage()!.classList.contains('ys-open')).toBe(true);
    expect(host.querySelector('.ys-name')!.getAttribute('aria-label')).toBe('Ali Valiyev');
    expect(text()).toContain("10 000 000 so'm");
    expect(text()).toContain('+1 000 XP');
    expect(apiClient.patch).not.toHaveBeenCalled();
    await click('Davom etish');
    expect(apiClient.patch).toHaveBeenCalledWith('/notifications/5/read');
    expect(stage()).toBeNull();
  });

  it("pardani ochmay Escape bossa mukofot yo'qolmaydi: o'qilmagan bo'lib qoladi", async () => {
    await render(medal(5, 'YEAR_STAR'));
    await act(async () => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); });
    expect(stage()).toBeNull();
    expect(apiClient.patch).not.toHaveBeenCalled();
  });

  it("bir nechta medal birga kelsa bosh mukofot birinchi, boshqasi uni almashtirmaydi", async () => {
    await render(medal(9, 'SHIELD'), medal(5, 'YEAR_STAR'));
    expect(stage()).not.toBeNull();
    await act(async () => listeners.MEDAL_AWARDED({ medalType: 'SHIELD', cashBonus: 100000, xpBonus: 10, notificationId: 11 }));
    expect(stage()).not.toBeNull();
    expect(host.textContent).not.toContain('Tabriklaymiz');
  });

  it("boshqa medallar oldingi oynada, saytda turganda kelgan bosh mukofot ham shu sahifada", async () => {
    await render(medal(9, 'SHIELD'));
    expect(stage()).toBeNull();
    expect(host.querySelector('[role="dialog"]')!.getAttribute('aria-label')).toContain('Medal');
    await act(async () => { listeners.MEDAL_AWARDED({ medalType: 'YEAR_STAR', period: '2026', cashBonus: 10000000, xpBonus: 1000, notificationId: 12 }); await import('./YearStar'); });
    expect(stage()).not.toBeNull();
  });

  it("aloqa uzilgan paytda berilgan bosh mukofot qayta ulanganda chiqadi, ochiq medal esa qayta boshlanmaydi", async () => {
    await render();
    expect(host.querySelector('[role="dialog"]')).toBeNull();
    vi.mocked(fetchUnreadNotifications).mockResolvedValue([medal(5, 'YEAR_STAR')]);
    await act(async () => { listeners.connect({}); await import('./YearStar'); });
    expect(stage()).not.toBeNull();
    await click('Pardani ochish');
    await act(async () => listeners.connect({}));
    expect(stage()!.classList.contains('ys-open')).toBe(true);
  });

  it("yili noma'lum yoki pulsiz medalda bo'sh raqam chiqmaydi", async () => {
    await render(medal(5, 'YEAR_STAR', { period: undefined, cashBonus: 0 }));
    expect(host.querySelector('.ys-title')!.textContent).toBe('Yilning bosh mukofoti');
    await click('Pardani ochish');
    expect(text()).not.toContain("so'm");
    expect(text()).toContain('+1 000 XP');
  });
});

it("yozuvlar: summa bo'linmaydi, yil faqat to'rt raqamdan, uzun ism kichrayadi", () => {
  expect(spaced(10000000)).toBe('10\u00a0000\u00a0000');
  expect([starYear('2026'), starYear('2026-W52'), starYear(undefined)]).toEqual(['2026', null, null]);
  const width = (name: string) => Number(/([\d.]+)cqw/.exec(nameSize(name))![1]);
  expect(width('Ali')).toBe(21);
  expect(width('Abdurahmonjon Muhammadyusufov')).toBeLessThan(9);
});

it('gulchambar olti bo‘lak, chizig‘ida buzuq son yo‘q', () => {
  expect(laurel()).toHaveLength(6);
  expect(JSON.stringify(laurel())).not.toMatch(/NaN|undefined|null/);
});
