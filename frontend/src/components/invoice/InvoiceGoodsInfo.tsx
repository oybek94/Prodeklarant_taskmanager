import React from 'react';
import { CopyIconButton } from '../CopyIconButton';
import { cellWidth, goodsInfoRows, type LayoutField } from './fieldLayout';
import { useIsMobile } from '../../utils/useIsMobile';

/** Avtomobil raqami yonidagi nusxalash tugmasi: raqam tepada ham, pastda ham bo'lishi mumkin */
export const CopyVehicleNumber: React.FC<{ value: string; small?: boolean }> = ({ value, small }) => (
  <span className="no-screenshot flex shrink-0">
    <CopyIconButton
      textToCopy={value}
      toastMessage="Avtomobil raqami nusxalandi"
      className={`${small ? '!h-5 !w-5 !rounded-md' : '!h-7 !w-7 !rounded-lg'} !bg-indigo-600 !p-0 !text-white hover:!bg-indigo-700`}
    />
  </span>
);

/** Tovarlar jadvali ostidagi kataklar: Урожай, Калибр, Квант... PDF'dagi `PdfGoodsInfo` bilan bir xil joylashuv */
export const InvoiceGoodsInfo: React.FC<{ cells: LayoutField[] }> = React.memo(({ cells }) => {
  const isMobile = useIsMobile();
  if (cells.length === 0) return null;

  return (
    <dl className="invoice-goods-info m-0 mt-1 overflow-hidden rounded-lg border border-gray-300 bg-white">
      {goodsInfoRows(cells, isMobile ? 2 : undefined).map((row, rowIndex) => (
        <div key={row[0].key} className={`flex ${rowIndex > 0 ? 'border-t border-gray-300' : ''}`}>
          {row.map((cell, index) => (
            <div key={cell.key} style={{ width: cellWidth(cell, row) }} className={`min-w-0 px-4 py-2 ${index > 0 ? 'border-l border-gray-300' : ''}`}>
              <dt className="break-words text-xs text-gray-600">{cell.label}</dt>
              <dd className="m-0 flex items-center gap-2.5 text-sm font-semibold text-gray-900">
                <span className="min-w-0 break-words">{cell.value}</span>
                {cell.key === 'vehicleNumber' && <CopyVehicleNumber value={cell.value} small />}
              </dd>
            </div>
          ))}
        </div>
      ))}
    </dl>
  );
});
