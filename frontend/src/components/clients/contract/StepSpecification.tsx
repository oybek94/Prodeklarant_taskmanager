import type { KeyboardEvent, ReactNode } from 'react';
import { Icon } from '@iconify/react';
import type { ContractFieldHintKey } from '../../../constants/contractFieldHints';
import ContractFieldHint from '../../contracts/ContractFieldHint';
import { DANGER, FIELD, MUTED, SECONDARY } from '../../common/ui';
import type { SpecRow } from '../contractForm';
import { useContractForm } from './contractContext';

type Column = 'productName' | 'botanicalName' | 'tnvedCode' | 'unitPrice' | 'specNumber' | 'productNumber';

const COLUMNS: { key: Column; label: string; hint: ContractFieldHintKey; wide?: boolean }[] = [
  { key: 'productName', label: 'Mahsulot nomi', hint: 'productName', wide: true },
  { key: 'botanicalName', label: 'Botanik nomi', hint: 'botanicalName', wide: true },
  { key: 'tnvedCode', label: 'TNVED kodi', hint: 'tnvedCode' },
  { key: 'unitPrice', label: 'Narx', hint: 'unitPrice' },
  { key: 'specNumber', label: 'Spets. №', hint: 'specNumber' },
  { key: 'productNumber', label: 'Tovar №', hint: 'productNumber' },
];
/** Joy yetsa jadval, yetmasa (telefon, tor oyna) har mahsulot alohida karta */
const ROW = 'grid-cols-2 gap-x-3 gap-y-2.5 px-3.5 py-3 @min-[720px]:grid-cols-[28px_minmax(0,1.4fr)_minmax(0,1.1fr)_124px_96px_84px_84px_44px] @min-[720px]:items-center @min-[720px]:gap-x-1 @min-[720px]:gap-y-0 @min-[720px]:px-3 @min-[720px]:py-0.5';
const CELL_INPUT = `${FIELD} @min-[720px]:h-10 @min-[720px]:border-transparent @min-[720px]:bg-transparent @min-[720px]:px-2 @min-[720px]:text-sm @min-[720px]:hover:border-[#D5D9E0] dark:@min-[720px]:hover:border-gray-600`;

const emptyRow = (): SpecRow => ({ productName: '', botanicalName: '', tnvedCode: '', quantity: 0, unit: 'кг', unitPrice: 0, totalPrice: 0, specNumber: '', productNumber: '' });
const cellId = (row: number, column: Column) => `contract-spec-${row}-${column}`;

export default function StepSpecification({ loadingProducts, onAddProducts }: { loadingProducts: boolean; onAddProducts: () => void }) {
  const { form, change } = useContractForm();
  const rows = form.specification;

  const setCell = (index: number, column: Column, value: string) => change((prev) => ({
    ...prev,
    specification: prev.specification.map((row, i) => {
      if (i !== index) return row;
      if (column !== 'unitPrice') return { ...row, [column]: value };
      const unitPrice = Number(value) || 0;
      return { ...row, unitPrice, totalPrice: (row.quantity || 0) * unitPrice };
    }),
  }));

  const addRow = () => {
    change((prev) => ({ ...prev, specification: [...prev.specification, emptyRow()] }));
    requestAnimationFrame(() => document.getElementById(cellId(rows.length, 'productName'))?.focus());
  };

  /** Enter jadvaldagidek pastdagi katakka o'tadi: narxlar ketma-ket yoziladi */
  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>, index: number, column: Column) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    document.getElementById(cellId(index + (e.shiftKey ? -1 : 1), column))?.focus();
  };

  const buttons: ReactNode = (
    <div className="flex flex-wrap gap-2.5">
      <button type="button" onClick={addRow} className={SECONDARY}>
        <Icon icon="solar:add-circle-bold-duotone" className="h-5 w-5" aria-hidden="true" />
        Mahsulot qo'shish
      </button>
      <button type="button" onClick={onAddProducts} disabled={loadingProducts} className={SECONDARY}>
        <Icon icon={loadingProducts ? 'solar:refresh-bold-duotone' : 'solar:settings-bold-duotone'} className={`h-5 w-5 ${loadingProducts ? 'animate-spin' : ''}`} aria-hidden="true" />
        Sozlamalardagi mahsulotlarni qo'shish
      </button>
    </div>
  );

  if (rows.length === 0) {
    return (
      <div className="flex flex-col items-center gap-4 rounded-2xl border border-[#E3E6EB] px-4 py-12 text-center dark:border-gray-700">
        <p className="m-0 text-[15px] font-semibold" role={loadingProducts ? 'status' : undefined}>{loadingProducts ? 'Mahsulotlar yuklanmoqda…' : "Hali mahsulot yo'q"}</p>
        {!loadingProducts && buttons}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="@container rounded-2xl border border-[#E3E6EB] dark:border-gray-700">
        <div role="table" aria-label="Spetsifikatsiya">
          <div role="row" className={`hidden ${ROW} border-b border-[#E3E6EB] @min-[720px]:grid @min-[720px]:h-11 dark:border-gray-700`}>
            <span role="columnheader" className={`text-[13px] ${MUTED}`}>№</span>
            {COLUMNS.map(({ key, label, hint }) => (
              <span key={key} role="columnheader" className={`flex items-center gap-1 px-2 text-[13px] font-semibold whitespace-nowrap ${key === 'unitPrice' ? 'justify-end' : ''} ${MUTED}`}>
                {key === 'unitPrice' ? `${label}, ${form.contractCurrency}` : label}
                <ContractFieldHint field={hint} />
              </span>
            ))}
            <span role="columnheader" className="sr-only">O'chirish</span>
          </div>
          <div role="rowgroup" className="divide-y divide-[#E3E6EB] dark:divide-gray-700">
            {rows.map((row, index) => (
              <div key={index} role="row" className={`grid ${ROW}`}>
                <span role="cell" className={`order-1 self-center text-[13px] tabular-nums @min-[720px]:order-none ${MUTED}`}>{index + 1}<span className="@min-[720px]:hidden">-mahsulot</span></span>
                {COLUMNS.map(({ key, label, wide }) => (
                  <div key={key} role="cell" className={`order-3 min-w-0 @min-[720px]:order-none @min-[720px]:col-span-1 ${wide ? 'col-span-2' : ''}`}>
                    <label htmlFor={cellId(index, key)} className="mb-1 block text-[13px] font-medium @min-[720px]:sr-only">
                      {key === 'unitPrice' ? `${label}, ${form.contractCurrency}` : label}<span className="sr-only">, {index + 1}-qator</span>
                    </label>
                    <input
                      id={cellId(index, key)}
                      autoComplete="off"
                      {...(key === 'unitPrice' ? { type: 'number', min: 0, step: 'any', inputMode: 'decimal', onFocus: (e) => e.target.select() } : key === 'tnvedCode' ? { inputMode: 'numeric' } : {})}
                      value={row[key] ?? ''}
                      onChange={(e) => setCell(index, key, e.target.value)}
                      onKeyDown={(e) => handleKeyDown(e, index, key)}
                      className={`${CELL_INPUT} ${key === 'unitPrice' ? 'tabular-nums @min-[720px]:text-right' : ''}`}
                    />
                  </div>
                ))}
                <div role="cell" className="order-2 justify-self-end @min-[720px]:order-none">
                  <button
                    type="button"
                    onClick={() => change((prev) => ({ ...prev, specification: prev.specification.filter((_, i) => i !== index) }))}
                    aria-label={`${row.productName || `${index + 1}-mahsulot`}: o'chirish`}
                    title="O'chirish"
                    className={`-mr-2 flex h-11 w-11 items-center justify-center rounded-xl transition-colors hover:bg-[#F4F6F9] @min-[720px]:mr-0 @min-[720px]:h-10 dark:hover:bg-gray-700 ${DANGER}`}
                  >
                    <Icon icon="solar:trash-bin-trash-bold-duotone" className="h-5 w-5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
      {buttons}
    </div>
  );
}
