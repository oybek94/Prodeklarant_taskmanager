// @vitest-environment jsdom
import { act, createElement as h, useEffect } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import toast from 'react-hot-toast';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import apiClient from '../../lib/api';
import { setConfirmHandler, type ConfirmRequest } from '../../lib/confirmAction';
import type { TaskDetail, TaskStage } from './types';
import { useTaskActions } from './useTaskActions';
import { useTaskModals } from './useTaskModals';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
vi.mock('../../lib/api', () => ({ default: { get: vi.fn(), patch: vi.fn() } }));
vi.mock('../../utils/sound', () => ({ playNotificationSound: vi.fn() }));

const stage = (patch: Partial<TaskStage> = {}): TaskStage => ({ id: 4, name: 'ST', status: 'TAYYOR', assignedTo: { id: 3, name: 'Vali' }, ...patch });
let click: (stage: TaskStage) => Promise<void>;
let bxm: { shown: boolean; uzs: number | null };
let root: Root;
let asked: ConfirmRequest[];
let answer: boolean;

const Harness = ({ user, report }: { user: { id: number; role: string }; report: (fn: typeof click) => void }) => {
  const modals = useTaskModals();
  const { handleStageClick } = useTaskActions({
    modals, user, selectedTask: { id: 7, stages: [] } as unknown as TaskDetail,
    setSelectedTask: () => {}, loadTaskDetail: async () => {}, loadTaskDocuments: async () => {},
  });
  useEffect(() => report(handleStageClick), [handleStageClick, report]);
  useEffect(() => { bxm = { shown: modals.showBXMModal, uzs: modals.currentBxmUzs }; });
  return null;
};
const render = async (user: { id: number; role: string }) => {
  await act(async () => root.render(h(Harness, { user, report: (fn) => { click = fn; } })));
};

beforeEach(() => {
  root = createRoot(document.createElement('div'));
  asked = []; answer = true;
  setConfirmHandler(async (request) => { asked.push(request); return answer; });
  vi.mocked(apiClient.patch).mockReset().mockResolvedValue({ status: 200, data: {} });
});
afterEach(async () => { await act(async () => root.unmount()); setConfirmHandler(null); vi.restoreAllMocks(); });

describe('tayyor bosqichni qaytarish', () => {
  it("avval so'raydi: kim tugatgani va nima yo'qolishi yozilgan; rad etilsa hech narsa o'zgarmaydi", async () => {
    answer = false;
    await render({ id: 3, role: 'DEKLARANT' });
    await act(async () => click(stage()));
    expect(asked).toHaveLength(1);
    expect(asked[0]).toMatchObject({ title: '«ST» bosqichi qaytarilsinmi?', confirmLabel: 'Qaytarish' });
    expect(asked[0].message).toMatch(/Vali[\s\S]*KPI/);
    expect(apiClient.patch).not.toHaveBeenCalled();
  });

  it('rozi bo‘lsa qaytaradi', async () => {
    await render({ id: 3, role: 'DEKLARANT' });
    await act(async () => click(stage()));
    expect(vi.mocked(apiClient.patch).mock.calls).toEqual([['/tasks/7/stages/4', { status: 'BOSHLANMAGAN' }]]);
  });

  it('Deklaratsiyada BXM hisobi ham bekor bo‘lishi aytiladi', async () => {
    await render({ id: 3, role: 'DEKLARANT' });
    await act(async () => click(stage({ name: 'Deklaratsiya' })));
    expect(asked[0].message).toContain('BXM');
  });

  const conflict = (completedById: number, completedBy: string) => ({ response: { status: 409, data: { requireConfirmation: true, completedById, completedBy, stageName: 'ST' } } });
  it("admin boshqaning bosqichini qaytarsa ikki marta so'ralmaydi", async () => {
    vi.mocked(apiClient.patch).mockRejectedValueOnce(conflict(3, 'Vali'));
    await render({ id: 1, role: 'ADMIN' });
    await act(async () => click(stage()));
    expect(asked).toHaveLength(1);
    expect(vi.mocked(apiClient.patch).mock.calls.at(-1)).toEqual(['/tasks/7/stages/4', { status: 'BOSHLANMAGAN', force: true }]);
  });

  it("bu orada boshqa xodim tugatgan bo'lsa, uning nomi bilan qayta so'raydi", async () => {
    vi.mocked(apiClient.patch).mockRejectedValueOnce(conflict(9, 'Sardor'));
    await render({ id: 1, role: 'ADMIN' });
    await act(async () => click(stage()));
    expect(asked).toHaveLength(2);
    expect(asked[1].message).toContain('Sardor');
    expect(apiClient.patch).toHaveBeenCalledTimes(2);
  });

  it("huquqi yo'q xodimdan so'ralmaydi, sababi aytiladi", async () => {
    const error = vi.spyOn(toast, 'error').mockReturnValue('');
    await render({ id: 5, role: 'DEKLARANT' });
    await act(async () => click(stage()));
    expect(asked).toHaveLength(0);
    expect(apiClient.patch).not.toHaveBeenCalled();
    expect(error).toHaveBeenCalledWith(expect.stringContaining('Vali'));
  });

  it("bosqichni tayyor qilish so'ramasdan ishlaydi", async () => {
    await render({ id: 5, role: 'DEKLARANT' });
    await act(async () => click(stage({ status: 'BOSHLANMAGAN', assignedTo: undefined })));
    expect(asked).toHaveLength(0);
    expect(vi.mocked(apiClient.patch).mock.calls).toEqual([['/tasks/7/stages/4', { status: 'TAYYOR' }]]);
  });
});

describe('Deklaratsiya bosqichi va BXM', () => {
  const declaration = stage({ name: 'Deklaratsiya', status: 'BOSHLANMAGAN', assignedTo: undefined });
  it("joriy BXM oynada ko'rinadi", async () => {
    vi.mocked(apiClient.get).mockResolvedValue({ data: { amountUzs: '440000' } });
    await render({ id: 5, role: 'DEKLARANT' });
    await act(async () => click(declaration));
    expect(bxm).toEqual({ shown: true, uzs: 440000 });
  });

  it("yuklanmasa oyna ochiladi, lekin eski summa o'rniga bo'sh", async () => {
    vi.mocked(apiClient.get).mockRejectedValue(new Error('tarmoq'));
    await render({ id: 5, role: 'DEKLARANT' });
    await act(async () => click(declaration));
    expect(bxm).toEqual({ shown: true, uzs: null });
  });
});
