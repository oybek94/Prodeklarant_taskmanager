interface EmailSubjectInput {
  /** Task sarlavhasi — invoys ma'lumotlari yetarli bo'lmasa zaxira sifatida */
  taskTitle?: string | null;
  invoiceNumber?: string | null;
  /** Invoys `additionalInfo` (Дополнительная информация) JSON'i */
  additionalInfo?: unknown;
  /** Mijoz talabi: mavzuga faqat invoys raqami yoziladi */
  invoiceNumberOnly?: boolean;
}

const readText = (info: unknown, key: string): string => {
  if (!info || typeof info !== 'object') return '';
  const value = (info as Record<string, unknown>)[key];
  return typeof value === 'string' ? value.trim() : '';
};

/** Avtomobil + pritsep: `50328MBA/509685AA`. Pritsep vehicleNumber ichida bo'lsa qayta qo'shilmaydi. */
const readVehicle = (info: unknown): string => {
  const vehicle = readText(info, 'vehicleNumber');
  const trailer = readText(info, 'trailerNumber');
  if (!vehicle || !trailer || vehicle.includes(trailer)) return vehicle;
  return `${vehicle}/${trailer}`;
};

/**
 * Hujjatlarni email orqali yuborish mavzusi:
 *  - «Номер заказа» to'ldirilgan:   `{Номер заказа}_{Инвойс №}_{Номер автотранспорта/прицеп}`
 *  - «Номер заказа» to'ldirilmagan: `Инвойс {Инвойс №} | АВТО {Номер автотранспорта/прицеп}`
 * Mijozda `emailSubjectInvoiceOnly` yoqilgan bo'lsa: faqat `{Инвойс №}` (masalan `DZA-123`).
 * Invoys raqami yoki avtomobil raqami yo'q bo'lsa task sarlavhasi qaytariladi.
 */
export const buildEmailSubject = ({ taskTitle, invoiceNumber, additionalInfo, invoiceNumberOnly }: EmailSubjectInput): string => {
  const fallback = taskTitle?.trim() ?? '';
  const invoice = invoiceNumber?.trim() ?? '';
  if (invoiceNumberOnly && invoice) return invoice;
  const plate = readVehicle(additionalInfo);
  if (!invoice || !plate) return fallback;

  const orderNumber = readText(additionalInfo, 'orderNumber');
  return orderNumber
    ? `${orderNumber}_${invoice}_${plate}`
    : `Инвойс ${invoice} | АВТО ${plate}`;
};
