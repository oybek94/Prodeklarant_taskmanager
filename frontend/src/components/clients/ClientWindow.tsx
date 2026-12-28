import { useCallback, useEffect, useRef, useState } from 'react';
import { Icon } from '@iconify/react';
import toast from 'react-hot-toast';
import { useAuth } from '../../contexts/AuthContext';
import apiClient from '../../lib/api';
import { confirmAction } from '../../lib/confirmAction';
import { apiErrorMessage } from '../../utils/apiErrorMessage';
import { formatDateOnly } from '../../utils/dateFormatting';
import { Modal } from '../common/Modal';
import { DANGER, LINK, MUTED, SECONDARY } from '../common/ui';
import TaskProcessModal from '../tasks/TaskProcessModal';
import BotLinkCard from './BotLinkCard';
import ClientContractsTab, { type ClientContractRow } from './ClientContractsTab';
import ClientFormModal from './ClientFormModal';
import ClientOverview from './ClientOverview';
import ClientTasksTab, { type MonthlyTaskCount } from './ClientTasksTab';
import ClientTransactionsTab from './ClientTransactionsTab';
import type { ClientDetail } from './clientTypes';
import ContractEditor from './ContractEditor';
import EcontractCard from './EcontractCard';
import PaymentModal from './PaymentModal';
import PortalAccessCard from './PortalAccessCard';

type Tab = 'overview' | 'contracts' | 'tasks' | 'payments' | 'links';

interface Props {
  clientId: number;
  /** Berilsa — shu shartnoma darhol tahrirlashga ochiladi */
  contractId?: number;
  /** Ma'lumotlar kelishi bilan tahrirlash oynasi ochiladi */
  startEditing?: boolean;
  onClose: () => void;
  /** Mijoz, to'lovi yoki shartnomasi o'zgardi: orqadagi ro'yxat yangilanadi */
  onChanged?: () => void;
}

/** Mijoz kartasi: Mijozlar sahifasida ham, Invoyslar ustida ham shu bitta oyna */
export default function ClientWindow({ clientId, contractId, startEditing = false, onClose, onChanged }: Props) {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';
  const [client, setClient] = useState<ClientDetail | null>(null);
  const [failure, setFailure] = useState<'missing' | 'offline' | null>(null);
  const [monthly, setMonthly] = useState<MonthlyTaskCount[]>([]);
  const [contracts, setContracts] = useState<ClientContractRow[] | null>(null);
  const [contractsFailed, setContractsFailed] = useState(false);
  const [tab, setTab] = useState<Tab>(isAdmin ? 'overview' : 'contracts');
  const [editing, setEditing] = useState(startEditing && isAdmin);
  const [paying, setPaying] = useState(false);
  /** undefined — yopiq, null — yangi shartnoma */
  const [contract, setContract] = useState<number | null | undefined>(contractId);
  const [duplicatingId, setDuplicatingId] = useState<number | null>(null);
  const [taskId, setTaskId] = useState<number | null>(null);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  const loadClient = useCallback(async () => {
    try {
      const { data } = await apiClient.get<ClientDetail>(`/clients/${clientId}`);
      if (alive.current) { setClient(data); setFailure(null); }
    } catch (err) {
      if (alive.current) setFailure((err as { response?: { status?: number } }).response?.status === 404 ? 'missing' : 'offline');
    }
  }, [clientId]);

  const loadContracts = useCallback(async () => {
    try {
      const { data } = await apiClient.get<ClientContractRow[]>(`/contracts/client/${clientId}?selectList=true`);
      if (alive.current) { setContracts(data); setContractsFailed(false); }
    } catch {
      if (alive.current) setContractsFailed(true);
    }
  }, [clientId]);

  useEffect(() => {
    void loadClient();
    void loadContracts();
    apiClient.get<MonthlyTaskCount[]>(`/clients/${clientId}/monthly-tasks`)
      .then(({ data }) => { if (alive.current) setMonthly(data); })
      .catch(() => { /* ustunli grafik chiqmaydi, ishlar ro'yxati baribir bor */ });
  }, [clientId, loadClient, loadContracts]);

  /** Bo'lim va o'rin saqlanadi: faqat raqamlar yangilanadi */
  const refresh = () => {
    void loadClient();
    void loadContracts();
    onChanged?.();
  };

  const deleteContract = async (row: ClientContractRow) => {
    if (!(await confirmAction({ title: `№ ${row.contractNumber} shartnoma o'chirilsinmi?`, message: "Uni qayta tiklab bo'lmaydi.", confirmLabel: "O'chirish" }))) return;
    try {
      await apiClient.delete(`/contracts/${row.id}`);
      toast.success("Shartnoma o'chirildi");
      refresh();
    } catch (err) {
      toast.error(apiErrorMessage(err, "Shartnoma o'chirilmadi"));
    }
  };

  const duplicateContract = async (row: ClientContractRow) => {
    if (!(await confirmAction({ title: `№ ${row.contractNumber} shartnomadan nusxa olinsinmi?`, message: "Raqami, sanasi va hamma maydonlari ko'chiriladi.", confirmLabel: 'Nusxa olish', tone: 'primary' }))) return;
    setDuplicatingId(row.id);
    try {
      await apiClient.post(`/contracts/${row.id}/duplicate`);
      toast.success('Shartnomadan nusxa olindi');
      refresh();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Nusxa olinmadi'));
    } finally {
      if (alive.current) setDuplicatingId(null);
    }
  };

  const deleteClient = async () => {
    if (!client || !(await confirmAction({ title: `«${client.name}» o'chirilsinmi?`, message: "Mijozni qayta tiklab bo'lmaydi.", confirmLabel: "O'chirish" }))) return;
    try {
      await apiClient.delete(`/clients/${client.id}`);
      toast.success("Mijoz o'chirildi");
      onChanged?.();
      onClose();
    } catch (err) {
      toast.error(apiErrorMessage(err, "Mijoz o'chirilmadi"));
    }
  };

  const tabs: { key: Tab; label: string; count?: number }[] = client ? [
    { key: 'overview', label: 'Umumiy' },
    { key: 'contracts', label: 'Shartnomalar', count: contracts?.length },
    { key: 'tasks', label: 'Ishlar', count: client.tasks.length },
    ...(isAdmin ? [{ key: 'payments', label: "To'lovlar", count: client.transactions.length }, { key: 'links', label: 'Ulanishlar' }] as const : []),
  ] : [];
  // Ishi, to'lovi yoki shartnomasi bor mijozni server baribir o'chirmaydi
  const deletable = client !== null && contracts?.length === 0 && client.tasks.length === 0 && client.transactions.length === 0;

  const body = () => {
    if (!client) {
      if (!failure) return <div role="status" aria-label="Yuklanmoqda" className="flex justify-center py-20"><Icon icon="solar:refresh-bold-duotone" className={`h-7 w-7 animate-spin ${MUTED}`} /></div>;
      return (
        <div role="alert" className="flex flex-col items-center gap-1.5 py-16 text-center">
          <Icon icon="solar:danger-circle-bold-duotone" className={`h-10 w-10 ${DANGER}`} aria-hidden="true" />
          <p className="m-0 text-[15px] font-semibold">{failure === 'missing' ? 'Bunday mijoz topilmadi' : "Mijozni yuklab bo'lmadi"}</p>
          <p className={`m-0 text-sm ${MUTED}`}>{failure === 'missing' ? "U o'chirilgan bo'lishi mumkin." : 'Internet aloqasini tekshiring.'}</p>
          {failure === 'offline' && <button type="button" onClick={() => { setFailure(null); void loadClient(); void loadContracts(); }} className={`${SECONDARY} mt-3`}>Qayta urinish</button>}
        </div>
      );
    }
    switch (tab) {
      case 'overview':
        return <ClientOverview client={client} onPay={isAdmin ? () => setPaying(true) : undefined} />;
      case 'contracts':
        return (
          <ClientContractsTab
            clientId={client.id}
            contracts={contracts}
            failed={contractsFailed}
            onRetry={() => { setContractsFailed(false); void loadContracts(); }}
            duplicatingId={duplicatingId}
            showAgreements={isAdmin || user?.role === 'MANAGER'}
            onAdd={() => setContract(null)}
            onEdit={(row) => setContract(row.id)}
            onDuplicate={duplicateContract}
            onDelete={deleteContract}
          />
        );
      case 'tasks':
        return <ClientTasksTab tasks={client.tasks} monthly={monthly} onOpenTask={setTaskId} />;
      case 'payments':
        return <ClientTransactionsTab transactions={client.transactions} onAdd={() => setPaying(true)} />;
      case 'links':
        return (
          <div className="flex flex-col gap-4">
            <PortalAccessCard clientId={client.id} className="" />
            <BotLinkCard clientId={client.id} className="" />
            <EcontractCard clientId={client.id} className="" />
          </div>
        );
    }
  };

  return (
    <>
      <Modal
        title={client?.name ?? 'Mijoz'}
        subtitle={client ? `Mijoz №${client.id}, ${formatDateOnly(client.createdAt)} dan beri` : undefined}
        icon="solar:user-id-bold-duotone"
        size="xl"
        onClose={onClose}
        cardClassName="text-[#151A22] dark:text-gray-100 sm:h-[90vh]"
        footer={client && isAdmin ? (
          <>
            {deletable && (
              <button type="button" onClick={deleteClient} className={`mr-auto h-11 px-3 text-sm font-semibold ${DANGER}`}>Mijozni o'chirish</button>
            )}
            <button type="button" onClick={() => setEditing(true)} className={SECONDARY}>
              <Icon icon="solar:pen-bold-duotone" className="h-5 w-5" aria-hidden="true" />
              Tahrirlash
            </button>
          </>
        ) : undefined}
      >
        {tabs.length > 0 && (
          <div role="group" aria-label="Mijoz bo'limlari" className="hide-scrollbar sticky -top-4 z-10 -mx-4 -mt-4 mb-4 flex gap-1 overflow-x-auto border-b border-gray-200 bg-white px-3 sm:-mx-6 sm:px-5">
            {tabs.map(({ key, label, count }) => (
              <button
                key={key}
                type="button"
                aria-pressed={tab === key}
                onClick={() => setTab(key)}
                className={`flex h-11 shrink-0 items-center gap-1.5 border-b-2 px-2.5 text-sm font-semibold whitespace-nowrap transition-colors ${tab === key ? `border-current ${LINK}` : `border-transparent hover:text-[#151A22] dark:hover:text-white ${MUTED}`}`}
              >
                {label}
                {count !== undefined && <span className="text-[13px] font-normal tabular-nums">{count}</span>}
              </button>
            ))}
          </div>
        )}
        {body()}
      </Modal>

      {client && contract !== undefined && (
        <ContractEditor key={contract ?? 'new'} clientId={client.id} clientName={client.name} contractId={contract} onClose={() => setContract(undefined)} onSaved={refresh} />
      )}
      {client && editing && (
        <ClientFormModal client={client} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); refresh(); }} />
      )}
      {client && paying && <PaymentModal client={client} onClose={() => setPaying(false)} onSaved={refresh} />}
      {taskId !== null && <TaskProcessModal taskId={taskId} onClose={() => { setTaskId(null); void loadClient(); }} />}
    </>
  );
}
