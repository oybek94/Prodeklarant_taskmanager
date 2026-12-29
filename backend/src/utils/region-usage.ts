import type { Prisma, RegionCode } from '@prisma/client';

const field = (info: Prisma.JsonValue, key: string): string =>
  info && typeof info === 'object' && !Array.isArray(info) ? String(info[key] ?? '').trim() : '';

/**
 * Tumanlarni invoyslarda ko'p tanlanganidan boshlab tartiblaydi; soni teng bo'lsa kelgan tartib (alifbo) qoladi.
 * Invoysda tumanning o'zi emas, nusxasi (nomi va kodi) turadi: tuman keyin tuzatilgan bo'lsa, kodi yoki nomidan topiladi.
 */
export const sortRegionsByUsage = (regions: RegionCode[], infos: Prisma.JsonValue[]): RegionCode[] => {
  const counts = new Map<number, number>();
  for (const info of infos) {
    const name = field(info, 'fssRegionName');
    const code = field(info, 'fssRegionInternalCode');
    if (!name && !code) continue;
    const sameCode = regions.filter((r) => r.internalCode.trim() === code);
    const region = sameCode.find((r) => r.name.trim() === name) ?? sameCode[0] ?? regions.find((r) => r.name.trim() === name);
    if (region) counts.set(region.id, (counts.get(region.id) ?? 0) + 1);
  }
  return [...regions].sort((a, b) => (counts.get(b.id) ?? 0) - (counts.get(a.id) ?? 0));
};
