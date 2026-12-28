import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Icon } from '@iconify/react';
import toast from 'react-hot-toast';
import apiClient from '../lib/api';
import { confirmAction } from '../lib/confirmAction';
import { useAuth } from '../contexts/AuthContext';
import { apiErrorMessage } from '../utils/apiErrorMessage';
import { playSuccessSound } from '../utils/sound';
import { useLeaveGuard } from '../utils/useLeaveGuard';
import LeadCallCard from '../components/leads/LeadCallCard';
import LeadFormModal from '../components/leads/LeadFormModal';
import LeadHistory from '../components/leads/LeadHistory';
import LeadInfo from '../components/leads/LeadInfo';
import { dialNumber, nextCall } from '../components/leads/leadCall';
import { canDeleteLead, stageOf, type Lead, type LeadActivity, type LeadFull } from '../components/leads/leadStages';
import { CARD, DANGER, LINK, MUTED, PRIMARY, SECONDARY } from '../components/leads/leadUi';
import { filterParams, loadView } from '../components/leads/leadView';

const QUEUE_LIMIT = 100;

/** Bugungi qo'ng'iroqlar navbati: sahifa ochilganda bir marta olinadi — natija saqlangach ham keyingi lid adashmaydi */
export default function LeadDetail() {
  const { id = '' } = useParams<{ id: string }>();
  const [queue, setQueue] = useState<number[]>([]);
  useEffect(() => {
    // Ro'yxatdagi filtr (sotuvchi, viloyat) saqlanadi; qidiruv emas — u odatda shu bitta lidni topish uchun yozilgan
    const params = { ...filterParams({ ...loadView(null), search: '' }), reminder: 'due', limit: QUEUE_LIMIT };
    apiClient.get('/leads', { params })
      .then(({ data }) => setQueue(data.data.map((lead: Lead) => lead.id)))
      .catch(() => { /* navbat ko'rsatilmaydi, lid sahifasi ishlayveradi */ });
  }, []);
  return <LeadPage key={id} id={id} queue={queue} />;
}

function LeadPage({ id, queue }: { id: string; queue: number[] }) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [lead, setLead] = useState<LeadFull | null>(null);
  const [failure, setFailure] = useState<'missing' | 'offline' | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [editing, setEditing] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [sending, setSending] = useState(false);
  const allowLeave = useLeaveGuard(dirty, "Qo'ng'iroq natijasi saqlanmagan");
  const isAdmin = user?.role === 'ADMIN';

  useEffect(() => {
    let stale = false;
    apiClient.get<LeadFull>(`/leads/${id}`)
      .then(({ data }) => { if (!stale) setLead(data); })
      .catch((err) => { if (!stale) setFailure(err?.response?.status === 404 ? 'missing' : 'offline'); });
    return () => { stale = true; };
  }, [id, attempt]);

  const openClientForm = useCallback((leadData: LeadFull) => {
    allowLeave();
    navigate('/clients/new', { state: { openAddForm: true, fromLead: true, leadData } });
  }, [allowLeave, navigate]);

  const back = (
    <Link to="/leads" className={`inline-flex h-11 items-center gap-1.5 text-sm font-semibold ${LINK}`}>
      <Icon icon="solar:arrow-left-bold-duotone" className="h-5 w-5" aria-hidden="true" />
      Lidlar
    </Link>
  );

  if (!lead) {
    return (
      <div className="mx-auto max-w-6xl text-[#151A22] dark:text-gray-100">
        {back}
        {failure ? (
          <div role="alert" className="flex flex-col items-center gap-1.5 px-4 py-14 text-center">
            <Icon icon={failure === 'missing' ? 'solar:magnifer-bold-duotone' : 'solar:danger-circle-bold-duotone'} className={`h-10 w-10 ${failure === 'missing' ? MUTED : DANGER}`} aria-hidden="true" />
            <p className="m-0 text-[15px] font-semibold">{failure === 'missing' ? 'Lid topilmadi' : "Lidni yuklab bo'lmadi"}</p>
            <p className={`m-0 max-w-sm text-sm ${MUTED}`}>{failure === 'missing' ? "U o'chirilgan bo'lishi mumkin." : 'Internet aloqasini tekshiring.'}</p>
            {failure === 'offline' && <button type="button" onClick={() => { setFailure(null); setAttempt((n) => n + 1); }} className={`${SECONDARY} mt-3`}>Qayta urinish</button>}
          </div>
        ) : (
          <div role="status" aria-label="Yuklanmoqda" className="flex justify-center py-16"><Icon icon="solar:refresh-bold-duotone" className={`h-7 w-7 animate-spin ${MUTED}`} /></div>
        )}
      </div>
    );
  }

  const handleSendReminder = async () => {
    setSending(true);
    try {
      await apiClient.post(`/leads/${lead.id}/send-reminder`);
      playSuccessSound();
      toast.success('Telegram guruhiga yuborildi');
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Telegram guruhiga yuborilmadi'));
    } finally {
      setSending(false);
    }
  };

  const handleDeleteActivity = async (activity: LeadActivity) => {
    if (!(await confirmAction({ title: "Yozuv o'chirilsinmi?", message: "Uni qayta tiklab bo'lmaydi.", confirmLabel: "O'chirish" }))) return;
    try {
      await apiClient.delete(`/leads/${lead.id}/activities/${activity.id}`);
      setLead((prev) => prev && { ...prev, activities: prev.activities.filter((other) => other.id !== activity.id) });
      toast.success("Yozuv o'chirildi");
    } catch (err) {
      toast.error(apiErrorMessage(err, "Yozuv o'chirilmadi"));
    }
  };

  const handleDelete = async () => {
    if (!(await confirmAction({ title: "Lid o'chirilsinmi?", message: "Lid tarixi bilan birga o'chadi, uni qayta tiklab bo'lmaydi.", confirmLabel: "O'chirish" }))) return;
    try {
      await apiClient.delete(`/leads/${lead.id}`);
      toast.success("Lid o'chirildi");
      navigate('/leads', { replace: true });
    } catch (err) {
      toast.error(apiErrorMessage(err, "Lid o'chirilmadi"));
    }
  };

  const place = queue.indexOf(lead.id);
  const nextId = place >= 0 ? queue[place + 1] : undefined;
  const call = nextCall(lead, new Date());
  const stage = stageOf(lead.stage);
  const who = [lead.contactPerson, lead.district, lead.region].filter(Boolean).join(', ');

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-4 pb-10 text-[#151A22] dark:text-gray-100 lg:pb-0">
      <div className="flex items-center justify-between gap-3">
        {back}
        {place >= 0 && (
          <div className="flex items-center gap-3">
            <span className={`text-[13px] tabular-nums ${MUTED}`}><span className="max-sm:sr-only">Bugungi navbat: </span>{place + 1} / {queue.length}</span>
            {nextId !== undefined && (
              <button type="button" onClick={() => navigate(`/leads/${nextId}`)} className={SECONDARY}>
                Keyingi lid
                <Icon icon="solar:arrow-right-bold-duotone" className="h-5 w-5" aria-hidden="true" />
              </button>
            )}
          </div>
        )}
      </div>

      <header className={`${CARD} flex flex-col gap-4 md:flex-row md:items-center md:justify-between`}>
        <div className="min-w-0">
          <h1 className="m-0 text-[22px] font-bold leading-7 tracking-tight [overflow-wrap:anywhere] md:text-[26px] md:leading-8">{lead.companyName}</h1>
          {who && <p className={`m-0 mt-1 text-[15px] ${MUTED}`}>{who}</p>}
          <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
            <span className={`inline-flex h-7 items-center gap-1.5 rounded-lg border px-2.5 text-[13px] font-semibold ${stage.tone}`}>
              <Icon icon={stage.icon} className="h-4 w-4" aria-hidden="true" />
              {stage.label}
            </span>
            {call && <span className={`font-bold ${call.late ? DANGER : ''}`}>{lead.stage === 'MEETING' ? 'Uchrashuv' : "Qo'ng'iroq"}: {call.text}</span>}
            {call && (
              <button type="button" onClick={handleSendReminder} disabled={sending} className={`h-11 text-sm font-semibold disabled:opacity-60 ${LINK}`}>
                {sending ? 'Yuborilmoqda' : 'Telegram guruhiga hozir yuborish'}
              </button>
            )}
          </div>
          {lead.stage === 'CLOSED_LOST' && lead.lostReason && <p className="m-0 mt-2 text-sm [overflow-wrap:anywhere]"><span className={MUTED}>Rad etish sababi:</span> {lead.lostReason}</p>}
        </div>
        {lead.phone ? (
          <a href={`tel:${dialNumber(lead.phone)}`} target="_top" rel="noopener noreferrer" aria-label={`Qo'ng'iroq qilish: ${lead.phone}`} className={`${PRIMARY} h-12! shrink-0 text-base! tabular-nums`}>
            <Icon icon="solar:phone-bold-duotone" className="h-5 w-5" aria-hidden="true" />
            {lead.phone}
          </a>
        ) : (
          <button type="button" onClick={() => setEditing(true)} className={`${SECONDARY} shrink-0`}>Telefon raqamini qo'shish</button>
        )}
      </header>

      {lead.stage === 'CLOSED_WON' && (
        <div className={`${CARD} flex flex-wrap items-center justify-between gap-3`}>
          <p className="m-0 min-w-0 text-sm [overflow-wrap:anywhere]">
            {lead.client ? <>Mijoz kartasi: <strong>{lead.client.name}</strong></> : isAdmin ? 'Mijoz kartasi hali ochilmagan.' : 'Mijoz kartasi hali ochilmagan, uni admin ochadi.'}
          </p>
          <div className="flex flex-wrap gap-2.5">
            {lead.client && user?.role !== 'SELLER' && (
              <button type="button" onClick={() => navigate('/clients', { state: { openClientId: lead.client!.id } })} className={SECONDARY}>Kartani ko'rish</button>
            )}
            {/* Karta faqat nomi yoki telefoni o'xshashligidan topilgan bo'lsa, u boshqa mijoz bo'lishi ham mumkin */}
            {isAdmin && !lead.clientId && <button type="button" onClick={() => openClientForm(lead)} className={SECONDARY}>{lead.client ? 'Boshqa karta ochish' : 'Mijoz kartasini ochish'}</button>}
          </div>
        </div>
      )}

      <div className="grid items-start gap-4 lg:grid-cols-3">
        <div className="flex min-w-0 flex-col gap-4 lg:col-span-2">
          <LeadCallCard lead={lead} isAdmin={isAdmin} onSaved={setLead} onDirty={setDirty} onOpenClientForm={openClientForm} />
          <LeadHistory activities={lead.activities} onDelete={isAdmin ? handleDeleteActivity : undefined} />
        </div>
        <div className="flex min-w-0 flex-col gap-2">
          <LeadInfo lead={lead} onEdit={() => setEditing(true)} />
          {canDeleteLead(user, lead) && <button type="button" onClick={handleDelete} className={`h-11 text-sm font-semibold ${DANGER}`}>Lidni o'chirish</button>}
        </div>
      </div>

      {editing && <LeadFormModal lead={lead} onClose={() => setEditing(false)} onSaved={setLead} />}
    </div>
  );
}
