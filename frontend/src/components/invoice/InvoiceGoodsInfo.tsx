import React from 'react';
import { goodsInfoRows, type GoodsInfoCell } from './pdf/pdfGoodsFields';
import { useIsMobile } from '../../utils/useIsMobile';

/** Tovarlar jadvali ostidagi kataklar: Урожай, Калибр, Квант... PDF'dagi `PdfGoodsInfo` bilan bir xil joylashuv */
export const InvoiceGoodsInfo: React.FC<{ cells: GoodsInfoCell[] }> = React.memo(({ cells }) => {
  const isMobile = useIsMobile();
  if (cells.length === 0) return null;

  return (
    <dl className="invoice-goods-info m-0 mt-1 overflow-hidden rounded-lg border border-gray-300 bg-white">
      {goodsInfoRows(cells, isMobile ? 2 : undefined).map((row, rowIndex) => (
        <div key={row[0].key} className={`flex ${rowIndex > 0 ? 'border-t border-gray-300' : ''}`}>
          {row.map((cell, index) => (
            <div key={cell.key} className={`min-w-0 flex-1 px-4 py-2 ${index > 0 ? 'border-l border-gray-300' : ''}`}>
              <dt className="break-words text-xs text-gray-600">{cell.label}</dt>
              <dd className="m-0 break-words text-sm font-semibold text-gray-900">{cell.value}</dd>
            </div>
          ))}
        </div>
      ))}
    </dl>
  );
});
