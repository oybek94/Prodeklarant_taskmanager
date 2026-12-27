// @vitest-environment jsdom
import { act, createElement as h, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { confirmAction } from '../../lib/confirmAction';
import { ConfirmHost } from '../ConfirmHost';
import { ModalOverlay } from './ModalOverlay';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let host: HTMLDivElement;
beforeEach(() => { host = document.body.appendChild(document.createElement('div')); root = createRoot(host); });
afterEach(async () => { await act(async () => root.unmount()); host.remove(); });

const render = (node: React.ReactNode) => act(async () => root.render(node));
const press = (key: string, init: KeyboardEventInit = {}) => act(async () => {
  document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init }));
});
const button = (text: string) => [...document.querySelectorAll('button')].find((b) => b.textContent === text)!;
const click = (el: Element) => act(async () => { (el as HTMLElement).click(); });

describe('ModalOverlay', () => {
  it('dialog sifatida nomlanadi, Escape yopadi, fokus oynani ochgan tugmaga qaytadi', async () => {
    const App = () => {
      const [open, setOpen] = useState(false);
      return h('div', null,
        h('button', { onClick: () => setOpen(true) }, 'Ochish'),
        open && h(ModalOverlay, { onClose: () => setOpen(false), label: 'Sinov', children: h('input', { autoFocus: true }) }));
    };
    await render(h(App));
    button('Ochish').focus();
    await click(button('Ochish'));
    const dialog = document.querySelector('[role="dialog"]')!;
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(dialog.getAttribute('aria-label')).toBe('Sinov');
    expect(document.activeElement?.tagName).toBe('INPUT');
    await press('Escape');
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(document.activeElement).toBe(button('Ochish'));
  });

  it("oyna yopilguncha fokus sahifadagi boshqa maydonga ko'chirilgan bo'lsa, tortib olinmaydi", async () => {
    const page = (open: boolean) => h('div', null, h('button', null, 'Ochish'), h('input', { id: 'xato-katak' }),
      open && h(ModalOverlay, { onClose: () => {}, label: 'Sinov', children: h('button', null, 'Ichki') }));
    await render(page(false));
    button('Ochish').focus();
    await render(page(true));
    button('Ichki').focus();
    document.getElementById('xato-katak')!.focus();
    await render(page(false));
    expect(document.activeElement?.id).toBe('xato-katak');
  });

  it('Tab oynadan tashqariga chiqmaydi', async () => {
    await render(h('div', null, h('button', null, 'Tashqari'),
      h(ModalOverlay, { onClose: () => {}, label: 'Sinov', children: [h('button', { key: 1 }, 'Birinchi'), h('button', { key: 2 }, 'Oxirgi')] })));
    button('Oxirgi').focus();
    await press('Tab');
    expect(document.activeElement).toBe(button('Birinchi'));
    await press('Tab', { shiftKey: true });
    expect(document.activeElement).toBe(button('Oxirgi'));
  });

  it("ustma-ust oynalarda Escape faqat ustidagisini, saqlash paytida esa hech birini yopmaydi", async () => {
    const closeOuter = vi.fn(); const closeInner = vi.fn();
    const tree = (dismissible: boolean) => h('div', null,
      h(ModalOverlay, { onClose: closeOuter, label: 'Ost', children: null }),
      h(ModalOverlay, { onClose: closeInner, label: 'Ust', dismissible, children: null }));
    await render(tree(false));
    await press('Escape');
    expect(closeInner).not.toHaveBeenCalled();
    await render(tree(true));
    await press('Escape');
    expect(closeInner).toHaveBeenCalledTimes(1);
    expect(closeOuter).not.toHaveBeenCalled();
  });

  it("to'ldirilgan forma Escape bilan so'ramasdan yopilmaydi", async () => {
    const onClose = vi.fn();
    await render(h('div', null,
      h(ModalOverlay, { onClose, label: 'Forma', guardInput: true, children: h('input', { 'aria-label': 'Nomi' }) }), h(ConfirmHost)));
    const input = document.querySelector('input')!;
    input.focus();
    await act(async () => { input.dispatchEvent(new Event('input', { bubbles: true })); });
    await press('Escape');
    expect(onClose).not.toHaveBeenCalled();
    await click(button('Bekor qilish'));
    expect(onClose).not.toHaveBeenCalled();
    await press('Escape');
    await click(button('Saqlamay yopish'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('confirmAction', () => {
  it("oyna o'rnatilmagan bo'lsa amalga ruxsat bermaydi", async () => {
    expect(await confirmAction({ title: 'X', confirmLabel: "O'chirish" })).toBe(false);
  });

  it("tasdiqda true, Escape'da false; fokus xavfsiz tugmada", async () => {
    await render(h(ConfirmHost));
    let result: Promise<boolean>;
    await act(async () => { result = confirmAction({ title: "O'chirilsinmi?", confirmLabel: "O'chirish" }); });
    expect(document.activeElement).toBe(button('Bekor qilish'));
    await click(button("O'chirish"));
    expect(await result!).toBe(true);
    await act(async () => { result = confirmAction({ title: "O'chirilsinmi?", confirmLabel: "O'chirish" }); });
    await press('Escape');
    expect(await result!).toBe(false);
  });
});
