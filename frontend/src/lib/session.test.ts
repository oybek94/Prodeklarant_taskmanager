import { beforeEach, describe, expect, it, vi } from 'vitest';

const post = vi.hoisted(() => vi.fn());
vi.mock('axios', () => ({
  default: { post, isAxiosError: (e: unknown) => typeof e === 'object' && e !== null && 'isAxiosError' in e },
}));

const store = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => { store.set(k, v); },
  removeItem: (k: string) => { store.delete(k); },
});

const token = (secondsLeft: number) =>
  `h.${btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + secondsLeft }))}.s`;
const failure = (status?: number) => ({ isAxiosError: true, response: status ? { status } : undefined });
const load = async () => { vi.resetModules(); return import('./session'); };

beforeEach(() => { store.clear(); post.mockReset(); });

describe('session', () => {
  it("eski ochiq tokenlarni o'chiradi va yangisini localStorage'ga yozmaydi", async () => {
    store.set('accessToken', 'a').set('refreshToken', 'r');
    const session = await load();
    session.purgeLegacyTokens();
    const value = token(3600);
    session.startSession(value);
    expect(session.getAccessToken()).toBe(value);
    expect([...store.keys()]).toEqual(['hasSession']);
  });

  it("parallel yangilashlar bitta so'rov yuboradi", async () => {
    const session = await load();
    post.mockResolvedValue({ data: { accessToken: token(3600) } });
    await Promise.all([session.refreshSession(), session.refreshSession(), session.refreshSession()]);
    expect(post).toHaveBeenCalledTimes(1);
  });

  it.each([[401, false], [500, true], [429, true], [undefined, true]])('xato %s: sessiya belgisi saqlanadimi — %s', async (status, kept) => {
    const session = await load();
    session.startSession(token(3600));
    post.mockRejectedValue(failure(status));
    await expect(session.refreshSession()).rejects.toBeTruthy();
    expect(session.mayHaveSession()).toBe(kept);
  });

  it('muddati tugayotgan token oldindan yangilanadi, yangisi esa yo\'q', async () => {
    const session = await load();
    const fresh = token(3600);
    post.mockResolvedValue({ data: { accessToken: fresh } });
    session.startSession(token(5));
    expect(await session.getFreshAccessToken()).toBe(fresh);
    expect(await session.getFreshAccessToken()).toBe(fresh);
    expect(post).toHaveBeenCalledTimes(1);
  });
});
