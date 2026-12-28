import { z } from 'zod';
import { Prisma } from '@prisma/client';
import { tashkentDayRange } from '../utils/tashkent-time';

/**
 * GET /transactions query'si: tekshiruv + Prisma where/sahifalash.
 * Alohida sof modul — DB'siz testlanadi.
 */

const emptyToUndefined = (v: unknown) => (typeof v === 'string' && v.trim() === '' ? undefined : v);
const optional = <T extends z.ZodTypeAny>(schema: T) => z.preprocess(emptyToUndefined, schema.optional());
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Sana YYYY-MM-DD formatida bo\'lishi kerak');

const listQuerySchema = z.object({
  page: optional(z.coerce.number().int().min(1)),
  limit: optional(z.coerce.number().int().min(1).max(100)),
  type: optional(z.enum(['INCOME', 'EXPENSE', 'SALARY'])),
  paymentMethod: optional(z.enum(['CASH', 'CARD'])),
  clientId: optional(z.coerce.number().int().positive()),
  workerId: optional(z.coerce.number().int().positive()),
  startDate: optional(isoDate),
  endDate: optional(isoDate),
  search: optional(z.string().trim().max(200)),
});

/** Bir kundagi yozuvlarning sanasi bir xil: tartibni id belgilaydi, aks holda yozuv sahifalar orasida takrorlanadi yoki tushib qoladi */
export const TRANSACTION_ORDER: Prisma.TransactionOrderByWithRelationInput[] = [{ date: 'desc' }, { id: 'desc' }];

export type TransactionListArgs =
  | { ok: true; page: number; take: number; skip: number; where: Prisma.TransactionWhereInput }
  | { ok: false; error: string };

export function buildTransactionListArgs(query: unknown, user: { id: number; role: string }): TransactionListArgs {
  const parsed = listQuerySchema.safeParse(query ?? {});
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') };
  }
  const q = parsed.data;
  const isAdmin = user.role === 'ADMIN';
  const where: Prisma.TransactionWhereInput = {};

  if (q.type) where.type = q.type;
  if (q.paymentMethod) where.paymentMethod = q.paymentMethod;
  if (isAdmin && q.clientId) where.clientId = q.clientId;
  if (isAdmin && q.workerId) where.workerId = q.workerId;
  if (!isAdmin) where.workerId = user.id; // xodim faqat o'zini ko'radi

  const range = tashkentDayRange(q.startDate, q.endDate);
  if (range) where.date = range;
  if (q.search) {
    const contains = { contains: q.search, mode: 'insensitive' as const };
    where.OR = [{ comment: contains }, { expenseCategory: contains }, { client: { name: contains } }, { worker: { name: contains } }];
  }

  const page = q.page ?? 1;
  const take = q.limit ?? 15;
  return { ok: true, page, take, skip: (page - 1) * take, where };
}
