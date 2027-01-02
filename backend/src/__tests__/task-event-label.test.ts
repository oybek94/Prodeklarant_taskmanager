import { beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({ findUnique: vi.fn(), broadcastExcept: vi.fn() }));
vi.mock('../prisma', () => ({ prisma: { invoice: { findUnique: m.findUnique } } }));
vi.mock('../services/socketEmitter', () => ({ socketEmitter: { broadcastExcept: m.broadcastExcept, broadcast: vi.fn() } }));

import { broadcastInvoiceSaved } from '../services/invoice-save.service';
import { afterStageStatusCommitted, type StageBefore, type StageChangeResult } from '../services/stage.service';

const actor = { id: 7, name: 'Ali' };
const stageChange = () => afterStageStatusCommitted({
  stage: { id: 11, taskId: 5, name: 'ST' } as StageBefore, newStatus: 'TAYYOR', result: { updated: { id: 11, name: 'ST', status: 'TAYYOR' } } as unknown as StageChangeResult, actor,
});
beforeEach(() => { m.findUnique.mockReset(); m.broadcastExcept.mockReset(); });

describe("xabarda qaysi invoys va kim ekani bor", () => {
  it('bosqich tayyor', async () => {
    m.findUnique.mockResolvedValue({ invoiceNumber: '136', client: { name: 'Alfa' } });
    await stageChange();
    expect(m.broadcastExcept).toHaveBeenCalledWith(7, 'task:stageUpdated', expect.objectContaining({ taskId: 5, actorId: 7, invoiceNumber: '136', clientName: 'Alfa' }));
  });

  it("invoys topilmasa yoki baza xato bersa ham xabar boradi", async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    m.findUnique.mockRejectedValue(new Error('x'));
    await stageChange();
    expect(m.broadcastExcept).toHaveBeenCalledWith(7, 'task:stageUpdated', expect.objectContaining({ taskId: 5, updatedBy: 'Ali' }));
  });

  it('invoys saqlandi', () => {
    broadcastInvoiceSaved({ id: 3, taskId: 5, invoiceNumber: '136', client: { name: 'Alfa' } }, false, actor);
    expect(m.broadcastExcept).toHaveBeenCalledWith(7, 'invoice:saved', { invoiceId: 3, taskId: 5, isNew: false, savedBy: 'Ali', actorId: 7, invoiceNumber: '136', clientName: 'Alfa' });
  });
});
