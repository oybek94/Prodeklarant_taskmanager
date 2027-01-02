import React, { useState } from 'react';
import { Icon } from '@iconify/react';
import toast from 'react-hot-toast';
import { CopyVehicleNumber } from './InvoiceGoodsInfo';
import type { LayoutField } from './fieldLayout';
import { useIsMobile } from '../../utils/useIsMobile';

/** Telefonda shuncha qatordan ko'pi "Yana N ta" tugmasi ostiga yig'iladi */
const MOBILE_COLLAPSED_ROWS = 5;

interface InvoiceAdditionalInfoDisplayProps {
  /** Jadval tepasida chiqadigan maydonlar; pastdagilari — `InvoiceGoodsInfo` */
  rows: LayoutField[];
  selectedContract: any;
  isBuyerConsignee: boolean;
  addressCopySuccess: boolean;
  setAddressCopySuccess: (v: boolean) => void;
  setShowAdditionalInfoModal: (v: boolean) => void;
  /** Invoys yopiq bo'lsa oyna faqat ko'rish uchun ochiladi */
  canEditEffective: boolean;
}

export const InvoiceAdditionalInfoDisplay: React.FC<InvoiceAdditionalInfoDisplayProps> = React.memo(({
  rows,
  selectedContract,
  isBuyerConsignee,
  addressCopySuccess,
  setAddressCopySuccess,
  setShowAdditionalInfoModal,
  canEditEffective,
}) => {
  const isMobile = useIsMobile();
  const [expanded, setExpanded] = useState(false);
  const copyAddress = async () => {
    const parts: string[] = [];
    if (selectedContract) {
      const gruzManzil = (selectedContract.consigneeAddress ?? '').trim().replace(/\n/g, ' ');
      if (gruzManzil) parts.push(gruzManzil);
      parts.push('по поручению');
      const buyerName = (selectedContract.buyerName ?? '').trim();
      if (buyerName) parts.push(buyerName);
      const buyerAddr = (selectedContract.buyerAddress ?? '').trim();
      if (buyerAddr) parts.push(buyerAddr);
    }
    const text = parts.join(' ');
    if (!text) {
      toast.error("Nusxalash uchun ma'lumot yo'q");
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      setAddressCopySuccess(true);
      window.setTimeout(() => setAddressCopySuccess(false), 2000);
    } catch {
      toast.error('Nusxalashda xatolik');
    }
  };

  const collapsible = isMobile && rows.length > MOBILE_COLLAPSED_ROWS;
  const visibleRows = collapsible && !expanded ? rows.slice(0, MOBILE_COLLAPSED_ROWS) : rows;
  const hiddenCount = rows.length - visibleRows.length;

  return (
    <div className="invoice-additional-info-card mb-0 overflow-hidden rounded-2xl border border-[#E3E5EE] bg-white">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-[#ECEEF4] px-3 py-2.5 sm:px-6 sm:py-3.5">
        <div className="flex min-w-0 items-center gap-2 sm:gap-3">
          <h3 className="m-0 text-base font-semibold leading-tight tracking-tight text-[#151827] sm:text-lg">Дополнительная информация</h3>
          <span className="no-screenshot flex h-6 shrink-0 items-center rounded-full bg-[#EEF0FB] px-2.5 text-xs font-semibold text-[#3F3BC4]">
            {rows.length} ta maydon
          </span>
        </div>
        <div className="no-screenshot flex items-center gap-2">
          {!isBuyerConsignee && selectedContract?.consigneeName && (
            <button
              type="button"
              onClick={copyAddress}
              aria-label="Manzilni nusxalash"
              title="Грузополучатель manzili + по поручению + Покупатель nomi + Покупатель manzili"
              className={`inline-flex h-9 w-9 items-center justify-center rounded-[10px] text-white transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 sm:h-10 sm:w-10 ${
                addressCopySuccess ? 'bg-green-600' : 'bg-indigo-600 hover:bg-indigo-700'
              }`}
            >
              <Icon icon={addressCopySuccess ? 'solar:check-circle-bold-duotone' : 'solar:copy-bold-duotone'} className="h-[18px] w-[18px]" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowAdditionalInfoModal(true)}
            className="inline-flex h-9 items-center gap-2 rounded-[10px] border border-[#D5D8E6] bg-white px-3 text-sm font-semibold text-[#151827] transition-colors hover:bg-gray-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 sm:h-10 sm:px-4"
          >
            <Icon icon={canEditEffective ? 'solar:pen-bold-duotone' : 'solar:eye-bold-duotone'} className="h-4 w-4" />
            {canEditEffective ? 'Tahrirlash' : "Ko'rish"}
          </button>
        </div>
      </div>

      {rows.length > 0 && (
        <dl className="m-0 px-3 pb-1 pt-0 sm:px-6">
          {visibleRows.map((row) => (
            <div
              key={row.key}
              className="flex flex-col gap-0 border-b border-[#F0F1F6] py-1.5 last:border-b-0 sm:min-h-8 sm:flex-row sm:items-center sm:gap-4 sm:py-1"
            >
              <dt className="text-xs leading-snug text-[#5B6178] sm:w-[220px] sm:shrink-0 sm:text-sm">{row.label}</dt>
              <dd className="m-0 flex min-w-0 flex-1 items-center gap-2.5 text-sm font-semibold leading-snug text-[#151827] sm:text-[15px]">
                <span className="min-w-0 break-words">{row.value}</span>
                {row.key === 'vehicleNumber' && <CopyVehicleNumber value={row.value} />}
              </dd>
            </div>
          ))}
        </dl>
      )}

      {collapsible && (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          className="no-screenshot flex w-full items-center justify-center gap-1.5 border-t border-[#F0F1F6] py-2 text-sm font-medium text-indigo-600"
        >
          <Icon icon={expanded ? 'solar:alt-arrow-up-linear' : 'solar:alt-arrow-down-linear'} className="h-4 w-4" />
          {expanded ? 'Yig\'ish' : `Yana ${hiddenCount} ta maydon`}
        </button>
      )}
    </div>
  );
});
