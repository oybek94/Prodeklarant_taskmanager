import React from 'react';
import type { ViewTab, Contract } from './types';
import { SecureImage } from '../common/SecureImage';
import DateInput from '../DateInput';
import { formatDate } from './invoiceUtils';
import { getDateProblem } from './invoiceErrors';
import InvoiceFieldHint from './InvoiceFieldHint';

interface InvoiceHeaderProps {
  viewTab: ViewTab;
  isPdfMode: boolean;
  form: any;
  setForm: (form: any) => void;
  invoice: any;
  invoiceNumberWarning: string | null;
  selectedContractId: string;
  selectedContract: Contract | undefined;
  contracts: Contract[];
  contractIdFromQuery: string | null | undefined;
  handleContractSelect: (contractId: string) => void;
  showItemErrors?: boolean;
  canEditEffective: boolean;
}

export const InvoiceHeader: React.FC<InvoiceHeaderProps> = React.memo(({
  viewTab,
  isPdfMode,
  form,
  setForm,
  invoice,
  invoiceNumberWarning,
  selectedContractId,
  selectedContract,
  contracts,
  contractIdFromQuery,
  handleContractSelect,
  showItemErrors,
  canEditEffective,
}) => {
  const readOnlyView = isPdfMode || viewTab === 'spec' || viewTab === 'packing';
  const invoiceNumber: string = form.invoiceNumber !== undefined ? form.invoiceNumber : (invoice?.invoiceNumber || '');
  // Band raqam va kelajakdagi sana darhol, bo'sh maydon esa saqlashga uringandan keyin aytiladi
  const numberError = invoiceNumberWarning ?? (showItemErrors && !String(invoiceNumber).trim() ? 'Raqamni kiriting' : null);
  const dateError = form.date || showItemErrors ? getDateProblem(form.date, invoice?.date) : null;
  return (
    // Kenglik ekranga emas, varaqqa qarab: yon menyu joy olganda ham maydonlar varaqdan chiqmaydi
    <div className="@container w-full">
    <div className="invoice-header mb-0 flex w-full flex-wrap items-center justify-between gap-x-4 gap-y-3 @4xl:flex-nowrap">

      {/* Left: Document title */}

      <div className="invoice-header-title flex-1 min-w-0">

        <h1 className="text-2xl md:text-5xl font-bold text-gray-800 dark:text-gray-100 mb-0 @4xl:mb-6">
          {viewTab === 'invoice'
            ? 'Инвойс'
            : viewTab === 'spec'
              ? 'Спецификaция'
              : 'Упаковочный лист'}
        </h1>

      </div>

      {/* Middle: Company Logo */}
      <div className="flex shrink-0 justify-center @4xl:px-4">
        {(() => {
          const activeContract = contracts.find(c => String(c.id) === String(selectedContractId || contractIdFromQuery));
          const logoUrl = activeContract?.companyLogoUrl;
          if (logoUrl) {
            return (
              <SecureImage
                src={logoUrl}
                alt="Kompaniya logotipi"
                className="h-10 md:h-14 w-auto object-contain"
              />
            );
          }
          return null;
        })()}
      </div>

      {/* Right: Invoice raqami va sana */}

      <div className={`invoice-header-fields w-full @4xl:shrink-0 ${readOnlyView ? '@4xl:w-auto @4xl:max-w-[28.5rem]' : '@4xl:w-[28.5rem]'}`}>

        <div className="flex flex-col items-start gap-1 @4xl:mb-4 @4xl:items-end">
          <div className="flex w-full flex-wrap items-center gap-x-1 gap-y-2 pb-1 @4xl:pb-0">
            {readOnlyView ? (
              <div className="w-full space-y-1 text-left @4xl:text-right">
                <div className="text-base md:text-lg text-gray-900">
                  <span className="font-bold">
                    {viewTab === 'spec' ? 'Спецификация №:' : viewTab === 'packing' ? 'Упаковочный лист №:' : 'Инвойс №:'}
                  </span>
                  <span className="font-semibold ml-1">
                    {form.invoiceNumber !== undefined ? form.invoiceNumber : (invoice?.invoiceNumber || '')} от {formatDate(form.date)} г.
                  </span>
                </div>
                {(viewTab === 'spec' || viewTab === 'packing') && (
                  <div className="text-base md:text-lg text-gray-900">
                    <span className="font-bold">Инвойс №:</span>
                    <span className="font-semibold ml-1">
                      {form.invoiceNumber !== undefined ? form.invoiceNumber : (invoice?.invoiceNumber || '')} от {formatDate(form.date)} г.
                    </span>
                  </div>
                )}
              </div>
            ) : (
              <>
                <div className="flex items-center gap-1">
                <label htmlFor="invoice-number" className="text-base md:text-lg font-bold text-gray-700 whitespace-nowrap shrink-0">Инвойс №:</label>
                <InvoiceFieldHint field="invoiceNumber" />
                <div className="flex flex-col">
                  <input
                    id="invoice-number"
                    type="text"
                    value={invoiceNumber}
                    aria-invalid={numberError ? true : undefined}
                    aria-describedby={numberError ? 'invoice-number-error' : undefined}
                    onChange={(e) => setForm({ ...form, invoiceNumber: e.target.value })}
                    className={`w-24 md:w-28 px-2 py-1 border rounded text-base md:text-lg font-semibold ${numberError ? 'border-red-500 bg-red-50' : 'border-gray-300'}`}
                    placeholder="Avtomatik"
                    disabled={!canEditEffective}
                  />
                  {numberError && (
                    <span id="invoice-number-error" className="text-xs text-red-600 mt-0.5">{numberError}</span>
                  )}
                </div>
                </div>

                <div className="flex items-center gap-1">
                <label htmlFor="invoice-date" className="text-base md:text-lg text-gray-700">
                  <span aria-hidden="true">от</span>
                  <span className="sr-only">Invoys sanasi</span>
                </label>
                <div className="flex flex-col">
                  <DateInput
                    id="invoice-date"
                    value={form.date}
                    onChange={(value: any) => setForm({ ...form, date: value })}
                    className={`w-32 md:w-36 px-2 py-1 border rounded text-base md:text-lg font-semibold ${dateError ? 'border-red-500 bg-red-50' : 'border-gray-300'}`}
                    required
                    errorId={dateError ? 'invoice-date-error' : undefined}
                    disabled={!canEditEffective}
                  />
                  {dateError && (
                    <span id="invoice-date-error" className="text-xs text-red-600 mt-0.5">{dateError}</span>
                  )}
                </div>

                <span className="text-base md:text-lg text-gray-700">г.</span>
                <InvoiceFieldHint field="invoiceDate" />
                </div>
              </>
            )}
          </div>

          <div className={`flex w-full flex-wrap items-center gap-1 ${readOnlyView ? '@4xl:justify-end' : ''}`}>
            <label htmlFor="invoice-contract" className="text-base md:text-lg font-bold text-gray-900">Контракт №:</label>
            {readOnlyView ? (
              <span className="text-base md:text-lg font-semibold text-gray-900">
                {selectedContract
                  ? `${selectedContract.contractNumber} от ${formatDate(selectedContract.contractDate)}`
                  : ''}
              </span>
            ) : (
              <>
                <InvoiceFieldHint field="contractSelect" />
                <select
                  id="invoice-contract"
                  value={selectedContractId}
                  onChange={(e) => handleContractSelect(e.target.value)}
                  disabled={!canEditEffective}
                  className="min-w-0 flex-1 rounded border border-gray-300 px-2 py-1 text-base font-semibold max-sm:basis-full md:text-lg"
                >
                  <option value="">Shartnoma tanlang...</option>
                  {contracts.map(contract => (
                    <option key={contract.id} value={contract.id}>
                      {contract.contractNumber} от {formatDate(contract.contractDate)} (ID: {contract.id})
                    </option>
                  ))}
                </select>
              </>
            )}

          </div>
        </div>

      </div>

    </div>
    </div>
  );
});
