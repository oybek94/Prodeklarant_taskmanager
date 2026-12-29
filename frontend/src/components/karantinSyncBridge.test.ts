// @vitest-environment jsdom
import { createElement, act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { AxiosError, type AxiosResponse } from 'axios';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({ post: vi.fn(), get: vi.fn(), role: 'DEKLARANT' as string | null }));
vi.mock('../lib/api', () => ({ default: { post: m.post, get: m.get } }));
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ user: m.role ? { role: m.role } : null }) }));

import { KarantinSyncBridge } from './KarantinSyncBridge';
import { loadLocalFss } from './invoice/hooks/localFss';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe('KarantinSyncBridge', () => {
  let root: Root;
  let sent: Array<{ type: string; ok?: boolean; requestId?: string }>;

  const mount = () => act(async () => { root.render(createElement(KarantinSyncBridge)); });
  const send = (source: Window | null = window, type = 'PRODEKLARANT_KARANTIN_SNAPSHOT') =>
    act(async () => {
      window.dispatchEvent(new MessageEvent('message', { source, data: { type, requestId: 'r1', snapshot: { tin: '123456789' } } }));
    });
  const reply = () => sent.find((message) => message.type === 'PRODEKLARANT_KARANTIN_RESPONSE');

  beforeEach(() => {
    m.role = 'DEKLARANT';
    m.post.mockReset().mockResolvedValue({ data: { saved: true } });
    m.get.mockReset();
    sent = [];
    vi.spyOn(window, 'postMessage').mockImplementation((message: unknown) => { sent.push(message as (typeof sent)[number]); });
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    root = createRoot(document.createElement('div'));
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    vi.restoreAllMocks();
  });

  it("tayyorligini bildiradi, ma'lumotni saqlaydi va javob beradi", async () => {
    await mount();
    expect(sent[0].type).toBe('PRODEKLARANT_KARANTIN_READY');
    await send();
    expect(m.post).toHaveBeenCalledWith('/karantin/snapshot', { tin: '123456789' });
    expect(reply()).toMatchObject({ requestId: 'r1', ok: true });
  });

  it("ekspertiza balansi o'z manziliga yoziladi va o'z javobini oladi", async () => {
    await mount();
    await send(window, 'PRODEKLARANT_EXPERTIZA_SNAPSHOT');
    expect(m.post).toHaveBeenCalledWith('/expertiza/snapshot', { tin: '123456789' });
    expect(sent.find((message) => message.type === 'PRODEKLARANT_EXPERTIZA_RESPONSE')).toMatchObject({ requestId: 'r1', ok: true });
    expect(reply()).toBeUndefined();
  });

  it("tarmoq xatosida qayta yuboriladi, server formatni rad etsa — yo'q", async () => {
    await mount();
    m.post.mockRejectedValueOnce(new Error('network'));
    await send();
    expect(reply()?.ok).toBe(false);
    sent = [];
    m.post.mockRejectedValueOnce(new AxiosError('bad', undefined, undefined, undefined, { status: 400 } as AxiosResponse));
    await send();
    expect(reply()?.ok).toBe(true);
  });

  it('sotuvchi, kirmagan foydalanuvchi va begona oynadan kelgan xabar yozilmaydi', async () => {
    await mount();
    await send(null);
    await send(window, 'toString');
    for (const role of ['SELLER', null]) {
      m.role = role;
      await mount();
      await send();
    }
    expect(m.post).not.toHaveBeenCalled();
  });
});

describe('loadLocalFss', () => {
  it("mosini qaytaradi, xatoni «topilmadi»dan ajratadi", async () => {
    m.get.mockReset().mockResolvedValueOnce({ data: { certificate: { number: '1', date: '2026-12-28' } } });
    expect(await loadLocalFss('123456789', '40001AAA')).toEqual({ LOCAL_FSS: { number: '1', date: '2026-12-28' } });
    m.get.mockRejectedValueOnce(new Error('timeout'));
    expect(await loadLocalFss('123456789', '40001AAA')).toEqual({ LOCAL_FSS: null, LOCAL_FSS_FAILED: true });
    expect(await loadLocalFss('123456789', ' ')).toEqual({ LOCAL_FSS: null });
    expect(m.get).toHaveBeenCalledTimes(2);
  });
});
