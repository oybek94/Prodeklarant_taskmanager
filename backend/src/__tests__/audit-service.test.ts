import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ auditCreate: vi.fn() }));
vi.mock('../prisma', () => ({ prisma: { auditLog: { create: mocks.auditCreate } } }));

import { recordAudit } from '../services/audit.service';
import { storableJson } from '../utils/storable-json';

describe('recordAudit', () => {
  beforeEach(() => {
    mocks.auditCreate.mockReset();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  it('kalit va qiymatdagi NUL hamda yarim emoji almashtiriladi, butun emoji qoladi', () => {
    expect(storableJson({ 'a\u0000': ['b\u0000', '😀'.slice(0, 1)], ok: '😀 Олма', yoq: undefined })).toEqual({ 'a\ufffd': ['b\ufffd', '\ufffd'], ok: '😀 Олма' });
  });

  it("tafsilot yozilmasa, hodisaning o'zi qisqa yozuv bilan qoladi", async () => {
    mocks.auditCreate.mockRejectedValueOnce(new Error('jsonb')).mockResolvedValueOnce({});
    await recordAudit({ userId: 1, action: 'DELETE', entity: 'DOCUMENT', entityId: 3, payload: { method: 'DELETE', ip: '10.0.0.1', body: 'x' } });
    expect(mocks.auditCreate.mock.calls[1][0].data).toEqual({ userId: 1, action: 'DELETE', entity: 'DOCUMENT', entityId: 3, payload: { method: 'DELETE', ip: '10.0.0.1', detailLost: true } });
  });

  it("baza umuman ishlamasa ham asosiy ishni to'xtatmaydi", async () => {
    mocks.auditCreate.mockRejectedValue(new Error('db'));
    await expect(recordAudit({ userId: 1, action: 'CREATE', entity: 'TASK' })).resolves.toBeUndefined();
  });
});
