import { AsyncLocalStorage } from 'async_hooks';
import type { NextFunction, Response } from 'express';
import type { AuthRequest } from '../middleware/auth';
import { recordAudit, requestOrigin } from './audit.service';
import { BackupService } from './backup.service';
import { alertText } from './email-guard';

/**
 * OpenAI'ga ketadigan so'rovlar chegarasi (so'nggi 24 soat). Bitta hujjat tekshiruvi 2-3 ta so'rov,
 * yordamchiga bitta savol 5 tagacha. `total` — xodimga bog'lanmagan so'rovlar bilan birga butun tizim.
 * Bu tezkor to'siq; pul bo'yicha oxirgi chegara — OpenAI panelidagi oylik limit.
 */
export const AI_LIMITS = { perUserDay: 300, totalDay: 1000 } as const;

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const TOTAL_KEY = 0;

interface Usage { calls: number[]; alertedAt: number }
const usage = new Map<number, Usage>();
export const resetAiUsage = (): void => usage.clear();

/** So'rov kim nomidan ketayotgani: OpenAI klienti chuqur servislar ichida chaqiriladi */
const actor = new AsyncLocalStorage<AuthRequest>();
export const runAsAiUser = <T>(req: AuthRequest, fn: () => T): T => actor.run(req, fn);
export const trackAiUser = (req: AuthRequest, _res: Response, next: NextFunction): void => runAsAiUser(req, () => next());

const usageOf = (key: number): Usage => {
  const now = Date.now();
  const entry = usage.get(key) ?? { calls: [], alertedAt: 0 };
  usage.set(key, entry);
  entry.calls = entry.calls.filter((at) => now - at < DAY_MS);
  return entry;
};

/** Chegara tugagan bo'lsa — foydalanuvchiga xabar, aks holda null. Birinchi to'xtashda (soatiga bir marta) admin xabardor qilinadi */
export function aiLimitError(req: AuthRequest | undefined): string | null {
  const userId = req?.user?.id;
  const own = userId ? usageOf(userId) : null;
  const total = usageOf(TOTAL_KEY);
  const ownFull = own !== null && own.calls.length >= AI_LIMITS.perUserDay;
  if (!ownFull && total.calls.length < AI_LIMITS.totalDay) return null;

  const full = ownFull ? own : total;
  if (Date.now() - full.alertedAt > HOUR_MS) {
    full.alertedAt = Date.now();
    const scope = ownFull ? 'xodim' : 'butun tizim';
    console.warn(`[ai-budget] kunlik chegara (${scope}): ${full.calls.length}`);
    if (req && userId) {
      void recordAudit({ userId, action: 'AI_BLOCKED', entity: 'AI', payload: { ...requestOrigin(req), detail: { count: full.calls.length, scope } } });
    }
    void BackupService.sendAlert(alertText(`⛔ AI TO'XTATILDI (kunlik chegara, ${scope})`, req, [`🤖 So'nggi 24 soatda: ${full.calls.length} ta so'rov`]));
  }
  return ownFull
    ? 'AI uchun kunlik chegarangiz tugadi. Adminga murojaat qiling.'
    : 'AI uchun tizimning kunlik chegarasi tugadi. Adminga murojaat qiling.';
}

/** AI ishlatadigan endpoint'lar oldida: chegara tugagan bo'lsa ish boshlanmasdan 429 */
export const requireAiQuota = (req: AuthRequest, res: Response, next: NextFunction): void => {
  const error = aiLimitError(req);
  if (error) {
    res.status(429).json({ error });
    return;
  }
  next();
};

/**
 * OpenAI klientining `fetch` i: har bir haqiqiy so'rov (qayta urinish ham) shu yerda hisoblanadi, shuning uchun
 * yangi AI servisi qo'shilsa ham chegaradan chetda qolmaydi. 403 — SDK uni qayta urinmaydi va matnini xatoga qo'yadi.
 */
export const budgetedFetch: typeof fetch = async (input, init) => {
  const req = actor.getStore();
  const error = aiLimitError(req);
  if (error) {
    return new Response(JSON.stringify({ error: { message: error } }), { status: 403, headers: { 'content-type': 'application/json' } });
  }
  const now = Date.now();
  usageOf(TOTAL_KEY).calls.push(now);
  if (req?.user) usageOf(req.user.id).calls.push(now);
  return fetch(input, init);
};
