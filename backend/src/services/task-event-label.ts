import { prisma } from '../prisma';

export interface InvoiceLabel {
  invoiceNumber?: string;
  clientName?: string;
}

/**
 * Xabarda qaysi invoys ekani ko'rinsin ("№136, Alfa"). Bu faqat yorliq: topilmasa yoki baza
 * javob bermasa xabarning o'zi baribir yuboriladi.
 */
export async function invoiceLabel(taskId: number): Promise<InvoiceLabel> {
  try {
    const invoice = await prisma.invoice.findUnique({
      where: { taskId },
      select: { invoiceNumber: true, client: { select: { name: true } } },
    });
    return invoice ? { invoiceNumber: invoice.invoiceNumber, clientName: invoice.client?.name } : {};
  } catch (error) {
    console.error('Xabar uchun invoys raqami topilmadi:', error);
    return {};
  }
}
