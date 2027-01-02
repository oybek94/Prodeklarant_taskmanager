import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Server, Socket } from 'socket.io';

/** Xonalari bor soxta socket server: har bir xodimga aynan nima yetib borganini ko'rsatadi */
const m = vi.hoisted(() => {
  const staff: { id: number; rooms: Set<string>; got: { event: string; data: Record<string, unknown> }[] }[] = [];
  const send = (pick: (rooms: Set<string>) => boolean) => ({
    emit: (event: string, data: Record<string, unknown>) => staff.filter(({ rooms }) => pick(rooms)).forEach(({ got }) => got.push({ event, data })),
  });
  const inAny = (wanted: string | string[], rooms: Set<string>) => [wanted].flat().some((room) => rooms.has(room));
  const io = {
    ...send(() => true),
    to: (wanted: string | string[]) => send((rooms) => inAny(wanted, rooms)),
    except: (unwanted: string | string[]) => send((rooms) => !inAny(unwanted, rooms)),
  };
  return { staff, io, findUnique: vi.fn() };
});
vi.mock('../server', () => ({ io: m.io }));
vi.mock('../prisma', () => ({ prisma: { invoice: { findUnique: m.findUnique } } }));

import { broadcastInvoiceSaved } from '../services/invoice-save.service';
import { afterStageStatusCommitted, type StageBefore, type StageChangeResult } from '../services/stage.service';
import { broadcastInvoiceDeleted } from '../services/task-event-label';
import { registerStaffSocketEvents } from '../utils/staff-socket-events';

const connect = (id: number, role: string, branchId: number | null) => {
  const rooms = new Set<string>();
  const socket = { data: { user: { id, role, name: `X${id}`, branchId } }, join: (room: string) => rooms.add(room), on: () => {}, use: () => {}, emit: () => {} };
  const member = { id, rooms, got: [] as { event: string; data: Record<string, unknown> }[] };
  registerStaffSocketEvents({ sockets: { sockets: new Map() }, emit: () => {} } as unknown as Server, socket as unknown as Socket);
  m.staff.push(member);
  return member;
};
const actor = { id: 7, name: 'Ali' };
const stageChange = () => afterStageStatusCommitted({
  stage: { id: 11, taskId: 5, name: 'ST' } as StageBefore, newStatus: 'TAYYOR', result: { updated: { id: 11, name: 'ST', status: 'TAYYOR' } } as unknown as StageChangeResult, actor,
});
const invoice = { id: 3, taskId: 5, invoiceNumber: '136', client: { name: 'Alfa' }, branchId: 1 };
const label = { invoiceNumber: '136', clientName: 'Alfa' };

let admin: ReturnType<typeof connect>, unrestricted: typeof admin, sameBranch: typeof admin, otherBranch: typeof admin;
beforeEach(() => {
  m.staff.length = 0;
  m.findUnique.mockReset().mockResolvedValue(invoice);
  admin = connect(1, 'ADMIN', 2);
  unrestricted = connect(2, 'DEKLARANT', null);
  sameBranch = connect(3, 'DEKLARANT', 1);
  otherBranch = connect(4, 'DEKLARANT', 2);
});

describe("invoys raqami va mijoz nomi faqat shu invoysni ko'ra oladiganlarga boradi", () => {
  it.each([
    ['task:stageUpdated', stageChange],
    ['invoice:saved', async () => broadcastInvoiceSaved(invoice, false, actor)],
    ['invoice:deleted', async () => broadcastInvoiceDeleted(invoice, actor)],
  ])('%s', async (event, run) => {
    await run();
    for (const { got } of [admin, unrestricted, sameBranch]) {
      expect(got).toEqual([{ event, data: expect.objectContaining({ taskId: 5, actorId: 7, ...label }) }]);
    }
    // Ro'yxat va dashboard yangilanishi uchun hodisaning o'zi baribir keladi
    expect(otherBranch.got).toEqual([{ event, data: expect.objectContaining({ taskId: 5, actorId: 7 }) }]);
    expect(JSON.stringify(otherBranch.got)).not.toMatch(/136|Alfa/);
  });

  it('invoys topilmasa yoki baza xato bersa ham hodisa hammaga bir marta boradi', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    m.findUnique.mockRejectedValue(new Error('x'));
    await stageChange();
    for (const { got } of m.staff) expect(got).toEqual([{ event: 'task:stageUpdated', data: expect.objectContaining({ taskId: 5, updatedBy: 'Ali' }) }]);
  });
});
