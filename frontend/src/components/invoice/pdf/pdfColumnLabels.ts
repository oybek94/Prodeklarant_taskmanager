/**
 * Jadval sarlavhalarining HAQIQIY (chiziladigan) ruscha matni.
 *
 * `columnLabels` dagi qiymatlar to'g'ridan-to'g'ri chizilmaydi: "Сумма" ustuni
 * valyutaga qarab ("Сумма, USD"), "Цена" ustuni esa yagona o'lchov birligiga
 * qarab ("Цена/кор.") o'zgaradi. Inglizcha PDF sarlavhalarni aynan shu matnlar
 * bo'yicha oladi — shuning uchun hisob BIR joyda bo'lishi shart (aks holda
 * kalit topilmay ruscha sarlavha chiqib qolardi).
 */

/** Narx ustuni nomi: hamma qatorda birlik bitta bo'lsa u nomda yoziladi */
export const unitPriceColumnLabel = (
  items: { unit?: string }[],
  fallback: string | undefined,
  invoiceCurrency?: string,
): string => {
  if (invoiceCurrency === 'UZS') return 'Цена, UZS';
  const units = Array.from(new Set(items.map((i) => i.unit).filter(Boolean)));
  if (units.length !== 1) return fallback || 'Цена';
  // Eski invoyslarda qisqartma nuqtasiz yozilgan: "кор", "упак", "шт"
  const unit = ['кор', 'упак', 'шт'].includes(units[0]!) ? `${units[0]}.` : units[0];
  return `Цена/${unit}`;
};

export const buildEffectiveColumnLabels = (
  items: { unit?: string }[],
  columnLabels: Record<string, string>,
  totalColumnLabel: string,
  invoiceCurrency?: string,
): Record<string, string> => ({
  ...columnLabels,
  unitPrice: unitPriceColumnLabel(items, columnLabels.unitPrice, invoiceCurrency),
  total: totalColumnLabel,
  shtCount: 'шт',
});
