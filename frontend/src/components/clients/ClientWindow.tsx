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
import { dialNumber } from '../leads/leadCall';
import TaskProcessModal from '../tasks/TaskProcessModal';
import BotLinkCard from './BotLinkCard';
import ClientContractsTab, { type ClientContractRow } from './ClientContractsTab';
import ClientFormModal from './ClientFormModal';
import ClientOverview from './ClientOverview';
import ClientTasksTab from './ClientTasksTab';
import ClientTransactionsTab from './ClientTransactionsTab';
import type { ClientDetail, ClientPayment } from './clientTypes';
import ContractEditor from './ContractEditor';
import EcontractCard from './EcontractCard';
import PaymentModal from './PaymentModal';
import PortalAccessCard from './PortalAccessCard';

type Tab = 'overview' | 'contracts' | 'tasks' | 'payments' | 'links';

interface Props {
  clientId: number;
  /** Ro'yxatdan ma'lum bo'lsa: ma'lumot kelguncha ham sarlavhada mijozning nomi turadi */
  clientName?: string;
  /** Faqat tahrirlash formasi ochiladi; yopilganda ham, saqlanganda ham chaqirgan joyga qaytiladi */
  startEditing?: boolean;
  onClose: () => void;
  /** Mijoz, to'lovi yoki shartnomasi o'zgardi: orqadagi ro'yxat yangilanadi */
  onChanged?: () => void;
}

/** Mijoz kartasi: Mijozlar sahifasida ham, Invoyslar ustida ham shu bitta oyna */
export default function ClientWindow({ clientId, clientName, startEditing = false, onClose, onChanged }: Props) {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';
  const [client, setClient] = useState<ClientDetail | null>(null);
  const [failure, setFailure] = useState<'missing' | 'offline' | null>(null);
  const [contracts, setContracts] = useState<ClientContractRow[] | null>(null);
  const [contractsFailed, setContractsFailed] = useState(false);
  const [tab, setTab] = useState<Tab>(isAdmin ? 'overview' : 'contracts');
  /** Ochib ko'rilgan bo'limlar yopilmaydi, yashirinadi: qidiruv, filtr va bir marta ko'rinadigan parol joyida qoladi */
  const [visited, setVisited] = useState<readonly Tab[]>([tab]);
  const [editing, setEditing] = useState(false);
  /** Ochiq to'lov oynasi: yangi to'lov yoki ro'yxatdagisini tuzatish */
  const [paying, setPaying] = useState<'new' | ClientPayment | null>(null);
  /** Ochiq shartnoma oynasi: `id: null` — yangi shartnoma, `copyOf` berilsa o'shaning nusxasi */
  const [contract, setContract] = useState<{ id: number | null; copyOf?: number } | null>(null);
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
    if (!startEditing) void loadContracts();
  }, [startEditing, loadClient, loadContracts]);

  const reload = () => {
    void loadClient();
    void loadContracts();
  };
  /** Bo'lim va o'rin saqlanadi: faqat raqamlar yangilanadi */
  const refresh = () => {
    reload();
    onChanged?.();
  };
  const openTab = (next: Tab) => {
    setTab(next);
    setVisited((prev) => (prev.includes(next) ? prev : [...prev, next]));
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

  /** Yangilash uzilgan, ekranda oldingi raqamlar turibdi */
  const stale = client !== null && (failure !== null || (contractsFailed && contracts !== null));

  const panel = (key: Tab, loaded: ClientDetail) => {
    switch (key) {
      case 'overview':
        return <ClientOverview client={loaded} onPay={isAdmin ? () => setPaying('new') : undefined} />;
      case 'contracts':
        return (
          <ClientContractsTab
            clientId={loaded.id}
            contracts={contracts}
            failed={contractsFailed && contracts === null}
            onRetry={() => { setContractsFailed(false); void loadContracts(); }}
            showAgreements={isAdmin || user?.role === 'MANAGER'}
            onAdd={() => setContract({ id: null })}
            onEdit={({ id }) => setContract({ id })}
            onDuplicate={(row) => setContract({ id: null, copyOf: row.id })}
            onDelete={deleteContract}
          />
        );
      case 'tasks':
        return <ClientTasksTab tasks={loaded.tasks} onOpenTask={setTaskId} />;
      case 'payments':
        return <ClientTransactionsTab transactions={loaded.transactions} onAdd={() => setPaying('new')} onEdit={setPaying} />;
      case 'links':
        return (
          <div className="flex flex-col gap-4">
            <PortalAccessCard clientId={loaded.id} />
            <BotLinkCard clientId={loaded.id} />
            <EcontractCard clientId={loaded.id} />
          </div>
        );
    }
  };

  if (startEditing && client) {
    return <ClientFormModal client={client} onClose={onClose} onSaved={() => { onChanged?.(); onClose(); }} />;
  }

  return (
    <>
      <Modal
        title={client?.name ?? clientName ?? 'Mijoz'}
        subtitle={client ? `Mijoz №${client.id}, ${formatDateOnly(client.createdAt)} dan beri` : undefined}
        icon="solar:user-id-bold-duotone"
        size={startEditing ? 'lg' : 'xl'}
        scrollKey={tab}
        onClose={onClose}
        cardClassName={`text-[#151A22] dark:text-gray-100 ${startEditing ? '' : 'sm:h-[90vh]'}`}
        footer={client && (isAdmin || client.phone) ? (
          <>
            {deletable && isAdmin && (
              <button type="button" onClick={deleteClient} className={`h-11 px-3 text-sm font-semibold sm:mr-auto ${DANGER}`}>Mijozni o'chirish</button>
            )}
            {client.phone && (
              <a href={`tel:${dialNumber(client.phone)}`} target="_top" rel="noopener noreferrer" aria-label={`Qo'ng'iroq qilish: ${client.phone}`} className={`${SECONDARY} lg:hidden`}>
                <Icon icon="solar:phone-bold-duotone" className="h-5 w-5" aria-hidden="true" />
                Qo'ng'iroq
              </a>
            )}
            {isAdmin && (
              <button type="button" onClick={() => setEditing(true)} className={SECONDARY}>
                <Icon icon="solar:pen-bold-duotone" className="h-5 w-5" aria-hidden="true" />
                <span className="sm:hidden">Tahrirlash</span>
                <span className="max-sm:hidden">Mijozni tahrirlash</span>
              </button>
            )}
          </>
        ) : undefined}
      >
        {client ? (
          <>
            {/* Telefonda besh bo'lim ham bir qatorga sig'adi: sonlari u yerda ko'rsatilmaydi */}
            <div role="group" aria-label="Mijoz bo'limlari" className="hide-scrollbar sticky -top-4 z-10 -mx-4 -mt-4 mb-4 flex overflow-x-auto border-b border-gray-200 bg-white px-1.5 max-sm:justify-between sm:-mx-6 sm:gap-1 sm:px-5">
              {tabs.map(({ key, label, count }) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={tab === key}
                  onClick={(e) => { openTab(key); e.currentTarget.scrollIntoView?.({ block: 'nearest', inline: 'center' }); }}
                  className={`flex h-11 shrink-0 items-center gap-1.5 border-b-2 px-[5px] text-sm font-semibold whitespace-nowrap transition-colors sm:px-2.5 ${tab === key ? `border-current ${LINK}` : `border-transparent hover:text-[#151A22] dark:hover:text-white ${MUTED}`}`}
                >
                  {label}
                  {count !== undefined && <span className="text-[13px] font-normal tabular-nums max-sm:hidden">{count}</span>}
                </button>
              ))}
            </div>
            {stale && (
              <div role="alert" className="mb-4 flex flex-wrap items-center justify-between gap-x-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-1.5 text-sm text-amber-900">
                Yangilab bo'lmadi: raqamlar eski bo'lishi mumkin.
                <button type="button" onClick={reload} className="h-11 font-semibold underline underline-offset-2">Qayta urinish</button>
              </div>
            )}
            {tabs.filter(({ key }) => visited.includes(key)).map(({ key }) => <div key={key} hidden={key !== tab}>{panel(key, client)}</div>)}
          </>
        ) : failure ? (
          <div role="alert" className="flex flex-col items-center gap-1.5 py-16 text-center">
            <Icon icon="solar:danger-circle-bold-duotone" className={`h-10 w-10 ${DANGER}`} aria-hidden="true" />
            <p className="m-0 text-[15px] font-semibold">{failure === 'missing' ? 'Bunday mijoz topilmadi' : "Mijozni yuklab bo'lmadi"}</p>
            <p className={`m-0 text-sm ${MUTED}`}>{failure === 'missing' ? "U o'chirilgan bo'lishi mumkin." : 'Internet aloqasini tekshiring.'}</p>
            {failure === 'offline' && <button type="button" onClick={() => { setFailure(null); reload(); }} className={`${SECONDARY} mt-3`}>Qayta urinish</button>}
          </div>
        ) : (
          <div role="status" aria-label="Yuklanmoqda" className="flex justify-center py-20"><Icon icon="solar:refresh-bold-duotone" className={`h-7 w-7 animate-spin ${MUTED}`} /></div>
        )}
      </Modal>

      {client && contract && (
        <ContractEditor clientId={client.id} clientName={client.name} contractId={contract.id} copyOf={contract.copyOf} onClose={() => setContract(null)} onSaved={refresh} />
      )}
      {client && editing && (
        <ClientFormModal client={client} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); refresh(); }} />
      )}
      {client && paying && <PaymentModal client={client} payment={paying === 'new' ? undefined : paying} onClose={() => setPaying(null)} onSaved={refresh} />}
      {taskId !== null && <TaskProcessModal taskId={taskId} onClose={() => { setTaskId(null); void loadClient(); }} />}
    </>
  );
}
