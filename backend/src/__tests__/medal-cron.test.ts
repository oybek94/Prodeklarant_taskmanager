import { beforeAll, describe, expect, it, vi } from 'vitest';

const jobs = vi.hoisted(() => new Map<string, () => Promise<void>>());
const runRound = vi.hoisted(() => vi.fn());
vi.mock('node-cron', () => ({ default: { schedule: (rule: string, job: () => Promise<void>) => { jobs.set(rule, job); } } }));
vi.mock('../services/medalService', () => ({ MedalService: { runRound } }));
vi.mock('../services/backup.service', () => ({ BackupService: {} }));
vi.mock('../services/disk-space', () => ({ checkDiskSpace: vi.fn() }));
vi.mock('../services/socketEmitter', () => ({ socketEmitter: {} })); // server.ts ni tortib kelmasin
const findStaff = vi.hoisted(() => vi.fn());
const notify = vi.hoisted(() => vi.fn());
vi.mock('../services/notificationService', () => ({ notify }));
vi.mock('../prisma', () => ({ prisma: { user: { findMany: findStaff } } }));

import { initCronJobs } from '../cron';

beforeAll(() => {
  vi.spyOn(console, 'log').mockImplementation(() => {});
  initCronJobs();
});

describe('medal jadvali', () => {
  it.each([
    ['5 0 * * 1', 'WEEKLY'], ['10 0 1 * *', 'MONTHLY'], ['15 0 1 1,4,7,10 *', 'QUARTERLY'], ['20 0 1 1 *', 'YEARLY'],
  ])('%s: %s', async (rule, round) => {
    runRound.mockReset().mockResolvedValue([]);
    await jobs.get(rule)?.();
    expect(runRound.mock.calls).toEqual([[round]]);
  });

  it("sifat mukofoti oylik hisobda beriladi, alohida vazifasi yo'q", () => {
    expect(jobs.has('0 0 1 * *')).toBe(false);
  });
});

it("yil yakuni ochilgani 1-yanvar 08:00 da direktordan tashqari hamma faol xodimga yoziladi", async () => {
  vi.useFakeTimers({ now: new Date('2027-01-01T03:00:00Z') });
  findStaff.mockResolvedValue([{ id: 7 }, { id: 8 }]);
  await jobs.get('0 8 1 1 *')?.();
  vi.useRealTimers();
  expect(findStaff).toHaveBeenCalledWith({ where: { active: true, role: { not: 'ADMIN' } }, select: { id: true } });
  expect(notify).toHaveBeenCalledWith(expect.objectContaining({ userIds: [7, 8], title: '2026-yilingiz tayyor', actionUrl: '/yilim' }));
});
