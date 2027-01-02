import { prisma } from '../prisma';
import { socketEmitter, type LabelledInvoice } from './socketEmitter';

interface Actor {
  id: number;
  name: string;
}

/**
 * Xabarda qaysi invoys ekani ko'rinsin ("№136, Alfa"). Yorliq majburiy emas: topilmasa yoki baza
 * javob bermasa xabarning o'zi baribir yuboriladi.
 */
export async function findInvoiceLabel(taskId: number): Promise<LabelledInvoice | null> {
  try {
    return await prisma.invoice.findUnique({
      where: { taskId },
      select: { branchId: true, invoiceNumber: true, client: { select: { name: true } } },
    });
  } catch (error) {
    console.error('Xabar uchun invoys raqami topilmadi:', error);
    return null;
  }
}

export function broadcastInvoiceDeleted(invoice: LabelledInvoice & { id: number; taskId: number }, actor: Actor): void {
  socketEmitter.broadcastInvoice(invoice, 'invoice:deleted', {
    invoiceId: invoice.id,
    taskId: invoice.taskId,
    deletedBy: actor.name,
    actorId: actor.id,
  });
}
