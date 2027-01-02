import React from 'react';
import type { InvoiceItem } from './types';
import type { PackagingTypeItem } from '../../types/settings';
import { formatNumber, isTareInRange, suggestPackagingTypes } from './invoiceUtils';
import InvoiceFieldHint from './InvoiceFieldHint';

interface InvoiceWeightSummaryProps {
  items: InvoiceItem[];
  loaderWeight: string;
  trailerWeight: string;
  palletWeight: string;
  vehicleWeight?: string;
  /** Tara oralig'i shu ro'yxatdan olinadi (bazadan) */
  packagingTypes?: PackagingTypeItem[];
}

/**
 * Maksimal og'irlik, farq, tare tekshiruvi paneli.
 * PDF da va Spetsifikatsiya tabida ko'rinmaydi — buni parent kontrol qiladi.
 */
export const InvoiceWeightSummary = React.memo(function InvoiceWeightSummary({ items, loaderWeight, trailerWeight, palletWeight, vehicleWeight, packagingTypes = [] }: InvoiceWeightSummaryProps) {
  const goodsGross = items.reduce((sum, item) => sum + (item.grossWeight || 0), 0);
  const loader = Number(loaderWeight) || 0;
  const trailer = Number(trailerWeight) || 0;
  const pallet = Number(palletWeight) || 0;
  const vWeightNum = Number(vehicleWeight) || 0;

  // Agar 'Примечание' da vehicleWeight yozilgan bo'lsa, avto og'irlik o'rniga shu ishlatiladi
  const autoWeight = vWeightNum > 0 ? vWeightNum : (loader + trailer);

  const totalGross = goodsGross + autoWeight;
  const maxWeight = 39950 - autoWeight;
  const difference = maxWeight - goodsGross;

  return (
    <div className="mt-4 flex flex-wrap gap-4">
      <div className="relative p-3 bg-gray-100 rounded-lg border border-gray-200 text-sm w-full md:w-1/2">
        <span className="absolute top-1.5 right-1.5">
          <InvoiceFieldHint field="weightSummary" />
        </span>
        <div className="flex flex-wrap gap-x-6 gap-y-1">
          <span>
            <strong>Maks. og&apos;irlik (кг):</strong> {formatNumber(maxWeight)}
          </span>
          <span className={difference >= 0 ? 'text-green-700' : 'text-red-700'}>
            <strong>Farq (кг):</strong> {difference >= 0 ? '+' : ''}{formatNumber(difference)}
          </span>
          <span className={totalGross > 40000 ? 'w-full text-red-700' : 'w-full'}>
            <strong>Umumiy og&apos;irlik (кг):</strong> {formatNumber(totalGross)}
          </span>
          {autoWeight > 0 && (
            <span className="w-full">
              <strong>Avto og&apos;irlik (кг):</strong> {vWeightNum > 0 ? formatNumber(vWeightNum) : (loader > 0 && trailer > 0 ? `${formatNumber(loader)} + ${formatNumber(trailer)} = ` + formatNumber(autoWeight) : formatNumber(autoWeight))}
            </span>
          )}
        </div>
      </div>
      <div className="relative p-3 bg-gray-100 rounded-lg border border-gray-200 text-sm flex-1 min-w-0">
        <span className="absolute top-1.5 right-1.5">
          <InvoiceFieldHint field="tareCheck" />
        </span>
        {(() => {
          const grouped = items.reduce((acc, item) => {
            const key = `${item.tnvedCode || ''}_${item.name || ''}`;
            if (!acc[key]) acc[key] = { name: item.name || '—', net: 0 };
            acc[key].net += (item.netWeight || 0);
            return acc;
          }, {} as Record<string, { name: string, net: number }>);
          const entries = Object.values(grouped).filter(g => g.net > 0);
          if (entries.length === 0) return null;
          return (
            <div className="mb-3 pb-3 border-b border-gray-300">
              <ul className="space-y-1 list-none font-medium text-gray-800">
                {entries.map((g, i) => (
                  <li key={`agg-${i}`}>
                    {g.name} - {formatNumber(g.net)} кг (нетто)
                  </li>
                ))}
              </ul>
            </div>
          );
        })()}
        {items.some((item) => (item.packagesCount ?? Number(item.quantity)) || 0) && (
          <p className="mb-1 text-gray-600">Вес одной упаковки, кг</p>
        )}
        <ul className="space-y-1 list-none">
          {items.map((item, index) => {
            const qty = (item.packagesCount ?? Number(item.quantity)) || 0;
            const gross = item.grossWeight ?? 0;
            const net = item.netWeight ?? 0;
            if (!qty) return null;
            const grossPerPkg = gross / qty;
            const netPerPkg = net / qty;
            const tarePerPkg = grossPerPkg - netPerPkg;
            const tareOutOfRange = !isTareInRange(tarePerPkg, item.packageType || '', packagingTypes);
            // Tara chetga chiqqan bo'lsa — qaysi qadoq turiga to'g'ri kelishini taklif qilamiz
            const suggestions = tareOutOfRange
              ? suggestPackagingTypes(tarePerPkg, packagingTypes, item.packageType || '')
              : [];
            return (
              <li key={index} className={tareOutOfRange ? 'text-red-600 font-medium' : undefined}>
                {item.name || '—'}: брутто {formatNumber(grossPerPkg)}, нетто {formatNumber(netPerPkg)}, тара {formatNumber(tarePerPkg)}{item.packageType ? ` (${item.packageType}${suggestions.length > 0 ? ` → ${suggestions.join(' / ')}?` : ''})` : ''}
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
});
