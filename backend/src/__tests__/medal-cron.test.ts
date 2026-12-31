import { beforeAll, describe, expect, it, vi } from 'vitest';

const jobs = vi.hoisted(() => new Map<string, () => Promise<void>>());
const runRound = vi.hoisted(() => vi.fn());
vi.mock('node-cron', () => ({ default: { schedule: (rule: string, job: () => Promise<void>) => { jobs.set(rule, job); } } }));
vi.mock('../services/medalService', () => ({ MedalService: { runRound } }));
vi.mock('../services/backup.service', () => ({ BackupService: {} }));
vi.mock('../services/disk-space', () => ({ checkDiskSpace: vi.fn() }));
vi.mock('../prisma', () => ({ prisma: {} }));

import { initCronJobs } from '../cron';

beforeAll(() => {
  vi.spyOn(console, 'log').mockImplementation(() => {});
  initCronJobs();
});

describe('medal jadvali', () => {
  it.each([
    ['5 0 * * 1', 'WEEKLY'], ['10 0 1 * *', 'MONTHLY'],
  ])('%s: %s', async (rule, round) => {
    runRound.mockReset().mockResolvedValue([]);
    await jobs.get(rule)?.();
    expect(runRound.mock.calls).toEqual([[round]]);
  });

  it("choraklik medallar to'xtatilgan: jadvalda ham yo'q", async () => {
    runRound.mockReset().mockResolvedValue([]);
    for (const [rule, job] of jobs) if (/^\d+ \d+ 1 /.test(rule)) await job();
    expect(runRound.mock.calls).toEqual([['MONTHLY']]);
  });

  it("sifat mukofoti oylik hisobda beriladi, alohida vazifasi yo'q", () => {
    expect(jobs.has('0 0 1 * *')).toBe(false);
  });
});

it("yil deklaranti va yil yakuni o'zi chiqmaydi: ularni direktor tugma bilan boshlaydi", () => {
  expect([...jobs.keys()].filter((rule) => rule.endsWith(' 1 1 *'))).toEqual([]);
});
