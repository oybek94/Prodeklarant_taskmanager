import { describe, expect, it, vi } from 'vitest';

vi.mock('../prisma', () => ({ prisma: {} }));
vi.mock('../services/socketEmitter', () => ({ socketEmitter: {} }));

import { invoiceSchema } from '../services/invoice-save.service';

const item = { name: 'Olma', unit: 'kg', quantity: 1, unitPrice: 1, totalPrice: 1 };
const accepts = (extra: object) => invoiceSchema.safeParse({ taskId: 1, ...extra }).success;

describe('invoiceSchema chegaralari', () => {
  it("oddiy va notanish maydonli invoys qabul qilinadi, haddan ortig'i rad etiladi", () => {
    expect(accepts({ additionalInfo: { carrier: 'X', columnOrder: ['a'] }, items: Array(500).fill(item) })).toBe(true);
    expect(accepts({ items: Array(501).fill(item) })).toBe(false);
    expect(accepts({ additionalInfo: { ['k'.repeat(61)]: 1 } })).toBe(false);
    expect(accepts({ additionalInfo: Object.fromEntries(Array.from({ length: 101 }, (_, i) => [`k${i}`, i])) })).toBe(false);
  });
});
