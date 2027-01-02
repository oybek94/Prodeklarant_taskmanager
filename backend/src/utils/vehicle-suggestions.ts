import type { Prisma } from '@prisma/client';

/** Taklif chiqishi uchun kamida shuncha raqam/lotin harfi yozilgan bo'lishi kerak (frontend bilan bir xil). */
export const VEHICLE_QUERY_MIN_CHARS = 6;
export const VEHICLE_SUGGESTION_LIMIT = 8;

/** Solishtirish kaliti: faqat raqam va lotin harflari, katta registrda. */
export const vehicleKey = (value: string): string => value.toUpperCase().replace(/[^0-9A-Z]/g, '');

/** Prisma 5 JSON filtrida `mode: 'insensitive'` yo'q — registr variantlari alohida so'raladi. */
const infoContains = (field: 'vehicleNumber' | 'trailerNumber', query: string): Prisma.InvoiceWhereInput[] =>
  [...new Set([query, query.toUpperCase(), query.toLowerCase()])].map((variant) => ({
    additionalInfo: { path: [field], string_contains: variant },
  }));

export const vehicleNumberWhere = (query: string): Prisma.InvoiceWhereInput => ({
  OR: infoContains('vehicleNumber', query),
});

/** Ro'yxat qidiruvi: avtomobil yoki pritsep raqami */
export const vehicleOrTrailerWhere = (query: string): Prisma.InvoiceWhereInput[] => [
  ...infoContains('vehicleNumber', query),
  ...infoContains('trailerNumber', query),
];

const readVehicleNumber = (additionalInfo: unknown): string => {
  if (!additionalInfo || typeof additionalInfo !== 'object' || Array.isArray(additionalInfo)) return '';
  const value = (additionalInfo as Record<string, unknown>).vehicleNumber;
  return typeof value === 'string' ? value.trim() : '';
};

/**
 * Oldingi invoyslardagi avtoraqamlardan takliflar. `rows` yangidan eskiga tartiblangan bo'lishi
 * kerak: takrorlarda oxirgi yozilishi qoladi. Boshidan mos kelganlar oldinda, keyin o'rtasidan
 * (masalan pritsep raqami) mos kelganlar.
 */
export const pickVehicleSuggestions = (rows: { additionalInfo: unknown }[], query: string): string[] => {
  const queryKey = vehicleKey(query);
  if (queryKey.length < VEHICLE_QUERY_MIN_CHARS) return [];

  const byKey = new Map<string, string>();
  for (const row of rows) {
    const value = readVehicleNumber(row.additionalInfo);
    const key = vehicleKey(value);
    // Maydon kirill harfini qabul qilmaydi — eski kirillcha yozuvlar taklif qilinmaydi
    if (!key.includes(queryKey) || /[\u0400-\u04FF]/.test(value) || byKey.has(key)) continue;
    byKey.set(key, value);
  }

  const entries = [...byKey];
  return [
    ...entries.filter(([key]) => key.startsWith(queryKey)),
    ...entries.filter(([key]) => !key.startsWith(queryKey)),
  ]
    .slice(0, VEHICLE_SUGGESTION_LIMIT)
    .map(([, value]) => value);
};
