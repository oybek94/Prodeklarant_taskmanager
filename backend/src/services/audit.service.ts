import type { Request } from 'express';
import type { Prisma } from '@prisma/client';
import { prisma } from '../prisma';
import { storableJson } from '../utils/storable-json';

const MAX_USER_AGENT_LENGTH = 300;

interface AuditEntry {
  userId: number | null;
  action: string;
  entity: string;
  entityId?: number | null;
  payload?: Record<string, unknown>;
}

const logFailure = (error: unknown): void => console.error('Audit log error:', error instanceof Error ? error.message : error);

/**
 * Jurnalga yozadi. Hech qachon xato tashlamaydi: jurnal nosozligi asosiy ishni to'xtatmasin.
 * Tafsilot yozilmay qolsa ham hodisaning o'zi (kim, nima) qisqa yozuv bilan qoladi.
 */
export async function recordAudit({ userId, action, entity, entityId = null, payload = {} }: AuditEntry): Promise<void> {
  const event = { userId, action, entity, entityId };
  try {
    await prisma.auditLog.create({ data: { ...event, payload: storableJson(payload) as Prisma.InputJsonObject } });
  } catch (error) {
    logFailure(error);
    try {
      const { method, ip } = payload;
      await prisma.auditLog.create({
        data: { ...event, payload: storableJson({ method, ip, detailLost: true }) as Prisma.InputJsonObject },
      });
    } catch (fallbackError) {
      logFailure(fallbackError);
    }
  }
}

export const requestOrigin = (req: Request): { ip: string | null; userAgent: string | null } => ({
  ip: req.ip ?? null,
  userAgent: req.get('user-agent')?.slice(0, MAX_USER_AGENT_LENGTH) ?? null,
});

/** Ko'p qatorli hisobot (Excel) olinishi: o'qish bo'lsa ham ma'lumot tizimdan chiqib ketadi */
export const recordExport = (req: Request & { user?: { id: number } }, entity: string, rows: number): Promise<void> =>
  recordAudit({ userId: req.user?.id ?? null, action: 'EXPORT', entity, payload: { ...requestOrigin(req), detail: { rows } } });

export const AUTH_ENTITY = 'AUTH';
export type AuthEvent = 'LOGIN' | 'LOGIN_DENIED' | 'LOGOUT';

/** Kirish/chiqish hodisasi: vaqt, IP va qurilma bilan */
export const recordAuthEvent = (req: Request, action: AuthEvent, userId: number | null, detail: Record<string, unknown> = {}): Promise<void> =>
  recordAudit({ userId, action, entity: AUTH_ENTITY, entityId: userId, payload: { ...requestOrigin(req), ...detail } });
