import { describe, it, expect, vi, beforeEach } from 'vitest';
import express from 'express';
import http from 'http';
import type { AddressInfo } from 'net';

const m = vi.hoisted(() => ({
  computeDurations: vi.fn(),
  logKpiForStage: vi.fn(),
  updateTaskStatus: vi.fn(),
  markProcessNotificationsRead: vi.fn(),
  createTaskVersion: vi.fn(),
  ensureCmrForInvoice: vi.fn(),
  ensureTirForInvoice: vi.fn(),
  broadcastExcept: vi.fn(),
  broadcastInvoice: vi.fn(),
  invoiceFindUnique: vi.fn(),
  transaction: vi.fn(),
  tasksProcessFindUnique: vi.fn(),
}));

vi.mock('../services/stage-duration', () => ({ computeDurations: m.computeDurations }));
vi.mock('../services/kpi', async (orig) => ({
  ...(await orig<typeof import('../services/kpi')>()),
  logKpiForStage: m.logKpiForStage,
}));
vi.mock('../services/task-status', () => ({
  updateTaskStatus: m.updateTaskStatus,
}));
vi.mock('../services/notificationService', () => ({ markProcessNotificationsRead: m.markProcessNotificationsRead }));
vi.mock('../services/task-version', () => ({ createTaskVersion: m.createTaskVersion }));
vi.mock('../services/cmr-service', () => ({ ensureCmrForInvoice: m.ensureCmrForInvoice }));
vi.mock('../services/tir-service', () => ({ ensureTirForInvoice: m.ensureTirForInvoice }));
vi.mock('../services/socketEmitter', () => ({ socketEmitter: { broadcastExcept: m.broadcastExcept, broadcastInvoice: m.broadcastInvoice } }));
vi.mock('../prisma', () => ({
  prisma: {
    invoice: { findUnique: m.invoiceFindUnique },
    $transaction: m.transaction,
    tasksProcess: { findUnique: m.tasksProcessFindUnique },
  },
}));
vi.mock('../middleware/auth', () => ({
  requireAuth: () => (req: express.Request & { user?: unknown }, _res: express.Response, next: express.NextFunction) => {
    req.user = { id: 7, name: 'Ali', role: 'DEKLARANT', branchId: 1 };
    next();
  },
}));

import { applyStageStatusChange, afterStageStatusCommitted, StageBefore } from '../services/stage.service';
import processRouter from '../routes/process';

const NOW = new Date('2026-09-25T10:00:00Z');
const STARTED = new Date('2026-09-25T09:00:00Z');

/** applyStageStatusChange ishlatadigan tx metodlarini yozib oladigan soxta tranzaksiya */
function fakeTx(relatedProcessIds: number[] = [], { takenByOther = false } = {}) {
  let saved: Record<string, unknown> = {};
  return {
    taskStage: {
      updateMany: vi.fn(async ({ data }: { where: Record<string, unknown>; data: Record<string, unknown> }) => {
        if (takenByOther) return { count: 0 };
        saved = data;
        return { count: 1 };
      }),
      findUniqueOrThrow: vi.fn(async ({ where }: { where: { id: number } }) => ({
        id: where.id,
        name: 'Deklaratsiya',
        ...saved,
        assignedTo: saved.assignedToId ? { id: saved.assignedToId, name: 'Ali' } : null,
      })),
      update: vi.fn(async ({ where, data }: { where: { id: number }; data: Record<string, unknown> }) => ({
        id: where.id,
        name: 'Deklaratsiya',
        ...data,
        assignedTo: data.assignedToId ? { id: data.assignedToId, name: 'Ali' } : null,
      })),
      findFirst: vi.fn(),
    },
    tasksProcess: {
      findMany: vi.fn(async () => relatedProcessIds.map((id) => ({ id }))),
      update: vi.fn(),
    },
    kpiLog: { deleteMany: vi.fn() },
    taskProcessLog: { create: vi.fn() },
    inAppNotification: { updateMany: vi.fn() },
    task: { update: vi.fn() },
  };
}
type FakeTx = ReturnType<typeof fakeTx>;
const asTx = (tx: FakeTx) => tx as unknown as Parameters<typeof applyStageStatusChange>[0];

const stage = (over: Partial<StageBefore> = {}): StageBefore => ({
  id: 11,
  taskId: 5,
  name: 'Deklaratsiya',
  status: 'BOSHLANMAGAN',
  startedAt: null,
  assignedToId: null,
  ...over,
});

beforeEach(() => {
  vi.clearAllMocks();
  m.updateTaskStatus.mockResolvedValue(undefined);
});

describe('applyStageStatusChange — TAYYOR qilish', () => {
  it('bosqich, versiya, davomiylik, KPI, bog\'liq bildirishnomalar va vazifa holati', async () => {
    const tx = fakeTx([31, 32]);

    const res = await applyStageStatusChange(asTx(tx), { stage: stage(), newStatus: 'TAYYOR', actorId: 7, now: NOW });

    expect(tx.taskStage.updateMany.mock.calls[0][0].data).toEqual({
      status: 'TAYYOR',
      completedAt: NOW,
      startedAt: NOW,
      assignedToId: 7,
    });
    expect(m.createTaskVersion).toHaveBeenCalledWith(tx, 5, 7, 'STAGE', expect.objectContaining({ id: 11, status: 'TAYYOR' }));
    expect(m.computeDurations).toHaveBeenCalledWith(tx, 5);
    expect(m.logKpiForStage).toHaveBeenCalledWith(tx, 5, 'Deklaratsiya', 7, NOW);
    expect(tx.tasksProcess.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { taskId: 5, processType: 'DECLARATION' } }));
    expect(m.markProcessNotificationsRead.mock.calls.map((c) => c[0])).toEqual([31, 32]);
    expect(tx.kpiLog.deleteMany).not.toHaveBeenCalled();
    expect(m.updateTaskStatus).toHaveBeenCalledWith(tx, 5);
    expect(res?.updated).toMatchObject({ id: 11, assignedToId: 7 });
  });

  it('boshlangan vaqt saqlanadi', async () => {
    const tx = fakeTx();
    await applyStageStatusChange(asTx(tx), { stage: stage({ startedAt: STARTED }), newStatus: 'TAYYOR', actorId: 7, now: NOW });
    expect(tx.taskStage.updateMany.mock.calls[0][0].data.startedAt).toBe(STARTED);
  });

  it('jarayonga bog\'lanmagan bosqich (Invoys) uchun bildirishnoma qidirilmaydi', async () => {
    const tx = fakeTx();
    await applyStageStatusChange(asTx(tx), { stage: stage({ name: 'Invoys' }), newStatus: 'TAYYOR', actorId: 7, now: NOW });
    expect(tx.tasksProcess.findMany).not.toHaveBeenCalled();
  });

  it('allaqachon tayyor bosqich (bir vaqtda bosilgan) qayta yozilmaydi: ish haqi ham, egasi ham o\'zgarmaydi', async () => {
    const tx = fakeTx([31], { takenByOther: true });
    const res = await applyStageStatusChange(asTx(tx), { stage: stage(), newStatus: 'TAYYOR', actorId: 7, now: NOW });
    expect(res).toBeNull();
    // Shart bazaning o'zida tekshiriladi, o'qilgan eski holat bo'yicha emas
    expect(tx.taskStage.updateMany.mock.calls[0][0].where).toEqual({ id: 11, status: { not: 'TAYYOR' } });
    expect(tx.taskStage.update).not.toHaveBeenCalled();
    expect(m.logKpiForStage).not.toHaveBeenCalled();
    expect(m.createTaskVersion).not.toHaveBeenCalled();
  });
});

describe('applyStageStatusChange — TAYYOR → BOSHLANMAGAN', () => {
  it('completedAt tozalanadi, ijrochi saqlanadi, KPI yozuvi normallashgan nom bilan o\'chadi', async () => {
    const tx = fakeTx();
    await applyStageStatusChange(asTx(tx), {
      stage: stage({ name: 'ST', status: 'TAYYOR', startedAt: STARTED, assignedToId: 9 }),
      newStatus: 'BOSHLANMAGAN',
      actorId: 7,
      now: NOW,
    });
    expect(tx.taskStage.updateMany.mock.calls[0][0].data).toEqual({
      status: 'BOSHLANMAGAN',
      completedAt: null,
      startedAt: STARTED,
      assignedToId: 9,
    });
    expect(tx.kpiLog.deleteMany).toHaveBeenCalledWith({
      where: { taskId: 5, stageName: 'Sertifikat olib chiqish', userId: 9 },
    });
    expect(m.logKpiForStage).not.toHaveBeenCalled();
    expect(m.createTaskVersion).toHaveBeenCalled();
  });

  it('o\'qilgandan keyin holati yoki egasi o\'zgargan bosqich qaytarilmaydi: aks holda KPI yozuvi o\'chmay qolardi', async () => {
    const tx = fakeTx([], { takenByOther: true });
    const res = await applyStageStatusChange(asTx(tx), { stage: stage(), newStatus: 'BOSHLANMAGAN', actorId: 7, now: NOW });
    expect(res).toBeNull();
    expect(tx.taskStage.updateMany.mock.calls[0][0].where).toEqual({ id: 11, status: 'BOSHLANMAGAN', assignedToId: null });
    expect(tx.kpiLog.deleteMany).not.toHaveBeenCalled();
    expect(m.createTaskVersion).not.toHaveBeenCalled();
  });
});

describe('afterStageStatusCommitted', () => {
  const result = () => ({
    updated: { id: 11, name: 'Invoys', status: 'TAYYOR', assignedTo: { id: 7, name: 'Ali' } } as never,
  });

  it('socket xabari yuboriladi', async () => {
    await afterStageStatusCommitted({ stage: stage(), newStatus: 'TAYYOR', result: result(), actor: { id: 7, name: 'Ali' } });
    expect(m.broadcastExcept).toHaveBeenCalledWith(7, 'task:stageUpdated', expect.objectContaining({ taskId: 5, stageId: 11, updatedBy: 'Ali' }));
    expect(m.ensureCmrForInvoice).not.toHaveBeenCalled();
  });

  it('Invoys TAYYOR bo\'lganda CMR/TIR oldindan yaratilmaydi (yuklab olishda yaratiladi)', async () => {
    m.invoiceFindUnique.mockResolvedValue({ id: 99 });
    await afterStageStatusCommitted({ stage: stage({ name: 'Invoys' }), newStatus: 'TAYYOR', result: result(), actor: { id: 7, name: 'Ali' } });
    expect(m.ensureCmrForInvoice).not.toHaveBeenCalled();
    expect(m.ensureTirForInvoice).not.toHaveBeenCalled();
  });
});

describe('POST /process/confirm — eslatma yo\'li endi to\'liq yo\'ldan o\'tadi', () => {
  /** Haqiqiy route; tranzaksiya ichida xato tashlansa, baza kabi hammasi bekor bo'ladi */
  async function confirm(tx: FakeTx, body: Record<string, unknown> = {}) {
    m.tasksProcessFindUnique.mockResolvedValue({ id: 40, userId: 7, taskId: 5, processType: 'DECLARATION' });
    m.transaction.mockImplementation((fn: (t: unknown) => unknown) => fn(tx));

    const app = express();
    app.use(express.json());
    app.use('/process', processRouter);
    const server = http.createServer(app).listen(0);
    const { port } = server.address() as AddressInfo;
    try {
      const r = await fetch(`http://127.0.0.1:${port}/process/confirm`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ taskProcessId: 40, ...body }),
      });
      return r.status;
    } finally {
      server.close();
    }
  }
  const PAYMENT = { declarationPaymentAmount: 618000, bxmMultiplier: 1.5 };

  it('Deklaratsiya tayyor bo\'lsa, to\'lov summasi qayta yozilmaydi', async () => {
    const tx = fakeTx();
    tx.taskStage.findFirst.mockResolvedValue(null); // tayyor bo'lmagan bosqich topilmadi
    expect(await confirm(tx, PAYMENT)).toBe(200);
    expect(tx.task.update).not.toHaveBeenCalled();
  });

  it('shu lahzada boshqa odam tayyor qilgan bo\'lsa 409: yozilgan summa tranzaksiya bilan bekor bo\'ladi', async () => {
    const tx = fakeTx([], { takenByOther: true });
    tx.taskStage.findFirst.mockResolvedValue(stage({ id: 12 }));
    expect(await confirm(tx, PAYMENT)).toBe(409);
    expect(m.broadcastExcept).not.toHaveBeenCalled();
  });

  it('tayyor bo\'lmagan Deklaratsiyada summa yoziladi', async () => {
    const tx = fakeTx();
    tx.taskStage.findFirst.mockResolvedValue(stage({ id: 12 }));
    expect(await confirm(tx, PAYMENT)).toBe(200);
    expect(tx.task.update.mock.calls[0][0]).toMatchObject({ where: { id: 5 }, data: { snapshotCustomsPayment: 618000, customsPaymentMultiplier: 1.5 } });
  });

  it('versiya tarixiga yozadi va socket xabarini yuboradi (oldin ikkalasi ham yo\'q edi)', async () => {
    const tx = fakeTx();
    const invoice = { branchId: 1, invoiceNumber: '136', client: { name: 'Alfa' } };
    m.invoiceFindUnique.mockResolvedValue(invoice);
    tx.taskStage.findFirst.mockResolvedValue(stage({ id: 12, taskId: 5, name: 'Deklaratsiya' }));
    expect(await confirm(tx)).toBe(200);

    expect(tx.taskStage.updateMany.mock.calls[0][0].data).toMatchObject({ status: 'TAYYOR', assignedToId: 7 });
    expect(m.createTaskVersion).toHaveBeenCalledWith(tx, 5, 7, 'STAGE', expect.objectContaining({ id: 12 }));
    expect(m.logKpiForStage).toHaveBeenCalledWith(tx, 5, 'Deklaratsiya', 7, expect.any(Date));
    expect(m.broadcastInvoice).toHaveBeenCalledWith(invoice, 'task:stageUpdated', expect.objectContaining({ taskId: 5, stageId: 12, updatedBy: 'Ali' }));
  });
});
