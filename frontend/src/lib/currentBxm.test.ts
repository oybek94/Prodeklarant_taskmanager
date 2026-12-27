import { beforeEach, expect, it, vi } from 'vitest';
import apiClient from './api';
import { loadCurrentBxmUzs } from './currentBxm';

vi.mock('./api', () => ({ default: { get: vi.fn() } }));
beforeEach(() => { vi.mocked(apiClient.get).mockReset(); });

it('joriy BXM serverdan olinadi (Prisma Decimal matn bo‘lib keladi)', async () => {
  vi.mocked(apiClient.get).mockResolvedValue({ data: { amountUzs: '440000' } });
  expect(await loadCurrentBxmUzs()).toBe(440000);
});

it("yuklanmasa yoki noto'g'ri bo'lsa null: eski qiymat o'ylab topilmaydi", async () => {
  vi.mocked(apiClient.get).mockRejectedValueOnce(new Error('tarmoq'));
  expect(await loadCurrentBxmUzs()).toBeNull();
  for (const amountUzs of [undefined, null, '', 'x', 0]) {
    vi.mocked(apiClient.get).mockResolvedValueOnce({ data: { amountUzs } });
    expect(await loadCurrentBxmUzs()).toBeNull();
  }
});
