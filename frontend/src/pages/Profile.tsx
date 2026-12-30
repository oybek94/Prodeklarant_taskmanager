import { useState, type ReactNode } from 'react';
import { Icon } from '@iconify/react';
import { Link, useParams } from 'react-router-dom';
import { ResourceBody } from '../components/common/ResourceCard';
import { CARD, LINK, MUTED, SECONDARY } from '../components/common/ui';
import { useResource } from '../components/common/useResource';
import { ActivityCard } from '../components/profile/ActivityCard';
import { BalanceCard } from '../components/profile/BalanceCard';
import { BonusCard } from '../components/profile/BonusCard';
import { MedalsCard } from '../components/profile/MedalsCard';
import { greeting, realEmail } from '../components/profile/profileText';
import { WorkCard } from '../components/profile/WorkCard';
import { GoalCard } from '../components/year/YearLinks';
import { OnlineMark } from '../components/workers/OnlineMark';
import { initials, ROLE_META, roleLabel } from '../components/workers/roles';
import { WorkerWindow, type EditableWorker } from '../components/workers/WorkerWindow';
import { changeWorkerActive } from '../components/workers/workerStatus';
import { useAuth } from '../contexts/AuthContext';
import { usePresence } from '../hooks/usePresence';

const PAGE = 'mx-auto flex w-full max-w-[1280px] flex-col gap-4 text-[#151A22] dark:text-gray-100';

interface HeaderProps {
  name: string;
  role: string;
  overline?: string;
  /** Rol yonidagi ma'lumotlar: filial, email, onlayn */
  details: ReactNode;
  archived?: boolean;
  actions?: ReactNode;
}

function Header({ name, role, overline, details, archived, actions }: HeaderProps) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-4">
      <div className="flex min-w-0 items-center gap-4">
        <span aria-hidden="true" className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-[#E9EDF2] text-xl font-bold text-[#004E98] dark:bg-gray-700 dark:text-[#A9CEF5]">{initials(name)}</span>
        <div className="min-w-0">
          {overline && <p className={`m-0 text-sm ${MUTED}`}>{overline}</p>}
          <h1 className="m-0 text-[26px] leading-8 font-bold tracking-tight [overflow-wrap:anywhere]">{name}</h1>
          <div className={`mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm ${MUTED}`}>
            <span className={`inline-flex h-7 items-center rounded-full px-3 text-xs font-semibold ${ROLE_META[role]?.chip ?? 'bg-gray-100 text-gray-800'}`}>{roleLabel(role)}</span>
            {archived && <span className="inline-flex h-7 items-center gap-1.5 rounded-full bg-amber-100 px-3 text-xs font-semibold text-amber-900 dark:bg-amber-500/15 dark:text-amber-300"><Icon icon="solar:archive-bold-duotone" className="h-4 w-4" aria-hidden="true" />Arxivda</span>}
            {details}
          </div>
        </div>
      </div>
      {actions && <div className="flex flex-wrap gap-2 max-sm:w-full max-sm:[&>button]:flex-1">{actions}</div>}
    </header>
  );
}

function Sections({ workerId, role, own = false }: { workerId: number; role: string; own?: boolean }) {
  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
      <div className="flex min-w-0 flex-col gap-4">
        <BalanceCard workerId={workerId} isAdminWorker={role === 'ADMIN'} />
        <WorkCard workerId={workerId} />
        <ActivityCard workerId={workerId} />
      </div>
      <div className="flex min-w-0 flex-col gap-4">
        {role !== 'ADMIN' && <GoalCard workerId={workerId} own={own} />}
        <BonusCard workerId={workerId} />
        <MedalsCard workerId={workerId} />
      </div>
    </div>
  );
}

const Detail = ({ icon, children }: { icon: string; children: ReactNode }) => (
  <span className="inline-flex min-w-0 items-center gap-1.5 [overflow-wrap:anywhere]"><Icon icon={icon} className="h-4 w-4 shrink-0" aria-hidden="true" />{children}</span>
);

function OwnProfile() {
  const { user } = useAuth();
  const branches = useResource<{ id: number; name: string }[]>('/branches');
  if (!user) return null;
  const branch = branches.data?.find(({ id }) => id === user.branchId)?.name;
  const email = realEmail(user.email);
  return (
    <div className={PAGE}>
      <Header
        name={user.name}
        role={user.role}
        overline={greeting(new Date().getHours())}
        details={<>{branch && <Detail icon="solar:map-point-bold-duotone">{branch}</Detail>}{email && <Detail icon="solar:letter-bold-duotone">{email}</Detail>}</>}
      />
      <Sections workerId={user.id} role={user.role} own />
    </div>
  );
}

/** Admin xodimning sahifasini ko'radi */
function WorkerProfile({ workerId }: { workerId: number }) {
  const resource = useResource<EditableWorker & { active: boolean }>(`/users/${workerId}`);
  const { user } = useAuth();
  const { onlineUsers } = usePresence();
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);

  const setActive = async (worker: EditableWorker, active: boolean) => {
    setBusy(true);
    if (await changeWorkerActive(worker, active)) resource.reload();
    setBusy(false);
  };

  return (
    <div className={PAGE}>
      <Link to="/workers" className={`inline-flex min-h-11 items-center gap-1.5 self-start text-sm font-medium ${LINK}`}>
        <Icon icon="solar:alt-arrow-left-bold-duotone" className="h-4 w-4" aria-hidden="true" />Xodimlar
      </Link>
      <ResourceBody title="Xodim" resource={resource}>
        {(worker) => {
          const email = worker.googleEmail || realEmail(worker.email);
          return (
            <div className="flex flex-col gap-4">
              <Header
                name={worker.name}
                role={worker.role}
                archived={!worker.active}
                details={(
                  <>
                    {worker.active && onlineUsers.length > 0 && <OnlineMark online={onlineUsers.some(({ id }) => id === workerId)} />}
                    {worker.branch && <Detail icon="solar:map-point-bold-duotone">{worker.branch.name}</Detail>}
                    {worker.phone && <Detail icon="solar:phone-bold-duotone">{worker.phone}</Detail>}
                    {email && <Detail icon="solar:letter-bold-duotone">{email}</Detail>}
                  </>
                )}
                actions={(
                  <>
                    <button type="button" onClick={() => setEditing(true)} className={SECONDARY}><Icon icon="solar:pen-bold-duotone" className="h-[18px] w-[18px]" aria-hidden="true" />Tahrirlash</button>
                    {/* Admin o'zini arxivlay olmaydi: tizim ochilmay qolardi */}
                    {workerId !== user?.id && (
                      <button type="button" disabled={busy} onClick={() => void setActive(worker, !worker.active)} className={SECONDARY}>
                        <Icon icon={worker.active ? 'solar:archive-down-bold-duotone' : 'solar:restart-bold-duotone'} className="h-[18px] w-[18px]" aria-hidden="true" />
                        {worker.active ? 'Arxivlash' : 'Arxivdan qaytarish'}
                      </button>
                    )}
                  </>
                )}
              />
              <Sections workerId={workerId} role={worker.role} />
              {editing && <WorkerWindow worker={worker} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); resource.reload(); }} />}
            </div>
          );
        }}
      </ResourceBody>
    </div>
  );
}

function Message({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className={PAGE}>
      <section className={`${CARD} flex flex-col items-center gap-3 py-14! text-center`}>
        <Icon icon="solar:lock-keyhole-bold-duotone" className={`h-10 w-10 ${MUTED}`} aria-hidden="true" />
        <h1 className="m-0 text-xl font-bold">{title}</h1>
        {children}
      </section>
    </div>
  );
}

/** Bitta savolga javob beradi: qancha ishlandi, qancha olindi, qancha qoldi */
export default function Profile() {
  const { user } = useAuth();
  const { id } = useParams<{ id: string }>();
  if (id === undefined) return <OwnProfile />;
  if (user?.role !== 'ADMIN') {
    if (id === String(user?.id)) return <OwnProfile />;
    return (
      <Message title="Bu sahifani ko'rishga ruxsat yo'q">
        <p className={`m-0 text-sm ${MUTED}`}>Boshqa xodimning ish haqini faqat admin ko'radi.</p>
        <Link to="/profile" className={SECONDARY}>O'z profilim</Link>
      </Message>
    );
  }
  if (!/^\d+$/.test(id)) return <Message title="Xodim topilmadi"><Link to="/workers" className={SECONDARY}>Xodimlar ro'yxati</Link></Message>;
  return <WorkerProfile key={id} workerId={Number(id)} />;
}
