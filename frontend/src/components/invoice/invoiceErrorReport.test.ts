// @vitest-environment jsdom
import { act, createElement as h, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import apiClient from '../../lib/api';
import { InvoiceErrorReport } from './InvoiceErrorReport';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
vi.mock('../../lib/api', () => ({ default: { get: vi.fn(), post: vi.fn() } }));

let root: Root;
let host: HTMLDivElement;
beforeEach(() => { host = document.body.appendChild(document.createElement('div')); root = createRoot(host); });
afterEach(async () => { await act(async () => root.unmount()); host.remove(); });

const set = (id: string, value: string) => act(async () => {
  const el = document.getElementById(id) as HTMLInputElement | HTMLSelectElement;
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value')!.set!.call(el, value);
  el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
});

it("xatolik oynasi invoysning o'zida ochiladi, «Saqlash» aylanadigan qismdan tashqarida va vazifani yangilaydi", async () => {
  const task = { id: 7, title: 'Invoys 7', errors: [] as unknown[], stages: [] };
  const saved = { ...task, errors: [{ id: 1, stageName: 'Invoys', amount: 5, workerId: 3, date: '2026-12-27', createdAt: '2026-12-27' }] };
  let posted = false;
  vi.mocked(apiClient.get).mockImplementation(async (url: string) => ({ data: url.startsWith('/tasks/') ? (posted ? saved : task) : [{ id: 3, name: 'Xodim', role: 'DEKLARANT' }] }));
  vi.mocked(apiClient.post).mockImplementation(async () => { posted = true; return { data: {} }; });
  const onTaskChange = vi.fn();
  const App = () => {
    const [open, setOpen] = useState(true);
    return h(InvoiceErrorReport, { taskId: 7, user: { id: 1, role: 'DEKLARANT' }, open, onClose: () => setOpen(false), onTaskChange });
  };
  await act(async () => root.render(h(App)));
  await vi.waitFor(() => expect(document.querySelector('[role="dialog"]')).not.toBeNull());

  const submit = [...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Saqlash')!;
  expect(submit.closest('.overflow-y-auto')).toBeNull();
  expect(document.getElementById('error-modal-4')!.closest('.overflow-y-auto')).not.toBeNull();

  await set('error-modal-2', '3');
  await set('error-modal-3', 'Invoys');
  await set('error-modal-4', '5000');
  await act(async () => submit.click());
  await vi.waitFor(() => expect(onTaskChange).toHaveBeenCalled());
  expect(vi.mocked(apiClient.post).mock.calls[0]).toMatchObject(['/tasks/7/errors', { workerId: 3, stageName: 'Invoys', amount: 5000 }]);
  expect(onTaskChange.mock.calls[0][0].errors).toHaveLength(1);
});
