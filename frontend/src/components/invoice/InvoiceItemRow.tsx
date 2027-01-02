import React, { useState } from 'react';
import { Icon } from '@iconify/react';
import { formatNumber, formatNumberFixed, formatUnitPrice, formatPriceInputValue } from './invoiceUtils';
import { getItemErrors, type ItemErrors } from './invoiceErrors';

const UNIT_OPTIONS = ['кг', 'шт.', 'л', 'пог.м', 'м2', 'м3', 'компл', 'пар', 'кор.', 'упак.'];

/** Son: butun qism va vergul yoki nuqtadan keyingi kasr. Og'irlik va qadoq soni formula belgisi bilan ham boshlanadi. */
const NUMBER = /^\d*[.,]?\d*$/;
const GROSS = /^[*=]?\d*[.,]?\d*$/;
const NET = /^\*?\d*[.,]?\d*$/;
const PACKAGES = /^\/?\d*[.,]?\d*$/;
const PALLETS = /^(-|\d*[.,]?\d*)$/;

interface InvoiceItemRowProps {
  item: any;
  packagingTypes: { id: string; name: string; code?: string }[];
  index: number;
  isReadonly: boolean;
  orderedVisibleColumns: string[];
  colIndexMap: Record<string, number>;
  showItemErrors?: boolean;
  handleItemChange: (index: number, key: string, value: any) => void;
  handleNameChange: (index: number, name: string) => void;
  handlePackagesCountChange: (index: number, val: string) => void;
  applyPackagesCountFormula: (index: number) => void;
  getPackagesCountDisplayValue: (index: number, item: any) => string;
  handleGrossWeightChange: (index: number, val: string) => void;
  applyGrossWeightFormula: (index: number) => void;
  getGrossWeightDisplayValue: (index: number, item: any) => string;
  handleNetWeightChange: (index: number, val: string) => void;
  applyNetWeightFormula: (index: number) => void;
  getNetWeightDisplayValue: (index: number, item: any) => string;
  handleCustomFieldChange: (index: number, key: string, value: string) => void;
  removeItem: (index: number) => void;
  handleCellKeyDown: (e: React.KeyboardEvent<HTMLInputElement | HTMLSelectElement>) => void;
  showRemoveButton: boolean;
  /** Invoys qulflangan: kataklar ko'rinadi, lekin yopiq */
  locked?: boolean;
  /** 'card' — mobil ko'rinish: har bir qator alohida karta (faqat tahrirlash rejimida) */
  variant?: 'row' | 'card';
  /** Ustun kaliti → sarlavhasi: kartada ko'rinadi, jadvalda katak nomi bo'ladi */
  labels?: Record<string, string>;
}

export const InvoiceItemRow: React.FC<InvoiceItemRowProps> = React.memo(({
  item,
  index,
  isReadonly,
  orderedVisibleColumns,
  colIndexMap,
  showItemErrors,
  handleItemChange,
  handleNameChange,
  handlePackagesCountChange,
  applyPackagesCountFormula,
  getPackagesCountDisplayValue,
  handleGrossWeightChange,
  applyGrossWeightFormula,
  getGrossWeightDisplayValue,
  handleNetWeightChange,
  applyNetWeightFormula,
  getNetWeightDisplayValue,
  handleCustomFieldChange,
  removeItem,
  handleCellKeyDown,
  showRemoveButton,
  locked = false,
  packagingTypes,
  variant = 'row',
  labels,
}) => {
  /** Hozirgina son bo'lmagan matn yozilgan katak */
  const [notNumber, setNotNumber] = useState<string | null>(null);

  if (isReadonly) {
    return (
      <tr className="border-b border-gray-200">
        {orderedVisibleColumns.map((key) => {
          switch (key) {
            case 'index':
              return <td key={key} className="px-2 py-4 text-center">{index + 1}</td>;
            case 'tnved':
              return <td key={key} className="px-2 py-4">{item.tnvedCode || ''}</td>;
            case 'plu':
              return <td key={key} className="px-2 py-4">{item.pluCode || ''}</td>;
            case 'name':
              return (
                <td key={key} className="px-2 py-4">
                  <div>{item.name || ''}</div>
                </td>
              );
            case 'unit':
              return <td key={key} className="px-2 py-4 text-center">{item.unit || ''}</td>;
            case 'package':
              return <td key={key} className="px-2 py-4">{item.packageType || ''}</td>;
            case 'quantity':
              return <td key={key} className="px-2 py-4 text-right">{item.quantity === '-' ? '-' : (item.quantity != null && item.quantity !== 0 && item.quantity !== '' ? formatNumber(Number(item.quantity)) : '')}</td>;
            case 'shtCount':
              return <td key={key} className="px-2 py-4 text-right">{item.customFields?.shtCount ? formatNumber(Number(item.customFields.shtCount)) : ''}</td>;
            case 'packagesCount':
              return <td key={key} className="px-2 py-4 text-right">{item.packagesCount != null && item.packagesCount !== 0 ? formatNumber(item.packagesCount) : ''}</td>;
            case 'gross':
              return <td key={key} className="px-2 py-4 text-right">{formatNumber(item.grossWeight || 0)}</td>;
            case 'net':
              return <td key={key} className="px-2 py-4 text-right">{formatNumber(item.netWeight || 0)}</td>;
            case 'unitPrice':
              return <td key={key} className="px-2 py-4 text-right">{formatUnitPrice(item.unitPrice)}</td>;
            case 'total':
              return <td key={key} className="px-2 py-4 text-right font-semibold">{item.totalPrice === 0 ? '' : formatNumberFixed(item.totalPrice)}</td>;
            default:
              if (key.startsWith('custom_')) {
                return (
                  <td key={key} className="px-2 py-4">
                    {item.customFields?.[key] || ''}
                  </td>
                );
              }
              return null;
          }
        })}
      </tr>
    );
  }

  const errors: ItemErrors & { quantity?: string } = {
    ...(showItemErrors && !locked && getItemErrors(item)),
    ...(notNumber && { [notNumber]: 'Faqat son: 12500' }),
  };
  const removeLabel = `${index + 1}-qatorni o'chirish`;
  const errorId = (key: string) => `invoice-item-${index}-${key}-error`;
  const border = (key: keyof typeof errors, normal = 'border-gray-300') => (errors[key] ? 'border-red-500 bg-red-50' : normal);
  /** Katak nomi ("Нетто, 2-qator") va xato bo'lsa sababi — ekran o'quvchi uchun */
  const a11y = (key: string) => ({
    'aria-label': `${labels?.[key] || key}, ${index + 1}-qator`,
    ...(errors[key as keyof typeof errors] && { 'aria-invalid': true, 'aria-describedby': errorId(key) }),
  });

  /**
   * Son katagiga yozish: «12 500» dagi bo'shliq darhol olib tashlanadi (Excel'dan nusxa shunday keladi).
   * Son bo'lmasa katak o'zgarmaydi — aks holda parseFloat uni jimgina kesib qo'yardi.
   */
  const typeNumber = (key: string, pattern: RegExp, apply: (value: string) => void) => (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value.replace(/\s/g, '');
    const valid = pattern.test(value);
    setNotNumber(valid ? null : key);
    if (valid) apply(value);
  };
  const leaveNumber = (apply?: () => void) => () => {
    setNotNumber(null);
    apply?.();
  };

  /** Tahrirlash rejimidagi bitta ustun uchun kiritish elementi (jadval va karta uchun umumiy) */
  const renderControl = (key: string): React.ReactNode => {
    const control = renderField(key);
    if (control === null) return null;
    if (locked) return <fieldset role="presentation" disabled className="min-w-0">{control}</fieldset>;
    const error = errors[key as keyof typeof errors];
    // Tuzilish xato bor-yo'g'iga bog'liq emas: aks holda katak qayta yaratilib, kursor (telefonda klaviatura) yo'qoladi
    return <>{control}{error && <span id={errorId(key)} className="no-screenshot mt-0.5 block text-xs text-red-600">{error}</span>}</>;
  };

  const renderField = (key: string): React.ReactNode => {
    switch (key) {
      case 'tnved':
        return (
        <input type="text" value={item.tnvedCode || ''} onChange={(e) => handleItemChange(index, 'tnvedCode', e.target.value)} className={`w-full px-2 py-1 border rounded text-xs ${border('tnved')}`} {...a11y('tnved')} placeholder="0810700001" data-nav-row={index} data-nav-col={colIndexMap.tnved} onKeyDown={handleCellKeyDown} />
        );
      case 'plu':
        return (
        <input type="text" value={item.pluCode || ''} onChange={(e) => handleItemChange(index, 'pluCode', e.target.value)} className="w-full px-2 py-1 border border-gray-300 rounded text-xs" {...a11y('plu')} data-nav-row={index} data-nav-col={colIndexMap.plu} onKeyDown={handleCellKeyDown} />
        );
      case 'name':
        return (
        <input type="text" value={item.name} onChange={(e) => handleNameChange(index, e.target.value)} list="invoice-tnved-products" title={item.name || undefined} className={`w-full px-2 py-1 border rounded text-xs ${border('name')}`} {...a11y('name')} placeholder="Наименование товара" required data-nav-row={index} data-nav-col={colIndexMap.name} onKeyDown={handleCellKeyDown} />
        );
      case 'unit':
        return (
        <select value={item.unit || 'кг'} onChange={(e) => handleItemChange(index, 'unit', e.target.value)} className="w-full px-2 py-1 border border-gray-300 rounded text-xs text-center bg-white" {...a11y('unit')} required data-nav-row={index} data-nav-col={colIndexMap.unit} onKeyDown={handleCellKeyDown}>
          {UNIT_OPTIONS.map((u) => (<option key={u} value={u}>{u}</option>))}
          {/* Eski invoysdagi birlik («т», «шт») ro'yxatda yo'q bo'lsa, brauzer o'rniga birinchisini — «кг» ni ko'rsatardi */}
          {item.unit && !UNIT_OPTIONS.includes(item.unit) && <option value={item.unit}>{item.unit}</option>}
        </select>
        );
      case 'package':
        return (
        <select value={item.packageType || ''} onChange={(e) => handleItemChange(index, 'packageType', e.target.value)} className={`w-full px-2 py-1 border rounded text-xs ${border('package', 'border-gray-300 bg-white')}`} {...a11y('package')} data-nav-row={index} data-nav-col={colIndexMap.package} onKeyDown={handleCellKeyDown}>
          <option value="">— Вид упаковки —</option>
          {packagingTypes.map((p) => (<option key={p.id} value={p.name}>{p.name}</option>))}
          {/* Sozlamalardan o'chirilgan yoki ro'yxat yuklanmagan: saqlangan tur tanlanmagandek ko'rinmasin */}
          {item.packageType && !packagingTypes.some((p) => p.name === item.packageType) && <option value={item.packageType}>{item.packageType}</option>}
        </select>
        );
      case 'quantity':
        return (
        <input type="text" inputMode="decimal" value={('_quantityStr' in item && (item as any)._quantityStr !== undefined) ? (item as any)._quantityStr : (item.quantity === 0 || item.quantity == null ? '' : item.quantity)} onChange={typeNumber('quantity', PALLETS, (v) => { handleItemChange(index, '_quantityStr' as any, v); if (v === '' || v === '-') { handleItemChange(index, 'quantity', v); } else { const parsed = parseFloat(v.replace(',','.')); handleItemChange(index, 'quantity', isNaN(parsed) ? v : parsed); } })} onBlur={leaveNumber(() => handleItemChange(index, '_quantityStr' as any, undefined))} className={`w-full px-2 py-1 border rounded text-xs text-right ${border('quantity')}`} {...a11y('quantity')} placeholder="-" data-nav-row={index} data-nav-col={colIndexMap.quantity} onKeyDown={handleCellKeyDown} />
        );
      case 'shtCount':
        return (
        <input
          type="text"
          inputMode="decimal"
          value={item.customFields?.shtCount ?? ''}
          onChange={typeNumber('shtCount', NUMBER, (v) => handleCustomFieldChange(index, 'shtCount', v.replace(',', '.')))}
          onBlur={leaveNumber()}
          className={`w-full px-2 py-1 border rounded text-xs text-right focus:bg-white ${border('shtCount', 'border-gray-300 bg-blue-50')}`}
          {...a11y('shtCount')}
          placeholder="0"
          disabled={item.unit !== 'шт' && item.unit !== 'шт.'}
          data-nav-row={index}
          data-nav-col={colIndexMap.shtCount}
          onKeyDown={handleCellKeyDown}
        />
        );
      case 'packagesCount':
        return (
        <input type="text" inputMode="decimal" value={getPackagesCountDisplayValue(index, item)} onChange={typeNumber('packagesCount', PACKAGES, (v) => handlePackagesCountChange(index, v))} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); applyPackagesCountFormula(index); } else { handleCellKeyDown(e); } }} onBlur={leaveNumber(() => applyPackagesCountFormula(index))} className={`w-full px-2 py-1 border rounded text-xs text-right ${border('packagesCount')}`} {...a11y('packagesCount')} placeholder="" title="/100 — Enter: Brutto / 100 natijasini yozadi" data-nav-row={index} data-nav-col={colIndexMap.packagesCount} />
        );
      case 'gross':
        return (
        <input type="text" inputMode="decimal" value={getGrossWeightDisplayValue(index, item)} onChange={typeNumber('gross', GROSS, (v) => handleGrossWeightChange(index, v))} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); applyGrossWeightFormula(index); } else { handleCellKeyDown(e); } }} onBlur={leaveNumber(() => applyGrossWeightFormula(index))} className={`w-full px-2 py-1 border rounded text-xs text-right ${border('gross')}`} {...a11y('gross')} placeholder="7802 yoki *8 (Enter)" title="Raqam, *8.5 yoki =22500 — *8.5: Кол-во×8.5 (yaxlit); =22500: 22500 dan boshqa qatorlar bruttosi ayiriladi (saqlanadi)" data-nav-row={index} data-nav-col={colIndexMap.gross} />
        );
      case 'net':
        return (
        <input type="text" inputMode="decimal" value={getNetWeightDisplayValue(index, item)} onChange={typeNumber('net', NET, (v) => handleNetWeightChange(index, v))} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); applyNetWeightFormula(index); } else { handleCellKeyDown(e); } }} onBlur={leaveNumber(() => applyNetWeightFormula(index))} className={`w-full px-2 py-1 border rounded text-xs text-right ${border('net')}`} {...a11y('net')} placeholder="7150 yoki *1.2 (Enter)" title="Raqam yoki *1.2 — Enter: Brutto − (1.2 × Кол-во упаковки), natija butun son" data-nav-row={index} data-nav-col={colIndexMap.net} />
        );
      case 'unitPrice':
        return (
        <input type="text" inputMode="decimal" value={('_unitPriceStr' in item && (item as any)._unitPriceStr !== undefined) ? (item as any)._unitPriceStr : formatPriceInputValue(item.unitPrice)} onChange={typeNumber('unitPrice', NUMBER, (raw) => { handleItemChange(index, '_unitPriceStr' as any, raw); const num = parseFloat(raw.replace(',', '.')); handleItemChange(index, 'unitPrice', Number.isFinite(num) ? num : 0); })} onBlur={leaveNumber(() => handleItemChange(index, '_unitPriceStr' as any, undefined))} className={`w-full px-2 py-1 border rounded text-xs text-right ${border('unitPrice')}`} {...a11y('unitPrice')} required placeholder="" data-nav-row={index} data-nav-col={colIndexMap.unitPrice} onKeyDown={handleCellKeyDown} />
        );
      case 'total':
        return (
        <div className={`text-right font-semibold text-xs px-2 py-1 rounded ${showItemErrors && !(Number(item.totalPrice) > 0) ? 'border border-red-500 bg-red-50' : ''}`}>{item.totalPrice === 0 ? '' : formatNumberFixed(item.totalPrice)}</div>
        );
      default:
        if (key.startsWith('custom_')) {
          return (
            <input
          type="text"
          value={item.customFields?.[key] || ''}
          onChange={(e) => handleCustomFieldChange(index, key, e.target.value)}
          className="w-full px-2 py-1 border border-gray-300 rounded text-xs"
          {...a11y(key)}
          placeholder=""
          data-nav-row={index}
          data-nav-col={colIndexMap[key]}
          onKeyDown={handleCellKeyDown}
            />
          );
        }
        return null;
    }
  };

  if (variant === 'card') {
    const fieldKeys = orderedVisibleColumns.filter((k) => k !== 'index' && k !== 'actions');
    const wideKeys = new Set(['name', 'package']);
    return (
      <div className="invoice-item-card rounded-xl border border-gray-300 bg-white p-3 [&_input]:min-h-10 [&_input]:px-3 [&_input]:text-base [&_select]:min-h-10 [&_select]:px-3 [&_select]:text-base [&_label>div]:py-2 [&_label>div]:text-base">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-sm font-semibold text-gray-700">№ {index + 1}</span>
          {showRemoveButton && (
            <button type="button" onClick={() => removeItem(index)} aria-label={removeLabel} className="flex h-11 w-11 items-center justify-center rounded-lg text-red-600 hover:bg-red-50">
              <Icon icon="solar:trash-bin-trash-bold-duotone" className="h-5 w-5" aria-hidden="true" />
            </button>
          )}
        </div>
        <div className="grid grid-cols-2 gap-x-3 gap-y-2">
          {fieldKeys.map((key) => {
            const control = renderControl(key);
            if (control === null) return null;
            return (
              <label key={key} className={`flex min-w-0 flex-col gap-0.5 ${wideKeys.has(key) ? 'col-span-2' : ''}`}>
                <span className="text-xs font-medium text-gray-500">{labels?.[key] || key}</span>
                {control}
              </label>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <tr className="border-b border-gray-200 hover:bg-gray-50">
      {orderedVisibleColumns.map((key) => {
        if (key === 'index') return <td key={key} className="px-2 py-2 text-center">{index + 1}</td>;
        if (key === 'actions') {
          return (
            <td key={key} className="px-2 py-2 text-center no-screenshot">
              {showRemoveButton && (
                <button aria-label={removeLabel} title="Qatorni o'chirish" type="button" onClick={() => removeItem(index)} className="inline-flex h-7 w-7 items-center justify-center rounded-md text-red-600 transition-colors hover:bg-red-50 hover:text-red-800">
                  <Icon icon="solar:trash-bin-trash-bold-duotone" className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </td>
          );
        }
        const control = renderControl(key);
        return control === null ? null : <td key={key} className="px-2 py-2">{control}</td>;
      })}
    </tr>
  );
});
