// @vitest-environment jsdom
import { act, createElement as h } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ConfirmHost } from '../ConfirmHost';
import { MenuButton, type MenuAction } from './MenuButton';
import { Modal } from './Modal';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let host: HTMLDivElement;
beforeEach(() => { host = document.body.appendChild(document.createElement('div')); root = createRoot(host); });
afterEach(async () => { await act(async () => root.unmount()); host.remove(); });

const render = (node: React.ReactNode) => act(async () => root.render(node));
const press = (key: string) => act(async () => { document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })); });
const button = (text: string) => [...document.querySelectorAll('button')].find((b) => b.textContent === text)!;
const closeButton = () => document.querySelector<HTMLButtonElement>('button[aria-label="Yopish"]')!;
const click = (el: HTMLElement) => act(async () => { el.click(); });

describe('Modal: barcha oynalarning umumiy ramkasi', () => {
  it("sarlavha oyna nomi bilan bir xil; faqat o'rtasi aylanadi, tugmalar qatori joyida qoladi", async () => {
    await render(h(Modal, { title: 'Sinov', onClose: () => {}, footer: h('button', null, 'Saqlash'), children: h('p', { id: 'matn' }, 'Matn') }));
    const dialog = document.querySelector('[role="dialog"]')!;
    expect(dialog.getAttribute('aria-label')).toBe('Sinov');
    expect(dialog.querySelector('h2')!.textContent).toBe('Sinov');
    expect(document.getElementById('matn')!.closest('.overflow-y-auto')).not.toBeNull();
    expect(button('Saqlash').closest('.overflow-y-auto')).toBeNull();
    expect(closeButton().closest('.overflow-y-auto')).toBeNull();
  });

  it("yopish belgisi Escape bilan bir xil: to'ldirilgan formada so'raydi, saqlash paytida yopmaydi", async () => {
    const onClose = vi.fn();
    const form = (dismissible: boolean) => h('div', null,
      h(Modal, { title: 'Forma', guardInput: true, dismissible, onClose, children: h('input', { 'aria-label': 'Nomi' }) }), h(ConfirmHost));
    await render(form(true));
    await act(async () => { document.querySelector('input')!.dispatchEvent(new Event('input', { bubbles: true })); });
    await click(closeButton());
    expect(onClose).not.toHaveBeenCalled();
    await click(button('Saqlamay yopish'));
    expect(onClose).toHaveBeenCalledTimes(1);
    await render(form(false));
    expect(closeButton().disabled).toBe(true);
  });
});

describe('MenuButton: ochiladigan menyu klaviatura bilan', () => {
  const picked = vi.fn();
  const items: MenuAction[] = [
    { label: 'Birinchi', icon: 'x', onSelect: () => picked('Birinchi') },
    { label: 'Ikkinchi', icon: 'x', onSelect: () => picked('Ikkinchi') },
    { label: 'Uchinchi', icon: 'x', onSelect: () => picked('Uchinchi') },
  ];
  const menu = () => document.querySelector('[role="menu"]');
  const focused = () => document.activeElement?.textContent;
  beforeEach(async () => { picked.mockClear(); await render(h('div', null, h(MenuButton, { label: 'Hujjatlar', icon: 'x', items }), h('p', { id: 'tashqari' }))); });

  it("ochilganda birinchi bandda turadi, strelkalar aylanib yuradi, Home/End chetiga o'tadi", async () => {
    const trigger = button('Hujjatlar');
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    await click(trigger);
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(focused()).toBe('Birinchi');
    await press('ArrowDown');
    expect(focused()).toBe('Ikkinchi');
    await press('End');
    expect(focused()).toBe('Uchinchi');
    await press('ArrowDown');
    expect(focused()).toBe('Birinchi');
    await press('ArrowUp');
    expect(focused()).toBe('Uchinchi');
    await press('Home');
    expect(focused()).toBe('Birinchi');
  });

  it('Escape yopadi va kursorni tugmaga qaytaradi, Tab va tashqariga bosish ham yopadi', async () => {
    const trigger = button('Hujjatlar');
    await click(trigger);
    await press('Escape');
    expect(menu()).toBeNull();
    expect(document.activeElement).toBe(trigger);
    await press('ArrowDown');
    expect(focused()).toBe('Birinchi');
    await press('Tab');
    expect(menu()).toBeNull();
    await click(trigger);
    await act(async () => { document.getElementById('tashqari')!.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })); });
    expect(menu()).toBeNull();
  });

  it('band tanlansa ishlaydi va menyu yopiladi', async () => {
    await click(button('Hujjatlar'));
    await click(button('Ikkinchi'));
    expect(picked.mock.calls).toEqual([['Ikkinchi']]);
    expect(menu()).toBeNull();
    expect(document.activeElement).toBe(button('Hujjatlar'));
  });
});
