import { Router } from 'express';
import type { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../prisma';
import { AUTH_ENTITY } from '../services/audit.service';

const PAGE_SIZE = 50;

const querySchema = z.object({
  type: z.enum(['logins', 'actions']),
  userId: z.coerce.number().int().positive().optional(),
  entity: z.string().regex(/^[A-Z_]{1,40}$/).optional(),
  before: z.coerce.number().int().positive().optional(),
});

/** Eski yozuvlarda payload JSON matn ko'rinishida saqlangan */
const readPayload = (payload: Prisma.JsonValue): unknown => {
  if (typeof payload !== 'string') return payload;
  try {
    return JSON.parse(payload);
  } catch {
    return null;
  }
};

/** Jurnalni ko'rish — faqat ADMIN (server.ts da ulangan). Tahrirlash yoki o'chirish yo'li ataylab yo'q. */
const router = Router();

router.get('/', async (req, res) => {
  const query = querySchema.safeParse(req.query);
  if (!query.success) return res.status(400).json({ error: "Noto'g'ri so'rov" });
  const { type, userId, entity, before } = query.data;
  try {
    const rows = await prisma.auditLog.findMany({
      where: {
        entity: type === 'logins' ? AUTH_ENTITY : entity ?? { not: AUTH_ENTITY },
        ...(userId && { userId }),
        ...(before && { id: { lt: before } }),
      },
      orderBy: { id: 'desc' },
      take: PAGE_SIZE + 1,
      select: { id: true, action: true, entity: true, entityId: true, payload: true, createdAt: true, user: { select: { id: true, name: true } } },
    });
    const page = rows.slice(0, PAGE_SIZE).map((row) => ({ ...row, payload: readPayload(row.payload) }));
    res.json({ rows: page, nextBefore: rows.length > PAGE_SIZE ? page[page.length - 1].id : null });
  } catch (error) {
    console.error('Error fetching audit log:', error);
    res.status(500).json({ error: 'Serverda xatolik yuz berdi' });
  }
});

// Hozir ochiq sessiyalar (qurilmalar)
router.get('/sessions', async (_req, res) => {
  try {
    const sessions = await prisma.staffSession.findMany({
      where: { revokedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { rotatedAt: 'desc' },
      take: 200,
      select: { createdAt: true, rotatedAt: true, ip: true, userAgent: true, tokenVersion: true, user: { select: { id: true, name: true, active: true, tokenVersion: true } } },
    });
    res.json(
      sessions
        .filter((s) => s.user.active && s.user.tokenVersion === s.tokenVersion)
        .map((s) => ({ user: { id: s.user.id, name: s.user.name }, openedAt: s.createdAt, lastSeenAt: s.rotatedAt, ip: s.ip, userAgent: s.userAgent })),
    );
  } catch (error) {
    console.error('Error fetching sessions:', error);
    res.status(500).json({ error: 'Serverda xatolik yuz berdi' });
  }
});

export default router;
