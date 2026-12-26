import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from 'vitest';
import express from 'express';
import { createHash } from 'crypto';
import type { AddressInfo } from 'net';
import type { Server } from 'http';

const mocks = vi.hoisted(() => {
  const randomKey = () => Array.from({ length: 48 }, () => Math.floor(Math.random() * 36).toString(36)).join('');
  process.env.JWT_SECRET = randomKey();
  process.env.JWT_REFRESH_SECRET = randomKey();
  process.env.GOOGLE_CLIENT_ID = 'bizning-ilova';
  process.env.GOOGLE_CLIENT_SECRET = randomKey();
  return { userFindUnique: vi.fn(), sessionCreate: vi.fn() };
});
vi.mock('../prisma', () => ({
  prisma: { user: { findUnique: mocks.userFindUnique }, staffSession: { create: mocks.sessionCreate, deleteMany: vi.fn() } },
}));

import { createGoogleLoginRouter } from '../routes/google-login';
import { isPublicApiPath } from '../middleware/auth';

let server: Server;
let base: string;
const realFetch = globalThis.fetch;
let tokenRequest: URLSearchParams | null;
let claims: Record<string, unknown>;
let tokenStatus: number;

beforeAll(async () => {
  const app = express();
  app.use('/api/auth/google', createGoogleLoginRouter());
  server = app.listen(0);
  await new Promise<void>((resolve) => server.once('listening', () => resolve()));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/auth/google`;
  // Faqat Google token manzili soxtalashtiriladi
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    if (url !== 'https://oauth2.googleapis.com/token') return realFetch(url, init);
    tokenRequest = init?.body as URLSearchParams;
    const idToken = `h.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.s`;
    return new Response(JSON.stringify(tokenStatus === 200 ? { id_token: idToken } : { error: 'invalid_grant' }), { status: tokenStatus });
  });
});
afterAll(() => { server.close(); vi.unstubAllGlobals(); });

beforeEach(() => {
  tokenRequest = null;
  tokenStatus = 200;
  mocks.sessionCreate.mockReset();
  mocks.userFindUnique.mockReset().mockResolvedValue({ id: 4, active: true, tokenVersion: 2 });
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

const start = async () => {
  const res = await fetch(base, { redirect: 'manual' });
  const url = new URL(res.headers.get('location')!);
  claims = {
    iss: 'https://accounts.google.com', aud: 'bizning-ilova', exp: Date.now() / 1000 + 3600,
    nonce: url.searchParams.get('nonce'), email: 'Ali@Gmail.com', email_verified: true,
  };
  return { res, url, cookie: res.headers.getSetCookie()[0], state: url.searchParams.get('state')! };
};
const finish = async (cookie: string, state: string) => {
  const res = await fetch(`${base}/callback?code=kod&state=${state}`, { redirect: 'manual', headers: { Cookie: cookie.split(';')[0] } });
  return { to: res.headers.get('location'), session: res.headers.getSetCookie().some((c) => c.startsWith('pd_refresh=') && !c.startsWith('pd_refresh=;')) };
};

describe('Google orqali kirish', () => {
  it("yo'llar tokensiz ochiq, boshqa auth yo'llari esa yo'q", () => {
    expect(['/auth/google', '/auth/google/callback', '/auth/google/enabled'].every(isPublicApiPath)).toBe(true);
    expect(isPublicApiPath('/auth/me')).toBe(false);
  });

  it("boshlash: Google'ga state, nonce, PKCE bilan yo'naltiradi", async () => {
    const { res, url, cookie } = await start();
    expect(res.status).toBe(302);
    expect(url.origin + url.pathname).toBe('https://accounts.google.com/o/oauth2/v2/auth');
    expect(url.searchParams.get('redirect_uri')).toBe('https://app.prodeklarant.uz/api/auth/google/callback');
    expect(url.searchParams.get('code_challenge_method')).toBe('S256');
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Lax/);
  });

  it("ruxsat berilgan manzil kiradi, PKCE kaliti Google'ga yuboriladi", async () => {
    const { url, cookie, state } = await start();
    expect(await finish(cookie, state)).toEqual({ to: '/login?google=ok', session: true });
    expect(mocks.userFindUnique.mock.calls[0][0].where).toEqual({ googleEmail: 'ali@gmail.com' });
    expect(mocks.sessionCreate.mock.calls[0][0].data).toMatchObject({ userId: 4, tokenVersion: 2 });
    const challenge = createHash('sha256').update(tokenRequest!.get('code_verifier')!).digest('base64url');
    expect(challenge).toBe(url.searchParams.get('code_challenge'));
  });

  it.each([["ro'yxatda yo'q", null], ['bloklangan', { id: 4, active: false, tokenVersion: 0 }]])('%s xodim kira olmaydi', async (_n, user) => {
    mocks.userFindUnique.mockResolvedValue(user);
    const { cookie, state } = await start();
    expect(await finish(cookie, state)).toEqual({ to: '/login?google=not_allowed', session: false });
  });

  it("state mos kelmasa yoki cookie bo'lmasa Google'ga so'rov ham yuborilmaydi", async () => {
    const { cookie, state } = await start();
    expect((await finish(cookie, 'boshqa')).to).toBe('/login?google=failed');
    expect((await finish('', state)).to).toBe('/login?google=expired');
    expect(tokenRequest).toBeNull();
  });

  it.each([
    ['begona ilova', { aud: 'boshqa' }],
    ['begona beruvchi', { iss: 'https://evil.example' }],
    ["muddati o'tgan", { exp: 1 }],
    ['boshqa urinish', { nonce: 'x' }],
  ])('%s — rad etiladi', async (_n, bad) => {
    const { cookie, state } = await start();
    Object.assign(claims, bad);
    expect(await finish(cookie, state)).toEqual({ to: '/login?google=failed', session: false });
    expect(mocks.userFindUnique).not.toHaveBeenCalled();
  });

  it('Gmail bo\'lmagan pochtadagi Google akkaunti ham ro\'yxatda bo\'lsa kiradi', async () => {
    const { cookie, state } = await start();
    claims.email = 'Ali@mail.ru';
    expect(await finish(cookie, state)).toEqual({ to: '/login?google=ok', session: true });
    expect(mocks.userFindUnique.mock.calls[0][0].where).toEqual({ googleEmail: 'ali@mail.ru' });
  });

  it('pochtasi tasdiqlanmagan akkaunt aniq xabar bilan rad etiladi', async () => {
    const { cookie, state } = await start();
    claims.email_verified = false;
    expect(await finish(cookie, state)).toEqual({ to: '/login?google=not_verified', session: false });
    expect(mocks.userFindUnique).not.toHaveBeenCalled();
  });

  it('Google kodni rad etsa — kirilmaydi', async () => {
    const { cookie, state } = await start();
    tokenStatus = 400;
    expect((await finish(cookie, state)).to).toBe('/login?google=failed');
  });
});
