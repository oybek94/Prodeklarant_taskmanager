import React from 'react';
import { CopyIconButton } from '../CopyIconButton';
import type { Contract } from './types';
import InvoiceFieldHint from './InvoiceFieldHint';
import { PDF_LABELS } from './pdf/pdfI18n';

/** Yorliqlar PDF'dagi bilan bitta ro'yxatdan: sahifa va hujjat bir-biridan farq qilib qolmasin */
const L = PDF_LABELS.ru;

interface InvoicePartiesProps {
  selectedContractId: string;
  contracts: Contract[];
  selectedContract: Contract | undefined;
  task: any;
  isSellerShipper: boolean;
  isBuyerConsignee: boolean;
}

export const InvoiceParties: React.FC<InvoicePartiesProps> = React.memo(({
  selectedContractId,
  contracts,
  selectedContract,
  task,
  isSellerShipper,
  isBuyerConsignee,
}) => {
  const contract = contracts.find(c => c.id.toString() === selectedContractId);

  return (
    <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] gap-y-6 md:gap-y-0 md:gap-x-4 relative">

      <div className="md:pr-4">

        <h3 className="flex items-center gap-1.5 font-semibold text-gray-800 mb-2">
          {isSellerShipper ? 'Продавец/Грузоотправитель' : 'Продавец'}
          <InvoiceFieldHint field="sellerParty" />
        </h3>

        <div className="text-[15px] text-black space-y-1">

          {selectedContractId && contract ? (

            <>

              <div className="text-base font-bold text-black">

                {contract?.sellerName}

              </div>

              {contract?.sellerLegalAddress && (
                <div className="whitespace-pre-line">{contract?.sellerLegalAddress}</div>
              )}

              {(contract?.sellerInn || task?.client?.inn) && (
                <div>
                  {L.tin}: {contract?.sellerInn || task?.client?.inn}
                  {!contract?.sellerInn && task?.client?.inn && (
                    <span className="text-gray-500 text-sm"> (mijoz INN, Deklaratsiya Excel da ishlatiladi)</span>
                  )}
                </div>
              )}

              {contract?.sellerOgrn && (

                <div>{L.ogrn}: {contract?.sellerOgrn}</div>

              )}

              {contract?.sellerDetails ? (
                <div className="mt-2 text-black">
                  <div className="whitespace-pre-line">{contract?.sellerDetails}</div>
                </div>
              ) : contract?.sellerBankName && (
                <div className="mt-2">

                  <div className="text-base font-bold text-black">{L.bankDetails}</div>

                  <div>
                    {L.bank}: {contract?.sellerBankName}
                    {contract?.sellerBankSwift && (
                      <span>, SWIFT: {contract?.sellerBankSwift}</span>
                    )}
                  </div>
                  {contract?.sellerBankAddress && (

                    <div>{L.address}: {contract?.sellerBankAddress}</div>

                  )}

                  {contract?.sellerBankAccount && (

                    <div>{L.account}: {contract?.sellerBankAccount}</div>

                  )}

                  {contract?.sellerCorrespondentBank && (

                    <div className="mt-1">

                      <div>
                        {L.correspondentBank}: {contract?.sellerCorrespondentBank}
                        {contract?.sellerCorrespondentBankSwift && (
                          <span>, SWIFT: {contract?.sellerCorrespondentBankSwift}</span>
                        )}
                      </div>
                      {contract?.sellerCorrespondentBankAccount && (

                        <div>{L.corrAccount}: {contract?.sellerCorrespondentBankAccount}</div>

                      )}

                    </div>

                  )}

                </div>

              )}

            </>

          ) : (

            <>

              <div className="text-base font-bold text-black">{task?.client?.name || L.noClient}</div>

              {task?.client?.address && <div>{task.client.address}</div>}

              {task?.client?.inn && <div>{L.tin}: {task.client.inn}</div>}

              {task?.client?.phone && <div>{L.tel}: {task.client.phone}</div>}

              {task?.client?.email && <div>{L.email}: {task.client.email}</div>}

              {task?.client?.bankName && (

                <div className="mt-2">

                  <div className="text-base font-bold text-black">{L.bankDetails}</div>

                  <div>
                    {L.bank}: {task.client.bankName}
                    {task.client.bankSwift && <span>, SWIFT: {task.client.bankSwift}</span>}
                  </div>
                  {task.client.bankAddress && <div>{L.address}: {task.client.bankAddress}</div>}

                  {task.client.bankAccount && <div>{L.account}: {task.client.bankAccount}</div>}

                </div>

              )}

            </>

          )}

        </div>

        {/* Грузоотправитель — sotuvchi va yukni jo'natuvchi boshqa bo'lsa */}
        {!isSellerShipper && selectedContract?.shipperName && (
          <div className="mt-6">
            <h3 className="font-semibold text-gray-800 mb-2">Грузоотправитель/Изготовитель</h3>
            <div className="text-[15px] text-black space-y-1">
              <div className="flex items-start gap-2">
                <div className="text-base font-bold text-black">{selectedContract.shipperName}</div>
                {selectedContract.shipperName && (
                  <CopyIconButton textToCopy={selectedContract.shipperName} toastMessage="Yuk jo'natuvchi nomi nusxalandi" className="mt-[-2px]" />
                )}
              </div>
              {selectedContract.shipperAddress && (
                <div className="flex items-start gap-2">
                  <div className="whitespace-pre-line">{selectedContract.shipperAddress}</div>
                  <CopyIconButton textToCopy={selectedContract.shipperAddress} toastMessage="Yuk jo'natuvchi manzili nusxalandi" className="mt-[-2px]" />
                </div>
              )}
              {selectedContract.shipperInn && <div>{L.tin}: {selectedContract.shipperInn}</div>}
              {selectedContract.shipperOgrn && <div>{L.ogrn}: {selectedContract.shipperOgrn}</div>}
              {selectedContract.shipperDetails ? (
                <div className="mt-2">
                  <div className="whitespace-pre-line text-black">{selectedContract.shipperDetails}</div>
                </div>
              ) : (selectedContract.shipperBankName && (
                <div className="mt-2">
                  <div className="text-base font-bold text-black">{L.paymentDetails}</div>
                  <div>
                    {L.bank}: {selectedContract.shipperBankName}
                    {selectedContract.shipperBankSwift && <span>, SWIFT: {selectedContract.shipperBankSwift}</span>}
                  </div>
                  {selectedContract.shipperBankAddress && <div>{L.address}: {selectedContract.shipperBankAddress}</div>}
                  {selectedContract.shipperBankAccount && <div>{L.account}: {selectedContract.shipperBankAccount}</div>}
                </div>
              ))}
            </div>
          </div>
        )}

      </div>

      {/* Vertikal ajratuvchi chiziq */}
      <div className="hidden md:block w-[1.5px] bg-gray-400 relative">
        <div className="absolute top-[-24px] bottom-[-16px] left-0 w-full bg-gray-400"></div>
      </div>

      <div className="md:pl-4">

        <h3 className="flex items-center gap-1.5 font-semibold text-gray-800 mb-2">
          {isBuyerConsignee ? 'Покупатель/Грузополучатель' : 'Покупатель'}
          <InvoiceFieldHint field="buyerParty" />
        </h3>

        <div className="text-[15px] text-black space-y-1">

          {selectedContractId && contract ? (

            <>

              <div className="flex items-start gap-2">
                <div className="text-base font-bold text-black">
                  {contract?.buyerName}
                </div>
                {contract?.buyerName && (
                  <CopyIconButton textToCopy={contract.buyerName} toastMessage="Sotib oluvchi nomi nusxalandi" className="mt-[-2px]" />
                )}
              </div>

              {contract?.buyerAddress && (
                <div className="flex items-start gap-2">
                  <div className="whitespace-pre-line">{contract?.buyerAddress}</div>
                  <CopyIconButton textToCopy={contract.buyerAddress} toastMessage="Sotib oluvchi manzili nusxalandi" className="mt-[-2px]" />
                </div>
              )}

              {contract?.buyerInn && (
                <div>{L.tin}: {contract?.buyerInn}</div>
              )}

              {contract?.buyerOgrn && (

                <div>{L.ogrn}: {contract?.buyerOgrn}</div>

              )}

              {contract?.buyerDetails ? (
                <div className="mt-2 text-black">
                  <div className="whitespace-pre-line">{contract?.buyerDetails}</div>
                </div>
              ) : contract?.buyerBankName && (
                <div className="mt-2 text-black">
                  <div className="text-base font-bold text-black">{L.bankDetails}</div>

                  <div>
                    {L.bank}: {contract?.buyerBankName}
                    {contract?.buyerBankSwift && (
                      <span>, SWIFT: {contract?.buyerBankSwift}</span>
                    )}
                  </div>
                  {contract?.buyerBankAddress && (

                    <div>{L.address}: {contract?.buyerBankAddress}</div>

                  )}

                  {contract?.buyerBankAccount && (

                    <div>{L.account}: {contract?.buyerBankAccount}</div>

                  )}

                  {contract?.buyerCorrespondentBank && (

                    <div className="mt-1">

                      <div>
                        {L.correspondentBank}: {contract?.buyerCorrespondentBank}
                        {contract?.buyerCorrespondentBankSwift && (
                          <span>, SWIFT: {contract?.buyerCorrespondentBankSwift}</span>
                        )}
                      </div>
                      {contract?.buyerCorrespondentBankAccount && (

                        <div>{L.corrAccount}: {contract?.buyerCorrespondentBankAccount}</div>

                      )}

                    </div>

                  )}

                </div>

              )}

            </>

          ) : (

            <div className="flex items-center gap-2">
              <span className="text-base font-bold text-black">{task?.client?.name || L.noClient}</span>
              {task?.client?.name && (
                <CopyIconButton textToCopy={task.client.name} toastMessage="Sotib oluvchi nomi nusxalandi" />
              )}
            </div>

          )}

        </div>

        {/* Грузополучатель — sotib oluvchi va yukni qabul qiluvchi boshqa bo'lsa */}
        {!isBuyerConsignee && selectedContract?.consigneeName && (
          <div className="mt-6">
            <h3 className="font-semibold text-gray-800 mb-2">Грузополучатель</h3>
            <div className="text-[15px] text-black space-y-1">
              <div className="text-base font-bold text-black">{selectedContract.consigneeName}</div>
              {selectedContract.consigneeAddress && <div>{selectedContract.consigneeAddress}</div>}
              {selectedContract.consigneeInn && <div>{L.tin}: {selectedContract.consigneeInn}</div>}
              {selectedContract.consigneeOgrn && <div>{L.ogrn}: {selectedContract.consigneeOgrn}</div>}
              {selectedContract.consigneeDetails ? (
                <div className="mt-2">
                  <div className="whitespace-pre-line text-black">{selectedContract.consigneeDetails}</div>
                </div>
              ) : (selectedContract.consigneeBankName && (
                <div className="mt-2">
                  <div className="text-base font-bold text-black">{L.paymentDetails}</div>
                  <div>
                    {L.bank}: {selectedContract.consigneeBankName}
                    {selectedContract.consigneeBankSwift && <span>, SWIFT: {selectedContract.consigneeBankSwift}</span>}
                  </div>
                  {selectedContract.consigneeBankAddress && <div>{L.address}: {selectedContract.consigneeBankAddress}</div>}
                  {selectedContract.consigneeBankAccount && <div>{L.account}: {selectedContract.consigneeBankAccount}</div>}
                </div>
              ))}
            </div>
          </div>
        )}

      </div>

    </div>
  );
});
