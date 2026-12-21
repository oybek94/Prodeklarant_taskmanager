import { getVehiclePlate } from '../invoice/invoiceUtils';

interface EmailSubjectInput {
  /** Task sarlavhasi — invoys ma'lumotlari yetarli bo'lmasa zaxira sifatida */
  taskTitle?: string | null;
  invoiceNumber?: string | null;
  /** Invoys `additionalInfo` (Дополнительная информация) JSON'i */
  additionalInfo?: unknown;
}

const readText = (info: unknown, key: string): string => {
  if (!info || typeof info !== 'object') return '';
  const value = (info as Record<string, unknown>)[key];
  return typeof value === 'string' ? value.trim() : '';
};

/**
 * Hujjatlarni email orqali yuborish mavzusi:
 *  - «Номер заказа» to'ldirilgan:   `{Номер заказа}_{Инвойс №}_{Номер автотранспорта}`
 *  - «Номер заказа» to'ldirilmagan: `Инвойс {Инвойс №} АВТО {Номер автотранспорта}`
 * Invoys raqami yoki avtomobil raqami yo'q bo'lsa task sarlavhasi qaytariladi.
 */
export const buildEmailSubject = ({ taskTitle, invoiceNumber, additionalInfo }: EmailSubjectInput): string => {
  const fallback = taskTitle?.trim() ?? '';
  const invoice = invoiceNumber?.trim() ?? '';
  const plate = getVehiclePlate(readText(additionalInfo, 'vehicleNumber'));
  if (!invoice || !plate) return fallback;

  const orderNumber = readText(additionalInfo, 'orderNumber');
  return orderNumber
    ? `${orderNumber}_${invoice}_${plate}`
    : `Инвойс ${invoice} АВТО ${plate}`;
};
