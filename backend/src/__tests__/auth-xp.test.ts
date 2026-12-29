import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import express from 'express';
import type { AddressInfo } from 'net';
import type { Server } from 'http';

const none = vi.hoisted(() => async () => ({ _sum: { bountyXp: null, xpReward: null, xpBonus: 1300 } }));
vi.mock('../prisma', () => ({
  prisma: {
    taskStage: { count: async () => 7 },
    taskError: { aggregate: none },
    dashboardNote: { aggregate: none },
    userMedal: {
      aggregate: none,
      findMany: async () => [
        { userId: 5, period: '2026', xpBonus: 1000, awardedAt: new Date('2027-01-01T00:20:00+05:00') },
        { userId: 5, period: '2027-W1', xpBonus: 20, awardedAt: new Date('2027-01-11T00:05:00+05:00') },
      ],
    },
  },
}));

import authRouter from '../routes/auth';
import { signAccessToken } from '../utils/jwt';

let server: Server;
beforeAll(async () => {
  vi.useFakeTimers({ now: new Date('2027-01-15T12:00:00+05:00'), toFake: ['Date'] });
  server = express().use('/auth', authRouter).listen(0);
  await new Promise<void>((resolve) => server.once('listening', () => resolve()));
});
afterAll(() => { server.close(); vi.useRealTimers(); });

it("yil boshidagi XP ga o'tgan yil yulduzi medali qo'shilmaydi", async () => {
  const token = signAccessToken({ sub: 5, role: 'MANAGER', branchId: 1, name: 'Xodim' });
  const res = await fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/auth/me/xp`, { headers: { Authorization: `Bearer ${token}` } });
  expect(await res.json()).toEqual({ xp: 27 });
});
