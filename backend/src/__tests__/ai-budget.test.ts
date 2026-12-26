import { beforeEach, describe, expect, it, vi } from 'vitest';
import OpenAI from 'openai';

const m = vi.hoisted(() => ({ audit: vi.fn(), alert: vi.fn() }));
vi.mock('../prisma', () => ({ prisma: {} }));
vi.mock('../services/audit.service', () => ({ recordAudit: m.audit, requestOrigin: () => ({}) }));
vi.mock('../services/backup.service', () => ({ BackupService: { sendAlert: m.alert } }));

import type { Response as ExpressResponse } from 'express';
import type { AuthRequest } from '../middleware/auth';
import { AI_LIMITS, aiLimitError, budgetedFetch, requireAiQuota, resetAiUsage, runAsAiUser } from '../services/ai-budget';

const user = (id: number) => ({ user: { id, name: `U${id}`, role: 'MANAGER', branchId: null }, ip: '1.1.1.1' }) as unknown as AuthRequest;
const network = vi.fn(async () => new Response(JSON.stringify({ choices: [{ message: { content: 'ok' } }] }), { headers: { 'content-type': 'application/json' } }));
const call = (times: number) => Promise.all(Array.from({ length: times }, () => budgetedFetch('https://api.openai.com/x')));

beforeEach(() => { vi.clearAllMocks(); resetAiUsage(); vi.stubGlobal('fetch', network); });

describe('AI kunlik chegarasi', () => {
  it("xodim chegarasi tugasa so'rov OpenAI'ga ketmaydi, boshqa xodimga ta'sir qilmaydi, xabar bir marta", async () => {
    await runAsAiUser(user(1), () => call(AI_LIMITS.perUserDay + 5));
    expect(network).toHaveBeenCalledTimes(AI_LIMITS.perUserDay);
    expect(aiLimitError(user(1))).toContain('kunlik chegarangiz');
    expect(aiLimitError(user(2))).toBeNull();
    expect(m.alert).toHaveBeenCalledTimes(1);
    expect(m.audit).toHaveBeenCalledTimes(1);
  });

  it("umumiy chegara xodimga bog'lanmagan so'rovlarni ham sanaydi", async () => {
    await call(AI_LIMITS.totalDay + 1);
    expect(network).toHaveBeenCalledTimes(AI_LIMITS.totalDay);
    expect(aiLimitError(user(2))).toContain('tizimning');
  });

  it("24 soatdan keyin yana ochiladi", async () => {
    vi.useFakeTimers();
    try {
      await runAsAiUser(user(1), () => call(AI_LIMITS.perUserDay));
      vi.advanceTimersByTime(24 * 60 * 60 * 1000 + 1);
      expect(aiLimitError(user(1))).toBeNull();
    } finally { vi.useRealTimers(); }
  });

  it("haqiqiy SDK orqali: hisoblanadi, chegarada qayta urinmasdan tushunarli xato beradi", async () => {
    const client = new OpenAI({ apiKey: 'sk-test', fetch: budgetedFetch });
    const ask = () => runAsAiUser(user(1), () => client.chat.completions.create({ model: 'm', messages: [] }));
    expect((await ask()).choices[0].message.content).toBe('ok');
    await runAsAiUser(user(1), () => call(AI_LIMITS.perUserDay - 1));
    network.mockClear();
    await expect(ask()).rejects.toThrow('kunlik chegarangiz');
    expect(network).not.toHaveBeenCalled();
  });

  it("endpoint oldida 429", async () => {
    await runAsAiUser(user(1), () => call(AI_LIMITS.perUserDay));
    const res = { status: vi.fn().mockReturnThis(), json: vi.fn() };
    const next = vi.fn();
    requireAiQuota(user(1), res as unknown as ExpressResponse, next);
    expect(res.status).toHaveBeenCalledWith(429);
    expect(next).not.toHaveBeenCalled();
    requireAiQuota(user(2), res as unknown as ExpressResponse, next);
    expect(next).toHaveBeenCalledTimes(1);
  });
});
