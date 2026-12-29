import { beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({ findMany: vi.fn() }));
vi.mock('../prisma', () => ({ prisma: { invoice: { findMany: m.findMany } } }));

import { contractFieldLayout, fieldLayoutStamp } from '../services/invoice-field-layout';

const NOW = new Date('2026-12-29T10:00:00.000Z');
const OLD = '2026-12-01T00:00:00.000Z';
beforeEach(() => m.findMany.mockReset());

describe('fieldLayoutStamp', () => {
  it("joylashuv o'zgarsa yangi belgi, o'zgarmasa eskisi", () => {
    const prev = { fieldPlacement: { gln: 'row', origin: 'cell' }, additionalFieldsOrder: ['gln'], fieldLayoutAt: OLD };
    expect(fieldLayoutStamp(prev, { fieldPlacement: { origin: 'cell', gln: 'row' }, additionalFieldsOrder: ['gln'], carrier: 'x' }, NOW)).toEqual({ fieldLayoutAt: OLD });
    expect(fieldLayoutStamp(prev, { fieldPlacement: { gln: 'row' }, additionalFieldsOrder: ['gln'] }, NOW)).toEqual({ fieldLayoutAt: NOW.toISOString() });
    expect(fieldLayoutStamp(prev, { ...prev, additionalFieldsOrder: ['origin', 'gln'] }, NOW)).toEqual({ fieldLayoutAt: NOW.toISOString() });
  });

  it("eski invoys joylashuvga tegilmay saqlansa belgi qo'yilmaydi", () => {
    expect(fieldLayoutStamp({ carrier: 'x' }, { carrier: 'y', fieldPlacement: {}, additionalFieldsOrder: [] }, NOW)).toEqual({});
    expect(fieldLayoutStamp({ additionalFieldsOrder: ['gln'] }, { additionalFieldsOrder: ['gln'], fieldPlacement: {} }, NOW)).toEqual({});
  });
});

describe('contractFieldLayout', () => {
  it("oxirgi BELGILANGANI olinadi, oxirgi saqlangani emas", async () => {
    m.findMany.mockResolvedValue([
      { additionalInfo: { fieldLayoutAt: OLD, fieldPlacement: { gln: 'cell' }, additionalFieldsOrder: ['gln'], vehicleNumber: 'A' } },
      { additionalInfo: { fieldLayoutAt: '2026-12-20T00:00:00.000Z', fieldPlacement: { gln: 'row' } } },
    ]);
    expect(await contractFieldLayout(5)).toEqual({ fieldPlacement: { gln: 'row' }, additionalFieldsOrder: [] });
    expect(m.findMany.mock.calls[0][0].where).toMatchObject({ contractId: 5 });
  });

  it('belgilanmagan shartnomada null', async () => {
    m.findMany.mockResolvedValue([]);
    expect(await contractFieldLayout(5)).toBeNull();
  });
});
