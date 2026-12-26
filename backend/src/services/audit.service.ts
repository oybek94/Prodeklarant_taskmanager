import type { Request } from 'express';
import type { Prisma } from '@prisma/client';
import { prisma } from '../prisma';

const MAX_USER_AGENT_LENGTH = 300;

interface AuditEntry {
  userId: number | null;
  action: string;
  entity: string;
  entityId?: number | null;
  payload?: Record<string, unknown>;
}

/** Jurnalga yozadi. Hech qachon xato tashlamaydi: jurnal nosozligi asosiy ishni to'xtatmasin. */
export async function recordAudit({ userId, action, entity, entityId = null, payload = {} }: AuditEntry): Promise<void> {
  try {
    await prisma.auditLog.create({
      // JSON orqali: undefined, Date va Decimal qiymatlar bazaga yoziladigan ko'rinishga keladi
      data: { userId, action, entity, entityId, payload: JSON.parse(JSON.stringify(payload)) as Prisma.InputJsonObject },
    });
  } catch (error) {
    console.error('Audit log error:', error instanceof Error ? error.message : error);
  }
}

export const requestOrigin = (req: Request): { ip: string | null; userAgent: string | null } => ({
  ip: req.ip ?? null,
  userAgent: req.get('user-agent')?.slice(0, MAX_USER_AGENT_LENGTH) ?? null,
});

export const AUTH_ENTITY = 'AUTH';
export type AuthEvent = 'LOGIN' | 'LOGIN_DENIED' | 'LOGOUT';

/** Kirish/chiqish hodisasi: vaqt, IP va qurilma bilan */
export const recordAuthEvent = (req: Request, action: AuthEvent, userId: number | null, detail: Record<string, unknown> = {}): Promise<void> =>
  recordAudit({ userId, action, entity: AUTH_ENTITY, entityId: userId, payload: { ...requestOrigin(req), ...detail } });
