// @vitest-environment jsdom
import { act, createElement as h } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LeaveInvoiceGuard } from './LeaveInvoiceGuard';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let host: HTMLDivElement;
beforeEach(() => { host = document.body.appendChild(document.createElement('div')); root = createRoot(host); });
afterEach(async () => { await act(async () => root.unmount()); host.remove(); });

const open = async (dirty: boolean, onSave = vi.fn(async () => true)) => {
  const router = createMemoryRouter([
    { path: '/invoices', element: h('p', null, "Ro'yxat") },
    { path: '/login', element: h('p', null, 'Kirish') },
    { path: '/invoices/task/:id', element: h(LeaveInvoiceGuard, { dirty, onSave }) },
  ], { initialEntries: ['/invoices', '/invoices/task/1'], initialIndex: 1 });
  await act(async () => root.render(h(RouterProvider, { router })));
  return { router, onSave };
};
const dialog = () => document.querySelector('[role="alertdialog"]');
const click = (text: string) => act(async () => { [...document.querySelectorAll('button')].find((b) => b.textContent === text)!.click(); });
const go = (fn: () => Promise<void>) => act(async () => { await fn(); });

describe('LeaveInvoiceGuard — saqlanmagan invoysdan chiqish', () => {
  it("o'zgarish bo'lmasa so'ramaydi", async () => {
    const { router } = await open(false);
    await go(() => router.navigate(-1));
    await vi.waitFor(() => expect(router.state.location.pathname).toBe('/invoices'));
  });

  it('orqaga bosilsa ham, menyudan ketilsa ham so‘raydi; «Qolish» sahifada qoldiradi', async () => {
    const { router } = await open(true);
    for (const leave of [() => router.navigate(-1), () => router.navigate('/invoices')]) {
      await go(leave);
      await vi.waitFor(() => expect(dialog()).not.toBeNull());
      await click('Qolish');
      expect(router.state.location.pathname).toBe('/invoices/task/1');
      expect(router.state.blockers.values().next().value?.state).toBe('unblocked');
    }
  });

  it('«Saqlamay chiqish» saqlamasdan olib chiqadi', async () => {
    const { router, onSave } = await open(true);
    await go(() => router.navigate('/invoices'));
    await click('Saqlamay chiqish');
    await vi.waitFor(() => expect(router.state.location.pathname).toBe('/invoices'));
    expect(onSave).not.toHaveBeenCalled();
  });

  it('«Saqlash va chiqish» saqlangach chiqadi', async () => {
    const { router, onSave } = await open(true);
    await go(() => router.navigate('/invoices'));
    await click('Saqlash va chiqish');
    expect(onSave).toHaveBeenCalledTimes(1);
    await vi.waitFor(() => expect(router.state.location.pathname).toBe('/invoices'));
  });

  it('saqlab bo‘lmasa (maydon to‘ldirilmagan) sahifada qoladi', async () => {
    const { router } = await open(true, vi.fn(async () => false));
    await go(() => router.navigate('/invoices'));
    await click('Saqlash va chiqish');
    expect(router.state.location.pathname).toBe('/invoices/task/1');
    expect(router.state.blockers.values().next().value?.state).toBe('unblocked');
  });

  it("dasturning o'z yo'naltirishi (saqlagandan keyin, sessiya tugaganda) to'silmaydi", async () => {
    const first = await open(true);
    await go(() => first.router.navigate('/invoices', { replace: true }));
    expect(first.router.state.location.pathname).toBe('/invoices');
    const second = await open(true);
    await go(() => second.router.navigate('/login'));
    expect(second.router.state.location.pathname).toBe('/login');
  });

  it("brauzer oynasi yopilayotganda faqat o'zgarish bo'lsa ogohlantiradi", async () => {
    const closing = () => { const e = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(e); return e.defaultPrevented; };
    await open(false);
    expect(closing()).toBe(false);
    await open(true);
    expect(closing()).toBe(true);
  });
});
