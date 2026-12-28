import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Icon } from '@iconify/react';
import toast from 'react-hot-toast';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { DANGER, DANGER_BUTTON, LINK, MUTED, PRIMARY, SECONDARY } from '../components/common/ui';
import { localIsoDate } from '../components/transactions/formHelpers';
import AgreementAside from '../features/serviceAgreement/AgreementAside';
import AgreementFields from '../features/serviceAgreement/AgreementFields';
import {
  agreementErrors, agreementPayload, customerFrom, customerWasEdited, newAgreement, withExecutor, type AgreementErrors,
} from '../features/serviceAgreement/agreementForm';
import AgreementStatusBadge from '../features/serviceAgreement/AgreementStatusBadge';
import {
  createAgreement, getAgreement, getClientRequisites, getCurrentBhm, getExecutorRequisites, getNextNumber, updateAgreement,
} from '../features/serviceAgreement/api';
import type { ClientOption } from '../features/serviceAgreement/ClientPicker';
import { downloadAgreementPdf } from '../features/serviceAgreement/downloadAgreementPdf';
import TerminateModal from '../features/serviceAgreement/TerminateModal';
import type { ServiceAgreement } from '../features/serviceAgreement/types';
import { confirmAction } from '../lib/confirmAction';
import { apiErrorMessage } from '../utils/apiErrorMessage';
import { formatDateOnly } from '../utils/dateFormatting';
import { useLeaveGuard } from '../utils/useLeaveGuard';

const statusOf = (error: unknown): number | undefined => (error as { response?: { status?: number } }).response?.status;

export default function ServiceAgreementEditor() {
  const { id: param } = useParams();
  const id = param ? Number(param) : null;
  const navigate = useNavigate();
  const fieldsRef = useRef<HTMLFieldSetElement>(null);
  // Yangi shartnoma saqlangach manzil `/shartnomalar/:id` ga o'tadi: javob qo'lda, qayta so'ralmaydi
  const justCreated = useRef<number | null>(null);

  const [phase, setPhase] = useState<'loading' | 'ready' | 'missing' | 'error'>('loading');
  const [attempt, setAttempt] = useState(0);
  const [form, setForm] = useState(() => newAgreement('', ''));
  const [baseline, setBaseline] = useState(form);
  /** Shu oynada mijoz kartasidan ko'chirilgan qiymatlar: qo'lda yozilganini ajratish uchun */
  const [filled, setFilled] = useState<ReturnType<typeof customerFrom> | null>(null);
  const [settingsFailed, setSettingsFailed] = useState(false);
  const [numberFailed, setNumberFailed] = useState(false);
  const [takenNumber, setTakenNumber] = useState('');
  const [attempted, setAttempted] = useState(false);
  const [bhmUzs, setBhmUzs] = useState(0);
  const [clientLoading, setClientLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [terminating, setTerminating] = useState(false);

  const terminated = form.status === 'TERMINATED';
  const isDirty = phase === 'ready' && JSON.stringify(form) !== JSON.stringify(baseline);
  const canSave = phase === 'ready' && !terminated && !saving && (id === null || isDirty);
  useLeaveGuard(isDirty, "Shartnomadagi o'zgarish saqlanmagan");

  useEffect(() => { void getCurrentBhm().then(setBhmUzs); }, []);

  useEffect(() => {
    if (id !== null && justCreated.current === id) {
      justCreated.current = null;
      return;
    }
    let stale = false;
    const load = async () => {
      const numbered = async () => {
        const number = await getNextNumber(new Date().getFullYear()).catch(() => '');
        return newAgreement(localIsoDate(), number);
      };
      const [agreement, company] = await Promise.all([
        id === null ? numbered() : getAgreement(id),
        // undefined — so'rov yiqildi, null — Sozlamalar to'ldirilmagan
        getExecutorRequisites().catch(() => undefined),
      ]);
      if (stale) return;
      const next = company ? withExecutor(agreement, company) : agreement;
      setForm(next);
      setBaseline(next);
      setNumberFailed(id === null && !agreement.agreementNumber);
      setSettingsFailed(company === undefined);
      setPhase('ready');
    };
    setPhase('loading');
    setFilled(null);
    setAttempted(false);
    setTakenNumber('');
    load().catch((error: unknown) => {
      if (!stale) setPhase([400, 404].includes(statusOf(error) ?? 0) ? 'missing' : 'error');
    });
    return () => { stale = true; };
  }, [id, attempt]);

  const retrySettings = async () => {
    try {
      const company = await getExecutorRequisites();
      setSettingsFailed(false);
      if (!company) return;
      setForm((prev) => withExecutor(prev, company));
      setBaseline((prev) => withExecutor(prev, company));
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Rekvizitlar yuklanmadi'));
    }
  };

  /** Mijoz almashsa uning HAMMA rekviziti almashadi: ikki mijozniki aralashib qolmaydi */
  const pickClient = async (client: ClientOption) => {
    if (customerWasEdited(form, filled) && !(await confirmAction({
      title: "Mijoz ma'lumotlari almashtirilsinmi?",
      message: `Korxona nomi, STIR, direktor va rekvizitlar o'rniga «${client.name}» ma'lumotlari yoziladi.`,
      confirmLabel: 'Almashtirish',
      tone: 'primary',
    }))) return;
    setClientLoading(true);
    try {
      const customer = customerFrom(await getClientRequisites(client.id));
      setForm((prev) => ({ ...prev, ...customer }));
      setFilled(customer);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Mijoz rekvizitlari olinmadi'));
    } finally {
      setClientLoading(false);
    }
  };

  const errors: AgreementErrors = attempted ? agreementErrors(form) : {};
  if (takenNumber && form.agreementNumber.trim() === takenNumber) errors.agreementNumber = 'Bu raqam band, boshqasini yozing';
  const focusError = () => requestAnimationFrame(() => fieldsRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());

  const save = async () => {
    if (!canSave) return;
    if (Object.keys(agreementErrors(form)).length > 0) {
      setAttempted(true);
      focusError();
      return;
    }
    if (!form.executorName.trim()) {
      toast.error(settingsFailed
        ? "Bajaruvchi rekvizitlari yuklanmagan. «Bajaruvchi rekvizitlari» bo'limida qayta urinib ko'ring."
        : "Sozlamalarda kompaniya nomi yozilmagan. Uni to'ldirib, qayta saqlang.");
      return;
    }
    setSaving(true);
    try {
      const saved = id === null ? await createAgreement(agreementPayload(form)) : await updateAgreement(id, agreementPayload(form));
      setBaseline(saved);
      // Saqlash ketayotganda yozilgan narsa o'chib ketmaydi
      setForm((prev) => (prev === form ? saved : prev));
      setAttempted(false);
      toast.success(saved.status === 'DRAFT' ? 'Qoralama saqlandi' : 'Shartnoma saqlandi');
      if (id === null) {
        justCreated.current = saved.id;
        navigate(`/shartnomalar/${saved.id}`, { replace: true });
      }
    } catch (error) {
      if (statusOf(error) === 409) {
        setTakenNumber(form.agreementNumber.trim());
        focusError();
      } else {
        toast.error(apiErrorMessage(error, 'Shartnoma saqlanmadi'));
      }
    } finally {
      setSaving(false);
    }
  };

  // Ctrl+S / Cmd+S. Bog'liqliklarsiz: tugma har doim formaning oxirgi holatini saqlaydi
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 's') return;
      e.preventDefault();
      if (!terminating) void save();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const downloadPdf = async () => {
    setPdfBusy(true);
    await downloadAgreementPdf(form, bhmUzs);
    setPdfBusy(false);
  };

  const pdfButton = (className: string) => (
    <button type="button" onClick={downloadPdf} disabled={pdfBusy} className={`${SECONDARY} ${className}`}>
      <Icon icon={pdfBusy ? 'solar:refresh-bold-duotone' : 'solar:file-download-bold-duotone'} className={`h-5 w-5 ${LINK} ${pdfBusy ? 'animate-spin' : ''}`} aria-hidden="true" />
      PDF yuklab olish
    </button>
  );
  const saveButton = (className: string) => !terminated && (
    <button type="button" onClick={save} disabled={!canSave} title="Ctrl+S" className={`${PRIMARY} ${className}`}>
      {saving && <Icon icon="solar:refresh-bold-duotone" className="h-4 w-4 animate-spin" aria-hidden="true" />}
      {saving ? 'Saqlanmoqda…' : id !== null && !isDirty ? 'Saqlangan' : 'Saqlash'}
    </button>
  );
  const notice = (icon: string, title: string, message: string, action?: ReactNode) => (
    <div role="alert" className="flex flex-col items-center gap-1.5 px-4 py-14 text-center">
      <Icon icon={icon} className={`h-10 w-10 ${phase === 'error' ? DANGER : MUTED}`} aria-hidden="true" />
      <p className="m-0 text-[15px] font-semibold">{title}</p>
      <p className={`m-0 max-w-sm text-sm ${MUTED}`}>{message}</p>
      {action && <div className="mt-3">{action}</div>}
    </div>
  );

  const content = () => {
    if (phase === 'missing') return notice('solar:document-bold-duotone', 'Shartnoma topilmadi', "U o'chirilgan yoki havola noto'g'ri.");
    if (phase === 'error') {
      return notice('solar:danger-circle-bold-duotone', "Shartnomani yuklab bo'lmadi", 'Internet aloqasini tekshiring.', <button type="button" onClick={() => setAttempt((n) => n + 1)} className={SECONDARY}>Qayta urinish</button>);
    }
    if (phase === 'loading') return <div role="status" aria-label="Yuklanmoqda" className="flex justify-center py-16"><Icon icon="solar:refresh-bold-duotone" className={`h-7 w-7 animate-spin ${MUTED}`} /></div>;
    return (
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
        <fieldset ref={fieldsRef} disabled={terminated} className="m-0 flex min-w-0 flex-col gap-4 border-0 p-0">
          {terminated && (
            <div className="flex gap-3 rounded-2xl bg-[#EEF0F4] px-4 py-3 text-sm dark:bg-gray-700">
              <Icon icon="solar:lock-keyhole-bold-duotone" className={`mt-0.5 h-5 w-5 shrink-0 ${MUTED}`} aria-hidden="true" />
              <div className="min-w-0 [overflow-wrap:anywhere]">
                <p className="m-0 font-semibold">Shartnoma tugatilgan{form.terminatedAt && `, ${formatDateOnly(form.terminatedAt)}`}</p>
                <p className="m-0 mt-0.5">Endi uni o'zgartirib bo'lmaydi. Sababi: {form.terminationReason || 'yozilmagan'}</p>
              </div>
            </div>
          )}
          <AgreementFields
            form={form}
            errors={errors}
            numberFailed={numberFailed}
            bhmUzs={bhmUzs}
            isDraft={baseline.status === 'DRAFT'}
            clientLoading={clientLoading}
            onChange={(patch) => setForm((prev) => ({ ...prev, ...patch }))}
            onPickClient={pickClient}
          />
        </fieldset>
        <AgreementAside form={form} settingsFailed={settingsFailed} onRetrySettings={retrySettings}>
          <div className={`flex flex-col gap-2 ${id === null || terminated ? 'max-lg:hidden' : ''}`}>
            {saveButton('max-lg:hidden')}
            {id !== null && pdfButton('max-lg:hidden')}
            {id !== null && !terminated && <button type="button" onClick={() => setTerminating(true)} className={DANGER_BUTTON}>Shartnomani tugatish</button>}
          </div>
        </AgreementAside>
      </div>
    );
  };

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 text-[#151A22] dark:text-gray-100">
      <div>
        <Link to="/shartnomalar" className={`inline-flex min-h-11 items-center gap-1 text-sm font-semibold hover:underline ${LINK}`}>
          <Icon icon="solar:alt-arrow-left-bold-duotone" className="h-5 w-5" aria-hidden="true" />
          Shartnomalar
        </Link>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
            <h1 className="m-0 text-[26px] leading-8 font-bold tracking-tight [overflow-wrap:anywhere]">
              {id === null ? 'Yangi shartnoma' : phase === 'ready' ? `Shartnoma № ${baseline.agreementNumber}` : 'Shartnoma'}
            </h1>
            {id !== null && phase === 'ready' && <AgreementStatusBadge status={baseline.status} />}
            {isDirty && <span role="status" className="text-[13px] font-medium text-amber-800 dark:text-amber-300">Saqlanmagan o'zgarish bor</span>}
          </div>
          {/* Keng ekranda bu tugmalar yon panelda */}
          {phase === 'ready' && (
            <div className="flex gap-2 lg:hidden">
              {id !== null && pdfButton('')}
              {saveButton('max-md:hidden')}
            </div>
          )}
        </div>
      </div>

      {content()}

      {phase === 'ready' && !terminated && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-[#E3E6EB] bg-white px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:hidden dark:border-gray-700 dark:bg-gray-800">
          {saveButton('w-full')}
        </div>
      )}

      {terminating && (
        <TerminateModal
          agreement={form}
          dirty={isDirty}
          onClose={() => setTerminating(false)}
          onDone={() => { setTerminating(false); setAttempt((n) => n + 1); }}
        />
      )}
    </div>
  );
}
