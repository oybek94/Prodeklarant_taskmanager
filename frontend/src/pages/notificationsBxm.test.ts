// @vitest-environment jsdom
import { act, createElement as h } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import toast from 'react-hot-toast';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import apiClient from '../lib/api';
import { setConfirmHandler } from '../lib/confirmAction';
import Notifications from './Notifications';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
vi.mock('../lib/api', () => ({ default: { get: vi.fn(), patch: vi.fn(), delete: vi.fn() } }));
const confirmProcess = vi.fn(async () => {});
vi.mock('../hooks/useNotifications', async (original) => ({
  ...(await original<typeof import('../hooks/useNotifications')>()),
  useNotifications: () => ({ confirmProcess, rejectProcess: vi.fn() }),
}));

let root: Root;
let host: HTMLDivElement;
let bxm: () => Promise<{ data: unknown }>;
beforeEach(async () => {
  confirmProcess.mockClear();
  setConfirmHandler(async () => true);
  vi.mocked(apiClient.get).mockImplementation(async (url: string) => (url === '/bxm/current' ? bxm() : {
    data: [{ id: 1, type: 'PROCESS_REMINDER', title: 'Deklaratsiya', message: 'Tasdiqlang', read: false, createdAt: new Date().toISOString(), metadata: { taskProcessId: 9, processType: 'DECLARATION' } }],
  }));
  host = document.body.appendChild(document.createElement('div'));
  root = createRoot(host);
  await act(async () => root.render(h(MemoryRouter, null, h(Notifications))));
});
afterEach(async () => { await act(async () => root.unmount()); host.remove(); setConfirmHandler(null); vi.restoreAllMocks(); });

const buttons = () => [...document.querySelectorAll('button')];
const openWindow = () => act(async () => buttons().find((b) => b.textContent!.trim() === 'Ha, tayyor')!.click());

it('xabarnomadan tasdiqlashda joriy BXM bo‘yicha summa yuboriladi', async () => {
  bxm = async () => ({ data: { amountUzs: '440000' } });
  await openWindow();
  await act(async () => [...document.querySelectorAll<HTMLElement>('[role="dialog"] button')].at(-1)!.click());
  expect(confirmProcess).toHaveBeenCalledWith(9, { declarationPaymentAmount: 660000, afterHoursDeclaration: false, bxmMultiplier: 1.5 });
});

it("BXM yuklanmasa oyna ochilmaydi: eski 412 000 bo'yicha noto'g'ri to'lov yozilmaydi", async () => {
  const error = vi.spyOn(toast, 'error').mockReturnValue('');
  bxm = async () => { throw new Error('tarmoq'); };
  await openWindow();
  expect(document.querySelector('[role="dialog"]')).toBeNull();
  expect(error.mock.calls[0][0]).toContain('BXM yuklanmadi');
  expect(confirmProcess).not.toHaveBeenCalled();
});
