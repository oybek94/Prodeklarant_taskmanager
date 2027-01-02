import { useState, useCallback, useEffect, useRef } from 'react';
import type { InvoiceItem, SpecRow } from '../types';
import { createDefaultItem } from '../types';
import { formatNumber, round2 } from '../invoiceUtils';
import { dismissNetClearedToast, dismissNetClearedToasts, showNetClearedToast, showRowRemovedToast } from '../rowRemovedToast';

/** Hali hech narsa yozilmagan qator: o'chirilganda yo'qoladigan narsa yo'q */
const isBlankItem = (item: InvoiceItem): boolean =>
  !item.name?.trim() && !item.tnvedCode && !item.packagesCount && !item.grossWeight && !item.netWeight && !item.unitPrice
  && !Object.values(item.customFields ?? {}).some(Boolean);

/** Qator faktura qiymati — matematik qoida bo'yicha 2 kasrgacha yaxlitlanadi */
export function calculateTotalPrice(item: InvoiceItem): number {
  const unitPrice = item.unitPrice ?? 0;
  if (item.unit === 'шт' || item.unit === 'шт.') {
    return round2((Number(item.customFields?.shtCount) || 0) * unitPrice);
  } else if (item.unit === 'кор' || item.unit === 'кор.' || item.unit === 'упак' || item.unit === 'упак.') {
    return round2((item.packagesCount ?? 0) * unitPrice);
  } else {
    return round2((item.netWeight ?? 0) * unitPrice);
  }
}

/**
 * Tovar nomi bo'yicha TNVED kodi va shartnoma narxini aniqlaydi.
 *
 * Nom ro'yxatdagi variant bilan aynan mos kelganda (registrga sezgir emas)
 * Код ТН ВЭД avtomatik to'ladi — nom qo'lda yozilganda ham, matndan
 * import qilinganda ham bir xil qoida ishlashi uchun sof funksiya.
 *
 * Ustuvorlik: 1) Sozlamalar → TNVED ro'yxatidagi JORIY global kod (mavsumga qarab
 * shu yerda yangilansa, hamma joyda darhol qo'llanadi) 2) shartnoma spetsifikatsiyasi
 * (narx va, global topilmasa, fallback kod) 3) shu shartnomada avval ishlatilgan
 * mahsulotlarning tarixiy kodi (oxirgi variant — global bilan zid bo'lsa yutqazadi).
 */
export function resolveProductDefaults(
  name: string,
  invoiceProductOptions: Array<{ name: string; code: string }>,
  selectedContractSpec: SpecRow[],
  globalTnvedProducts: Array<{ name: string; code: string }> = []
): { tnvedCode?: string; unitPrice?: number } {
  const nameTrim = name.trim();
  if (!nameTrim) return {};
  const nameLower = nameTrim.toLowerCase();
  const result: { tnvedCode?: string; unitPrice?: number } = {};

  // 1-qadam: Sozlamalar → TNVED ro'yxatidagi joriy global kod — har doim ustuvor
  const globalMatch = globalTnvedProducts.find((p) => p.name.trim().toLowerCase() === nameLower);
  if (globalMatch?.code) result.tnvedCode = globalMatch.code;

  // 2-qadam: Shartnoma spetsifikatsiyasidan qidirish (narx va, global topilmasa, fallback TNVED)
  const specRow = selectedContractSpec.find(
    (r) => (r.productName || '').trim().toLowerCase() === nameLower
  );
  if (specRow) {
    if (!result.tnvedCode && specRow.tnvedCode?.trim()) {
      result.tnvedCode = specRow.tnvedCode.trim();
    }
    if (specRow.unitPrice != null) result.unitPrice = Number(specRow.unitPrice);
  }

  // 3-qadam: qolgan variantlar (masalan, shu shartnomada eng ko'p ishlatilgan
  // mahsulotning tarixiy kodi) — faqat yuqoridagi ikkalasida ham topilmasa
  if (!result.tnvedCode) {
    const fallbackMatch = invoiceProductOptions.find((p) => p.name.trim().toLowerCase() === nameLower);
    if (fallbackMatch?.code) result.tnvedCode = fallbackMatch.code;
  }

  return result;
}

// "=N" formulali qatorlar uchun: changedIndex qatori o'zgarganda boshqa qatorlarni qayta hisoblash
function recalcEqualFormulaRows(items: InvoiceItem[], changedIndex: number): void {
  for (let i = 0; i < items.length; i++) {
    if (i === changedIndex) continue;
    const f = items[i].grossWeightFormula?.trim();
    if (!f?.startsWith('=')) continue;
    const total = parseFloat(f.slice(1).trim().replace(',', '.'));
    if (Number.isNaN(total)) continue;
    const sumOthers = items.reduce((acc, row, j) => j !== i ? acc + (row.grossWeight ?? 0) : acc, 0);
    const gross = Math.round(total - sumOthers);
    items[i] = { ...items[i], grossWeight: gross };
    const pkgF = items[i].packagesCountFormula?.trim();
    if (pkgF?.startsWith('/')) {
      const d = parseFloat(pkgF.slice(1).replace(',', '.'));
      if (!Number.isNaN(d) && d !== 0) items[i].packagesCount = Math.round(gross / d);
    }
    const netF = items[i].netWeightFormula?.trim();
    if (netF?.startsWith('*')) {
      const m = parseFloat(netF.slice(1).replace(',', '.'));
      if (!Number.isNaN(m)) items[i].netWeight = Math.round(gross - m * (items[i].packagesCount ?? 0));
    }
    items[i].totalPrice = calculateTotalPrice(items[i]);
  }
}

interface TareRule { packageType: string; tareWeight: number }

interface UseInvoiceItemsParams {
  selectedContractSpec: SpecRow[];
  invoiceProductOptions: Array<{ name: string; code: string }>;
  /** Sozlamalar → TNVED ro'yxatidagi joriy global kodlar (mavsumiy yangilanish shu yerdan) */
  globalTnvedProducts?: Array<{ name: string; code: string }>;
  tareRules?: TareRule[];
}

function applyRulesToItem(item: InvoiceItem, tareRules?: TareRule[]): InvoiceItem {
  if (!tareRules?.length) return item;
  const rule = tareRules.find(r => r.packageType === item.packageType);
  if (rule) {
    const formula = item.netWeightFormula?.trim();
    if (!formula || formula === `*${rule.tareWeight}`) {
      const newItem = { ...item };
      newItem.netWeightFormula = `*${rule.tareWeight}`;
      const gross = newItem.grossWeight ?? 0;
      const pkgCount = newItem.packagesCount ?? 0;
      newItem.netWeight = Math.round(Number(gross) - rule.tareWeight * Number(pkgCount));
      newItem.totalPrice = calculateTotalPrice(newItem);
      return newItem;
    }
  }
  return item;
}

/** Bitta katak o'zgargandagi yangi ro'yxat: unga bog'liq qadoq soni, netto va jami ham qayta hisoblanadi */
function changeItem(items: InvoiceItem[], index: number, field: keyof InvoiceItem, value: string | number | undefined, tareRules?: TareRule[]): InvoiceItem[] {
  const newItems = [...items];
  const changed = newItems[index][field] !== value;
  newItems[index] = { ...newItems[index], [field]: value };

  // Foydalanuvchi nettoni qo'lda o'zgartirganda formulani tozalash
  if (field === 'netWeight') {
    newItems[index].netWeightFormula = undefined;
  }

  // Foydalanuvchi Кол-во упаковки ni qo'lda o'zgartirganda formulani tozalash
  if (field === 'packagesCount') {
    newItems[index].packagesCountFormula = undefined;
  }

  // Foydalanuvchi Bruttoni qo'lda (plain raqam) o'zgartirganda '=N' formulani tozalash
  if (field === 'grossWeight') {
    newItems[index].grossWeightFormula = undefined;
  }

  // Brutto o'zgarganda: avval Кол-во упаковки formulasi (/N) bo'yicha qayta hisoblash (yaxlitlangan)
  if (field === 'grossWeight') {
    const pkgFormula = newItems[index].packagesCountFormula?.trim();
    if (pkgFormula?.startsWith('/')) {
      const divisor = parseFloat(pkgFormula.slice(1).trim().replace(',', '.'));
      if (!Number.isNaN(divisor) && divisor !== 0) {
        newItems[index].packagesCount = Math.round(Number(value ?? 0) / divisor);
      }
    }
  }

  // Brutto yoki Кол-во упаковки o'zgarganda: agar netto formulasi bor bo'lsa, formula bo'yicha yangilash; yo'q bo'lsa nettoni tozalash
  if (changed && (field === 'grossWeight' || field === 'packagesCount')) {
    const formula = newItems[index].netWeightFormula?.trim();
    if (formula?.startsWith('*')) {
      const mult = parseFloat(formula.slice(1).trim().replace(',', '.'));
      if (!Number.isNaN(mult)) {
        const gross = newItems[index].grossWeight ?? 0;
        const pkgCount = newItems[index].packagesCount ?? 0;
        newItems[index].netWeight = Math.round(Number(gross) - mult * Number(pkgCount));
      } else {
        newItems[index].netWeight = undefined;
      }
    } else {
      newItems[index].netWeight = undefined;
    }
  }

  if (field === 'grossWeight' || field === 'packagesCount' || field === 'packageType') {
    newItems[index] = applyRulesToItem(newItems[index], tareRules);
  }

  // Total price ni hisoblash: Нетто * Цена за ед.изм. yoki sht * Цена yoki кор * Цена
  if (field === 'netWeight' || field === 'unitPrice' || field === 'grossWeight' || field === 'packagesCount' || field === 'packageType' || field === 'unit') {
    newItems[index].totalPrice = calculateTotalPrice(newItems[index]);
  }

  // Brutto o'zgarganda: '=N' formulali boshqa qatorlarni qayta hisoblash
  if (field === 'grossWeight') {
    recalcEqualFormulaRows(newItems, index);
  }

  return newItems;
}

export function useInvoiceItems({ selectedContractSpec, invoiceProductOptions, globalTnvedProducts = [], tareRules }: UseInvoiceItemsParams) {
  const [items, setItems] = useState<InvoiceItem[]>([createDefaultItem()]);
  const [editingGrossWeight, setEditingGrossWeight] = useState<{ index: number; value: string } | null>(null);
  const [editingNetWeight, setEditingNetWeight] = useState<{ index: number; value: string } | null>(null);
  const [editingPackagesCount, setEditingPackagesCount] = useState<{ index: number; value: string } | null>(null);

  // removeItem va handleItemChange har harfda yangilanmasin: aks holda jadvalning hamma qatori qayta chiziladi
  const latestItems = useRef(items);
  useEffect(() => { latestItems.current = items; }, [items]);

  const handleItemChange = useCallback((index: number, field: keyof InvoiceItem, value: string | number | undefined) => {
    if (field === 'grossWeight') setEditingPackagesCount((p) => (p?.index === index ? null : p));
    if (field === 'grossWeight' || field === 'packagesCount') {
      setEditingNetWeight((p) => (p?.index === index ? null : p));
      const net = latestItems.current[index]?.netWeight;
      if (net && !changeItem(latestItems.current, index, field, value, tareRules)[index].netWeight) {
        const reason = field === 'grossWeight' ? "brutto o'zgardi" : "qadoq soni o'zgardi";
        showNetClearedToast(index, `${index + 1}-qator: netto (${formatNumber(net)}) o'chirildi, chunki ${reason}`, () =>
          setItems((prev) => (prev[index] && !prev[index].netWeight ? changeItem(prev, index, 'netWeight', net, tareRules) : prev)));
      }
    }
    if (field === 'netWeight') dismissNetClearedToast(index);
    setItems((prev) => changeItem(prev, index, field, value, tareRules));
  }, [tareRules]);

  const handleNameChange = useCallback((index: number, value: string) => {
    setItems((prev) => {
      const newItems = [...prev];
      newItems[index] = { ...newItems[index], name: value };

      const defaults = resolveProductDefaults(value, invoiceProductOptions, selectedContractSpec, globalTnvedProducts);
      if (defaults.tnvedCode) newItems[index].tnvedCode = defaults.tnvedCode;
      if (defaults.unitPrice != null) {
        newItems[index].unitPrice = defaults.unitPrice;
        newItems[index].totalPrice = calculateTotalPrice(newItems[index]);
      }

      return newItems;
    });
  }, [selectedContractSpec, invoiceProductOptions, globalTnvedProducts]);

  const handleNameEnChange = useCallback((index: number, value: string) => {
    handleItemChange(index, 'nameEn', value);
  }, [handleItemChange]);

  const handleGrossWeightChange = useCallback((index: number, value: string) => {
    // Yozish paytida xom matnni saqlab turamiz (5, yoki 5,0 kabi oraliq holatlar uchun)
    setEditingGrossWeight({ index, value });
  }, []);

  const applyGrossWeightFormula = useCallback((index: number) => {
    if (editingGrossWeight?.index !== index) return;
    const v = editingGrossWeight.value.trim();
    if (v === '') {
      handleItemChange(index, 'grossWeight', undefined);
      setEditingGrossWeight(null);
      return;
    }
    if (v.startsWith('*')) {
      const multiplier = parseFloat(v.slice(1).trim().replace(',', '.'));
      if (Number.isNaN(multiplier)) {
        setEditingGrossWeight(null);
        return;
      }
      setItems((prev) => {
        const pkgCount = prev[index]?.packagesCount ?? 0;
        const result = Math.round(pkgCount * multiplier);
        const next = [...prev];
        next[index] = { ...next[index], grossWeight: result, grossWeightFormula: undefined };
        next[index] = applyRulesToItem(next[index], tareRules);
        next[index].totalPrice = calculateTotalPrice(next[index]);
        recalcEqualFormulaRows(next, index);
        return next;
      });
      setEditingGrossWeight(null);
      return;
    }
    if (v.startsWith('=')) {
      const total = parseFloat(v.slice(1).trim().replace(',', '.'));
      if (Number.isNaN(total)) {
        setEditingGrossWeight(null);
        return;
      }
      setItems((prev) => {
        const next = [...prev];
        const sumOthers = next.reduce((acc, item, j) => j !== index ? acc + (item.grossWeight ?? 0) : acc, 0);
        const gross = Math.round(total - sumOthers);
        next[index] = { ...next[index], grossWeight: gross, grossWeightFormula: v };
        // Cascade: Кол-во упаковки formulasi
        const pkgF = next[index].packagesCountFormula?.trim();
        if (pkgF?.startsWith('/')) {
          const d = parseFloat(pkgF.slice(1).replace(',', '.'));
          if (!Number.isNaN(d) && d !== 0) next[index].packagesCount = Math.round(gross / d);
        }
        // Cascade: Нетто formulasi
        const netF = next[index].netWeightFormula?.trim();
        if (netF?.startsWith('*')) {
          const m = parseFloat(netF.slice(1).replace(',', '.'));
          if (!Number.isNaN(m)) next[index].netWeight = Math.round(gross - m * (next[index].packagesCount ?? 0));
        }
        next[index] = applyRulesToItem(next[index], tareRules);
        next[index].totalPrice = calculateTotalPrice(next[index]);
        return next;
      });
      setEditingGrossWeight(null);
      return;
    }
    // Oddiy raqam — kasrli yoki butun
    const num = parseFloat(v.replace(',', '.'));
    handleItemChange(index, 'grossWeight', Number.isNaN(num) ? undefined : num);
    setEditingGrossWeight(null);
  }, [editingGrossWeight, handleItemChange, setItems, tareRules]);

  const getGrossWeightDisplayValue = useCallback((index: number, item: InvoiceItem) => {
    if (editingGrossWeight?.index === index) return editingGrossWeight.value;
    return item.grossWeight !== undefined && item.grossWeight !== null ? String(item.grossWeight) : '';
  }, [editingGrossWeight]);

  const handleNetWeightChange = useCallback((index: number, value: string) => {
    // Yozish paytida xom matnni saqlab turamiz (5, yoki 5,0 kabi oraliq holatlar uchun)
    setEditingNetWeight({ index, value });
  }, []);

  const applyNetWeightFormula = useCallback((index: number) => {
    if (editingNetWeight?.index !== index) return;
    const v = editingNetWeight.value.trim();
    if (v === '') {
      handleItemChange(index, 'netWeight', undefined);
      setEditingNetWeight(null);
      return;
    }
    if (v.startsWith('*')) {
      const multiplier = parseFloat(v.slice(1).trim().replace(',', '.'));
      if (Number.isNaN(multiplier)) {
        setEditingNetWeight(null);
        return;
      }
      dismissNetClearedToast(index);
      setItems((prev) => {
        const grossWeight = prev[index]?.grossWeight ?? 0;
        const pkgCount = prev[index]?.packagesCount ?? 0;
        const result = Math.round(grossWeight - multiplier * pkgCount);
        const next = [...prev];
        next[index] = {
          ...next[index],
          netWeight: result,
          netWeightFormula: v,
        };
        next[index].totalPrice = calculateTotalPrice(next[index]);
        return next;
      });
      setEditingNetWeight(null);
      return;
    }
    // Oddiy raqam — kasrli yoki butun
    const num = parseFloat(v.replace(',', '.'));
    handleItemChange(index, 'netWeight', Number.isNaN(num) ? undefined : num);
    setEditingNetWeight(null);
  }, [editingNetWeight, handleItemChange, setItems]);

  const getNetWeightDisplayValue = useCallback((index: number, item: InvoiceItem) => {
    if (editingNetWeight?.index === index) return editingNetWeight.value;
    return item.netWeight !== undefined && item.netWeight !== null ? String(item.netWeight) : '';
  }, [editingNetWeight]);

  const applyMassNetWeightFormula = useCallback((packageType: string, tareWeight: number) => {
    dismissNetClearedToasts();
    setItems((prev) => {
      return prev.map((item) => {
        if (item.packageType === packageType) {
          const grossWeight = item.grossWeight ?? 0;
          const pkgCount = item.packagesCount ?? 0;
          const result = Math.round(grossWeight - tareWeight * pkgCount);
          const newItem = {
            ...item,
            netWeight: result,
            netWeightFormula: `*${tareWeight}`,
          };
          newItem.totalPrice = calculateTotalPrice(newItem);
          return newItem;
        }
        return item;
      });
    });
  }, [setItems]);

  const handlePackagesCountChange = useCallback((index: number, value: string) => {
    setEditingPackagesCount({ index, value });
  }, []);

  const applyPackagesCountFormula = useCallback((index: number) => {
    if (editingPackagesCount?.index !== index) return;
    const v = editingPackagesCount.value.trim();
    if (v === '') {
      handleItemChange(index, 'packagesCount', undefined);
      setEditingPackagesCount(null);
      return;
    }
    if (v.startsWith('/')) {
      const divisor = parseFloat(v.slice(1).trim().replace(',', '.'));
      if (Number.isNaN(divisor) || divisor === 0) {
        setEditingPackagesCount(null);
        return;
      }
      setItems((prev) => {
        const grossWeight = prev[index]?.grossWeight ?? 0;
        const result = Math.round(grossWeight / divisor);
        const next = [...prev];
        next[index] = { ...next[index], packagesCount: result, packagesCountFormula: v };
        // Кол-во упаковки o'zgardi: netto formulasi (*M) bo'lsa qayta hisoblash
        const netFormula = next[index].netWeightFormula?.trim();
        if (netFormula?.startsWith('*')) {
          const mult = parseFloat(netFormula.slice(1).trim().replace(',', '.'));
          if (!Number.isNaN(mult)) {
            next[index].netWeight = Math.round(grossWeight - mult * result);
          }
        }
        next[index] = applyRulesToItem(next[index], tareRules);
        next[index].totalPrice = calculateTotalPrice(next[index]);
        return next;
      });
      setEditingPackagesCount(null);
      return;
    }
    const num = parseFloat(v.replace(',', '.'));
    handleItemChange(index, 'packagesCount', Number.isNaN(num) ? undefined : num);
    setEditingPackagesCount(null);
  }, [editingPackagesCount, handleItemChange, setItems, tareRules]);

  const getPackagesCountDisplayValue = useCallback((index: number, item: InvoiceItem) => {
    if (editingPackagesCount?.index === index) return editingPackagesCount.value;
    return item.packagesCount !== undefined && item.packagesCount !== null ? String(item.packagesCount) : '';
  }, [editingPackagesCount]);

  const addItem = useCallback(() => {
    setItems((prev) => [
      ...prev,
      { ...createDefaultItem(), tnvedCode: '', pluCode: '', packageType: '', grossWeight: undefined, netWeight: undefined },
    ]);
  }, []);

  const removeItem = useCallback((index: number) => {
    const removed = latestItems.current[index];
    if (!removed || latestItems.current.length <= 1) return;
    dismissNetClearedToasts();
    setItems((prev) => prev.length > 1 ? prev.filter((_, i) => i !== index) : prev);
    if (isBlankItem(removed)) return;
    showRowRemovedToast(
      removed.name?.trim() ? `«${removed.name.trim()}» qatori o'chirildi` : `${index + 1}-qator o'chirildi`,
      () => { dismissNetClearedToasts(); setItems((prev) => [...prev.slice(0, index), removed, ...prev.slice(index)]); },
    );
  }, []);

  const handleCustomFieldChange = useCallback((index: number, key: string, value: string) => {
    setItems((prev) => {
      const newItems = [...prev];
      const customFields = { ...newItems[index].customFields, [key]: value };
      newItems[index] = { ...newItems[index], customFields };
      
      if (key === 'shtCount' && (newItems[index].unit === 'шт' || newItems[index].unit === 'шт.')) {
         newItems[index].totalPrice = calculateTotalPrice(newItems[index]);
      }

      return newItems;
    });
  }, []);

  return {
    items,
    setItems,
    editingGrossWeight,
    editingNetWeight,
    handleItemChange,
    handleCustomFieldChange,
    handleNameChange,
    handleNameEnChange,
    handleGrossWeightChange,
    applyGrossWeightFormula,
    getGrossWeightDisplayValue,
    handleNetWeightChange,
    applyNetWeightFormula,
    getNetWeightDisplayValue,
    handlePackagesCountChange,
    applyPackagesCountFormula,
    getPackagesCountDisplayValue,
    addItem,
    removeItem,
    applyMassNetWeightFormula,
  };
}

