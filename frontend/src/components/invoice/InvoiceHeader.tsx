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
  const invoiceNumber: string = form.invoiceNumber !== undefined ? form.invoiceNumber : (invoice?.invoiceNumber || '');
  // Band raqam va kelajakdagi sana darhol, bo'sh maydon esa saqlashga uringandan keyin aytiladi
  const numberError = invoiceNumberWarning ?? (showItemErrors && !String(invoiceNumber).trim() ? 'Raqamni kiriting' : null);
  const dateError = form.date || showItemErrors ? getDateProblem(form.date, invoice?.date) : null;
  return (
    <div className="flex flex-col md:flex-row justify-between items-start md:items-center w-full mb-0 invoice-header gap-3 md:gap-4">

      {/* Left: Document title */}

      <div className="flex-1 min-w-0 md:pr-4">

        <h1 className="text-2xl md:text-5xl font-bold text-gray-800 dark:text-gray-100 mb-0 md:mb-6">
          {viewTab === 'invoice'
            ? 'Инвойс'
            : viewTab === 'spec'
              ? 'Спецификaция'
              : 'Упаковочный лист'}
        </h1>

      </div>

      {/* Middle: Company Logo */}
      <div className="flex shrink-0 justify-center md:px-4">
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

      <div className="flex-1 min-w-0 md:pl-4 w-full md:w-auto">

        <div className="space-y-1 md:mb-4 flex flex-col items-start md:items-end">
          <div className="flex flex-wrap md:flex-nowrap items-center gap-1 md:whitespace-nowrap w-full pb-1 md:pb-0">
            {(isPdfMode || viewTab === 'spec' || viewTab === 'packing') ? (
              <div className="space-y-1 text-left md:text-right">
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

                <label htmlFor="invoice-date" className="text-base md:text-lg text-gray-700">
                  <span aria-hidden="true">от</span>
                  <span className="sr-only">Invoys sanasi</span>
                </label>
                <div className="flex flex-col">
                  <DateInput
                    id="invoice-date"
                    value={form.date}
                    onChange={(value: any) => setForm({ ...form, date: value })}
                    className={`w-28 md:w-36 px-2 py-1 border rounded text-base md:text-lg font-semibold ${dateError ? 'border-red-500 bg-red-50' : 'border-gray-300'}`}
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
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1 w-full md:w-auto">
            <label htmlFor="invoice-contract" className="text-base md:text-lg font-bold text-gray-900">Контракт №:</label>
            {(isPdfMode || viewTab === 'spec' || viewTab === 'packing') ? (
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
                  className="flex-1 min-w-0 px-2 py-1 border border-gray-300 rounded text-base md:text-lg font-semibold"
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
  );
});
