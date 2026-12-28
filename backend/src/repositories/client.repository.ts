import { Prisma, Client } from '@prisma/client';
import { prisma } from '../prisma';
import { debtTaskSelect, debtPaymentSelect } from '../services/client-debt';

export interface ClientFilters {
  search?: string;
  dateFrom?: string;
  dateTo?: string;
  assignedUserId?: string;
}

type ClientOrder = Prisma.ClientOrderByWithRelationInput[];
/** id — bir xil qiymatli mijozlar sahifadan sahifaga sakrab yurmasligi uchun */
const NEWEST_FIRST: ClientOrder = [{ createdAt: 'desc' }, { id: 'desc' }];

export class ClientRepository {
  async findManyWithRelations(filters: ClientFilters, skip?: number, take?: number, orderBy: ClientOrder = NEWEST_FIRST) {
    const where = this.buildWhereClause(filters);

    const baseQuery = {
      where,
      include: {
        assignedUser: {
          select: { id: true, name: true },
        },
        tasks: {
          select: {
            id: true,
            ...debtTaskSelect,
          },
        },
        transactions: {
          where: { type: 'INCOME' as const },
          select: debtPaymentSelect,
        },
      },
      orderBy,
    };

    if (skip !== undefined && take !== undefined) {
      return prisma.client.findMany({ ...baseQuery, skip, take });
    }

    return prisma.client.findMany(baseQuery);
  }

  async count(filters: ClientFilters): Promise<number> {
    const where = this.buildWhereClause(filters);
    return prisma.client.count({ where });
  }

  private buildWhereClause(filters: ClientFilters) {
    const where: Prisma.ClientWhereInput = {};
    if (filters.search) {
      where.OR = [
        { name: { contains: String(filters.search), mode: 'insensitive' } },
        { phone: { contains: String(filters.search), mode: 'insensitive' } },
        { inn: { contains: String(filters.search), mode: 'insensitive' } },
      ];
    }

    if (filters.dateFrom || filters.dateTo) {
      const createdAt: Prisma.DateTimeFilter = {};
      if (filters.dateFrom) createdAt.gte = new Date(String(filters.dateFrom));
      if (filters.dateTo) {
        const toDate = new Date(String(filters.dateTo));
        toDate.setHours(23, 59, 59, 999);
        createdAt.lte = toDate;
      }
      where.createdAt = createdAt;
    }

    if (filters.assignedUserId === 'none') {
      where.assignedUserId = null;
    } else if (filters.assignedUserId) {
      const id = Number(filters.assignedUserId);
      if (Number.isFinite(id)) where.assignedUserId = id;
    }

    return where;
  }

  async findByIdWithRelations(id: number) {
    return prisma.client.findUnique({
      where: { id },
      include: {
        assignedUser: {
          select: { id: true, name: true },
        },
        tasks: {
          select: {
            id: true,
            title: true,
            status: true,
            createdAt: true,
            branch: { select: { id: true, name: true } },
            ...debtTaskSelect,
          },
          orderBy: { createdAt: 'desc' },
        },
        transactions: {
          where: { type: 'INCOME' as const },
          select: { id: true, comment: true, paymentMethod: true, ...debtPaymentSelect },
          orderBy: { date: 'desc' },
        },
      },
    });
  }
}
