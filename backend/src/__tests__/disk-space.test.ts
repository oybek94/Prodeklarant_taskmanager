import type { Request, Response } from 'express';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ sendAlert: vi.fn() }));
vi.mock('../services/backup.service', () => ({ BackupService: { sendAlert: mocks.sendAlert } }));

import { checkDiskSpace, diskPercent, readDiskUsage, refuseUploadsWhenDiskFull } from '../services/disk-space';

const usage = (percent: number) => async () => ({ usedBytes: percent * 10, totalBytes: 1000 });
const attempt = async (percent: number, { multipart = true, length = '0', read = usage(percent) } = {}) => {
  const json = vi.fn();
  const status = vi.fn(() => ({ json }));
  const next = vi.fn();
  await refuseUploadsWhenDiskFull(read)({ is: () => multipart && 'multipart/form-data', headers: { 'content-length': length } } as unknown as Request, { status } as unknown as Response, next);
  return next.mock.calls.length ? 'ok' : status.mock.calls[0];
};

describe('disk joyi', () => {
  beforeEach(() => { mocks.sendAlert.mockReset().mockResolvedValue(undefined); });

  it("90% da faqat fayl yuklash to'xtaydi; kelayotgan fayl hajmi ham hisobga olinadi", async () => {
    expect(await attempt(89)).toBe('ok');
    expect(await attempt(90)).toEqual([507]);
    expect(await attempt(85, { length: '60' })).toEqual([507]);
    expect(await attempt(99, { multipart: false })).toBe('ok');
  });

  it("hajmni o'qib bo'lmasa ish to'xtamaydi", async () => {
    vi.spyOn(console, 'error').mockImplementationOnce(() => undefined);
    expect(await attempt(0, { read: async () => { throw new Error('statfs'); } })).toBe('ok');
  });

  it('80% dan xabar, sutkada bir marta', async () => {
    const start = Date.now();
    const HOUR = 3_600_000;
    await checkDiskSpace(usage(79), start);
    expect(mocks.sendAlert).not.toHaveBeenCalled();
    await checkDiskSpace(usage(83), start);
    await checkDiskSpace(usage(84), start + HOUR);
    expect(mocks.sendAlert).toHaveBeenCalledTimes(1);
    expect(mocks.sendAlert.mock.calls[0][0]).toContain('83%');
    await checkDiskSpace(usage(84), start + 25 * HOUR);
    expect(mocks.sendAlert).toHaveBeenCalledTimes(2);
  });

  it('haqiqiy diskni o\'qiydi', async () => {
    const percent = diskPercent(await readDiskUsage());
    expect(percent).toBeGreaterThan(0);
    expect(percent).toBeLessThanOrEqual(100);
  });
});
