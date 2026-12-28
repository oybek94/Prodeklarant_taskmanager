import { useEffect, useState } from 'react';
import { Icon } from '@iconify/react';
import { Link } from 'react-router-dom';
import { listAgreements } from '../../features/serviceAgreement/api';
import { STATUS_LABEL, type ServiceAgreement } from '../../features/serviceAgreement/types';
import { formatDateOnly } from '../../utils/dateFormatting';
import { DANGER, FIELD, LINK, MUTED, PRIMARY, SECONDARY } from '../common/ui';

export interface ClientContractRow {
  id: number;
  contractNumber: string;
  contractDate: string;
  sellerName: string;
  buyerName: string;
  consigneeName?: string | null;
  destinationCountry?: string | null;
  contractCurrency?: string | null;
  /** Invoysi bor shartnomani server o'chirmaydi */
  invoicesCount?: number;
}

interface ClientContractsTabProps {
  clientId: number;
  /** null — hali yuklanmagan */
  contracts: ClientContractRow[] | null;
  failed: boolean;
  onRetry: () => void;
  /** Xizmat shartnomalari faqat admin va menejerga ochiq */
  showAgreements: boolean;
  onAdd: () => void;
  onEdit: (contract: ClientContractRow) => void;
  onDuplicate: (contract: ClientContractRow) => void;
  onDelete: (contract: ClientContractRow) => void;
}

const LIST = 'm-0 list-none divide-y divide-[#E3E6EB] overflow-hidden rounded-2xl border border-[#E3E6EB] bg-white p-0 dark:divide-gray-700 dark:border-gray-700 dark:bg-gray-800';
const SEARCH_FROM = 5;

export default function ClientContractsTab({ clientId, contracts, failed, onRetry, showAgreements, onAdd, onEdit, onDuplicate, onDelete }: ClientContractsTabProps) {
  const [query, setQuery] = useState('');
  const [agreements, setAgreements] = useState<ServiceAgreement[] | 'failed'>([]);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!showAgreements) return;
    let stale = false;
    listAgreements({ clientId, limit: 100 })
      .then(({ items }) => { if (!stale) setAgreements(items); })
      .catch(() => { if (!stale) setAgreements('failed'); });
    return () => { stale = true; };
  }, [clientId, showAgreements, attempt]);

  const addButton = (
    <button type="button" onClick={onAdd} className={PRIMARY}>
      <Icon icon="solar:add-circle-bold-duotone" className="h-5 w-5" aria-hidden="true" />
      Shartnoma qo'shish
    </button>
  );
  const needle = query.trim().toLowerCase();
  const shown = (contracts ?? []).filter((c) => [c.contractNumber, c.sellerName, c.buyerName, c.consigneeName, c.destinationCountry].some((value) => value?.toLowerCase().includes(needle)));

  const contractList = () => {
    if (failed) {
      return (
        <div role="alert" className="flex flex-col items-center gap-3 px-4 py-14 text-center">
          <p className="m-0 text-[15px] font-semibold">Shartnomalarni yuklab bo'lmadi</p>
          <button type="button" onClick={onRetry} className={SECONDARY}>Qayta urinish</button>
        </div>
      );
    }
    if (!contracts) return <div role="status" aria-label="Yuklanmoqda" className="flex justify-center py-14"><Icon icon="solar:refresh-bold-duotone" className={`h-7 w-7 animate-spin ${MUTED}`} /></div>;
    if (contracts.length === 0) {
      return (
        <div className="flex flex-col items-center gap-1.5 px-4 py-14 text-center">
          <Icon icon="solar:document-add-bold-duotone" className={`h-10 w-10 ${MUTED}`} aria-hidden="true" />
          <p className="m-0 mb-3 text-[15px] font-semibold">Hali shartnoma yo'q</p>
          {addButton}
        </div>
      );
    }
    return (
      <>
        <div className="flex flex-wrap items-center justify-between gap-3">
          {contracts.length >= SEARCH_FROM
            ? <input type="search" aria-label="Shartnoma qidirish" placeholder="Raqam, sotuvchi, xaridor yoki davlat" value={query} onChange={(e) => setQuery(e.target.value)} className={`${FIELD} min-w-0 flex-1 basis-56`} />
            : <p className={`m-0 text-sm ${MUTED}`}>{contracts.length} ta shartnoma</p>}
          {addButton}
        </div>
        {shown.length === 0 ? <p className={`m-0 py-10 text-center text-sm ${MUTED}`}>«{query}» bo'yicha shartnoma topilmadi</p> : (
          <ul className={LIST}>
            {shown.map((contract) => (
              <li key={contract.id} className="flex flex-wrap items-center gap-x-2 pr-2 sm:flex-nowrap">
                <button type="button" onClick={() => onEdit(contract)} className="min-w-0 flex-1 basis-60 px-4 py-3 text-left transition-colors hover:bg-[#F4F6F9] dark:hover:bg-gray-700">
                  <span className="flex flex-wrap items-baseline gap-x-2 text-sm">
                    <span className="font-semibold">№ {contract.contractNumber}</span>
                    <span className={`text-[13px] tabular-nums ${MUTED}`}>{[formatDateOnly(contract.contractDate), contract.contractCurrency, contract.destinationCountry, contract.invoicesCount ? `${contract.invoicesCount} ta invoys` : null].filter(Boolean).join(' · ')}</span>
                  </span>
                  <span className={`mt-0.5 block text-[13px] [overflow-wrap:anywhere] ${MUTED}`}>{contract.sellerName} → {contract.buyerName}</span>
                </button>
                <div className="flex shrink-0 max-sm:pb-2 max-sm:pl-2.5">
                  <IconButton icon="solar:copy-bold-duotone" label={`№ ${contract.contractNumber}: nusxa olish`} onClick={() => onDuplicate(contract)} />
                  {contract.invoicesCount
                    ? <span className="w-11 max-sm:hidden" />
                    : <IconButton icon="solar:trash-bin-trash-bold-duotone" label={`№ ${contract.contractNumber}: o'chirish`} danger onClick={() => onDelete(contract)} />}
                </div>
              </li>
            ))}
          </ul>
        )}
      </>
    );
  };

  return (
    <div className="flex flex-col gap-3">
      {contractList()}
      {agreements === 'failed' ? (
        <div role="alert" className={`mt-3 flex flex-wrap items-center gap-x-3 text-sm ${MUTED}`}>
          Xizmat shartnomalarini yuklab bo'lmadi.
          <button type="button" onClick={() => setAttempt((n) => n + 1)} className={`h-11 font-semibold ${LINK}`}>Qayta urinish</button>
        </div>
      ) : agreements.length > 0 && (
        <section className="mt-3">
          <h3 className="m-0 mb-2 text-[15px] font-bold">Xizmat shartnomalari</h3>
          <ul className={LIST}>
            {agreements.map((agreement) => (
              <li key={agreement.id} className="flex flex-wrap items-center justify-between gap-x-3 px-4 py-3 text-sm">
                <Link to={`/shartnomalar/${agreement.id}`} className={`font-semibold hover:underline ${LINK}`}>№ {agreement.agreementNumber}</Link>
                <span className={`text-[13px] ${MUTED}`}>{formatDateOnly(agreement.agreementDate)} · {STATUS_LABEL[agreement.status]}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function IconButton({ icon, label, danger, onClick }: { icon: string; label: string; danger?: boolean; onClick: () => void }) {
  return (
    <button type="button" title={label} aria-label={label} onClick={onClick} className={`flex h-11 w-11 items-center justify-center rounded-xl transition-colors hover:bg-[#F4F6F9] dark:hover:bg-gray-700 ${danger ? DANGER : MUTED}`}>
      <Icon icon={icon} className="h-5 w-5" aria-hidden="true" />
    </button>
  );
}
