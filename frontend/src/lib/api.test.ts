import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AxiosError, InternalAxiosRequestConfig } from 'axios';

const session = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock('./session', () => ({
  API_BASE_URL: '/api', getAccessToken: () => null, isSessionRejected: () => false, refreshSession: session.refresh,
}));

import apiClient from './api';
import { setPasswordPromptHandler } from './passwordPrompt';

type Reply = { status: number; data?: unknown };
let replies: Reply[];
let sent: InternalAxiosRequestConfig[];

beforeEach(() => {
  sent = [];
  session.refresh.mockReset().mockResolvedValue('t');
  setPasswordPromptHandler(null);
  apiClient.defaults.adapter = async (config) => {
    sent.push(config);
    const { status, data } = replies.shift()!;
    const response = { status, data, statusText: '', headers: {}, config };
    if (status >= 400) throw Object.assign(new Error(String(status)), { isAxiosError: true, config, response }) as AxiosError;
    return response;
  };
});

describe('apiClient', () => {
  it("logout-all 401 olsa token yangilanib qayta yuboriladi, logout va login esa yo'q", async () => {
    replies = [{ status: 401 }, { status: 204 }];
    await apiClient.post('/auth/logout-all', {});
    expect(sent).toHaveLength(2);
    for (const path of ['/auth/logout', '/auth/login']) {
      replies = [{ status: 401 }];
      await expect(apiClient.post(path, {})).rejects.toBeTruthy();
    }
    expect(session.refresh).toHaveBeenCalledTimes(1);
  });

  it("parol so'ralsa oyna ochiladi, xato parolda qayta so'raladi va so'rov parol bilan takrorlanadi", async () => {
    const prompt = vi.fn().mockResolvedValueOnce('xato').mockResolvedValueOnce('togri');
    setPasswordPromptHandler(prompt);
    replies = [
      { status: 400, data: { code: 'PASSWORD_REQUIRED' } },
      { status: 403, data: { code: 'PASSWORD_INVALID', error: "Parol noto'g'ri" } },
      { status: 200, data: 'ok' },
    ];
    expect((await apiClient.put('/users/5', { role: 'ADMIN' })).data).toBe('ok');
    expect(prompt.mock.calls).toEqual([[''], ["Parol noto'g'ri"]]);
    expect(JSON.parse(sent[2].data as string)).toEqual({ role: 'ADMIN', currentPassword: 'togri' });
  });

  it("oyna bekor qilinsa so'rov takrorlanmaydi", async () => {
    setPasswordPromptHandler(async () => null);
    replies = [{ status: 400, data: { code: 'PASSWORD_REQUIRED' } }];
    await expect(apiClient.put('/users/5', { role: 'ADMIN' })).rejects.toThrow('Bekor qilindi');
    expect(sent).toHaveLength(1);
  });
});
