import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { Icon } from '@iconify/react';
import toast from 'react-hot-toast';
import apiClient from '../../lib/api';
import { apiErrorMessage } from '../../utils/apiErrorMessage';
import { getDefaultTnvedProducts } from '../../utils/tnvedProducts';
import { documentUploadError } from '../../utils/uploadRules';
import { useLeaveGuard } from '../../utils/useLeaveGuard';
import { Modal } from '../common/Modal';
import { DANGER, LINK, MUTED, PRIMARY, SECONDARY } from '../common/ui';
import { carriedFields, contractFormFrom, contractPayload, contractProblems, withTnvedProducts, type ApiContract, type ContractFile, type ContractFormState, type ContractImageKey, type StepId } from './contractForm';
import { ContractFormContext, fieldId, type ContractFormApi } from './contract/contractContext';
import StepBasics from './contract/StepBasics';
import StepDelivery from './contract/StepDelivery';
import StepFiles from './contract/StepFiles';
import StepParties from './contract/StepParties';
import StepSpecification from './contract/StepSpecification';

interface Props {
  clientId: number;
  /** Berilmasa shartnomaning o'zidan olinadi */
  clientName?: string;
  /** null — yangi shartnoma */
  contractId: number | null;
  /** Yangi shartnoma shu shartnomaning nusxasi bo'lib ochiladi; saqlanmaguncha hech narsa yaratilmaydi */
  copyOf?: number;
  onClose: () => void;
  onSaved: () => void;
}

/** Forma va ikkita belgi birga: "o'zgarganmi" shu ikki holatni solishtirib topiladi */
interface Draft { form: ContractFormState; hasShipper: boolean; hasConsignee: boolean }

const STEPS: { id: StepId; label: string; title: string }[] = [
  { id: 1, label: 'Asosiy', title: "Asosiy ma'lumotlar" },
  { id: 2, label: 'Tomonlar', title: 'Shartnoma tomonlari' },
  { id: 3, label: 'Spetsifikatsiya', title: 'Spetsifikatsiya' },
  { id: 4, label: 'Yetkazish', title: 'Yetkazish va bojxona' },
  { id: 5, label: 'Fayllar', title: 'Fayllar va logotip' },
];
const FORM_ID = 'contract-form';
const MULTIPART = { headers: { 'Content-Type': 'multipart/form-data' } };

const draftFrom = (contract?: ApiContract): Draft => ({ form: contractFormFrom(contract), hasShipper: Boolean(contract?.shipperName), hasConsignee: Boolean(contract?.consigneeName) });

/** Shartnoma oynasi. Forma faqat shartnoma to'liq kelgach ochiladi: chala forma saqlansa rekvizitlar o'chib ketardi */
export default function ContractEditor({ clientId, clientName, contractId, copyOf, onClose, onSaved }: Props) {
  const sourceId = contractId ?? copyOf ?? null;
  const isNew = contractId === null;
  const [source, setSource] = useState<ApiContract | null>(null);
  const [initial, setInitial] = useState<Draft | null>(() => (sourceId === null ? draftFrom() : null));
  const [draft, setDraft] = useState(initial);
  const [emailDraft, setEmailDraft] = useState('');
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [step, setStep] = useState<StepId>(1);
  const [attempted, setAttempted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState<readonly string[]>([]);
  const [loadingProducts, setLoadingProducts] = useState(false);
  const filled = useRef(false);
  /** Birinchi ochilishda fokus shartnoma raqamida, qadamlar orasida yurganda sarlavhada */
  const [moved, setMoved] = useState(false);

  useEffect(() => {
    if (sourceId === null) return;
    let stale = false;
    apiClient.get<ApiContract>(`/contracts/${sourceId}`)
      .then(({ data }) => {
        if (stale) return;
        setSource(data);
        setInitial(draftFrom(data));
        setDraft(draftFrom(data));
      })
      .catch(() => { if (!stale) setFailed(true); });
    return () => { stale = true; };
  }, [sourceId, attempt]);

  const dirty = useMemo(() => emailDraft.trim() !== '' || JSON.stringify(draft) !== JSON.stringify(initial), [draft, initial, emailDraft]);
  const allowLeave = useLeaveGuard(dirty, 'Shartnoma saqlanmagan');

  const change = (update: (prev: ContractFormState) => ContractFormState) => setDraft((prev) => prev && { ...prev, form: update(prev.form) });
  const problems = draft ? contractProblems(draft.form, emailDraft) : [];

  const upload = async <T,>(key: string, url: string, body: FormData, onDone: (data: T) => void, failure: string) => {
    setUploading((prev) => [...prev, key]);
    try {
      onDone((await apiClient.post<T>(url, body, MULTIPART)).data);
    } catch (err) {
      toast.error(apiErrorMessage(err, failure));
    } finally {
      setUploading((prev) => prev.filter((other) => other !== key));
    }
  };

  const uploadImage = (file: File, field: ContractImageKey) => {
    const body = new FormData();
    body.append('image', file);
    void upload<{ fileUrl: string }>(field, '/upload/image', body, ({ fileUrl }) => change((prev) => ({ ...prev, [field]: fileUrl })), 'Rasm yuklanmadi');
  };

  const uploadFiles = (files: File[]) => {
    const invalid = documentUploadError(files);
    if (invalid) {
      toast.error(invalid);
      return;
    }
    const body = new FormData();
    files.forEach((file) => body.append('documents', file));
    void upload<{ files?: ContractFile[] }>('files', '/upload/documents', body, ({ files: saved = [] }) => change((prev) => ({ ...prev, files: [...prev.files, ...saved] })), 'Fayllar yuklanmadi');
  };

  const loadProducts = async () => {
    setLoadingProducts(true);
    const products = await getDefaultTnvedProducts();
    setLoadingProducts(false);
    return products;
  };

  const addProducts = async () => {
    if (!draft) return;
    const products = await loadProducts();
    if (products.length === 0) {
      toast.error("Sozlamalardagi mahsulotlar ro'yxati kelmadi");
      return;
    }
    const added = withTnvedProducts(draft.form.specification, products).length - draft.form.specification.length;
    change((prev) => ({ ...prev, specification: withTnvedProducts(prev.specification, products) }));
    toast.success(added > 0 ? `${added} ta mahsulot qo'shildi` : "Hammasi ro'yxatda bor");
  };

  /** Yangi shartnomaning ro'yxati bir marta o'zi to'ladi. Keyin o'chirilgan mahsulot qaytib kelmaydi */
  const fillOnce = async () => {
    if (sourceId !== null || filled.current || draft?.form.specification.length) return;
    filled.current = true;
    const products = await loadProducts();
    if (products.length === 0) {
      filled.current = false;
      return;
    }
    const fill = (prev: Draft | null) => prev && { ...prev, form: { ...prev.form, specification: withTnvedProducts(prev.form.specification, products) } };
    // Boshlang'ich holat ham to'ladi: o'zi to'lgan ro'yxat "saqlanmagan o'zgarish" emas
    setInitial(fill);
    setDraft(fill);
  };

  const goTo = (next: StepId, field?: string) => {
    setStep(next);
    setMoved(true);
    if (next === 3) void fillOnce();
    requestAnimationFrame(() => document.getElementById(field ? fieldId(field) : 'contract-step-title')?.focus());
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!draft || saving || uploading.length > 0) return;
    if (problems.length > 0) {
      setAttempted(true);
      goTo(problems[0].step, problems[0].key);
      return;
    }
    setSaving(true);
    try {
      const body = contractPayload(draft.form, { clientId, hasShipper: draft.hasShipper, hasConsignee: draft.hasConsignee });
      if (isNew) await apiClient.post('/contracts', source ? { ...carriedFields(source), ...body } : body);
      else await apiClient.put(`/contracts/${contractId}`, body);
      toast.success(isNew ? "Shartnoma qo'shildi" : 'Shartnoma saqlandi');
      allowLeave();
      onSaved();
      onClose();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Shartnoma saqlanmadi'));
    } finally {
      setSaving(false);
    }
  };

  /** Enter maydonda formani yubormaydi: chala shartnoma saqlanib, oyna yopilib ketardi */
  const handleKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Enter' && e.target instanceof HTMLInputElement && e.target.type !== 'file') e.preventDefault();
  };

  const title = !isNew ? 'Shartnomani tahrirlash' : copyOf ? 'Shartnoma nusxasi' : 'Yangi shartnoma';
  const current = STEPS[step - 1];
  const nextStep = STEPS[step];
  const saveLabel = saving ? 'Saqlanmoqda…' : uploading.length > 0 ? 'Fayl yuklanmoqda…' : 'Saqlash';
  // Yangi shartnomada asosiy yo'l "Keyingi", tahrirlashda va oxirgi qadamda "Saqlash": bo'yalgan tugma doim bitta
  const nextIsMain = isNew && copyOf === undefined && nextStep !== undefined;

  return (
    <Modal
      title={title}
      subtitle={[clientName ?? source?.client?.name, !isNew && source?.contractNumber && `№ ${source.contractNumber}`].filter(Boolean).join(', ') || undefined}
      icon="solar:document-text-bold-duotone"
      size="full"
      cardClassName="text-[#151A22] sm:h-[92vh] sm:max-w-7xl dark:text-gray-100"
      onClose={onClose}
      dismissible={!saving}
      dirty={dirty}
      scrollKey={step}
      footer={draft && (
        <>
          {step > 1 && <button type="button" onClick={() => goTo((step - 1) as StepId)} className={`${SECONDARY} sm:mr-auto`}>Orqaga</button>}
          {nextStep && <button type="button" onClick={() => goTo(nextStep.id)} className={nextIsMain ? PRIMARY : SECONDARY}>Keyingi<span className="max-sm:hidden">: {nextStep.label}</span></button>}
          <button type="submit" form={FORM_ID} disabled={saving || uploading.length > 0} className={nextIsMain ? SECONDARY : PRIMARY}>
            {(saving || uploading.length > 0) && <Icon icon="solar:refresh-bold-duotone" className="h-4 w-4 animate-spin" aria-hidden="true" />}
            {saveLabel}
          </button>
        </>
      )}
    >
      {!draft ? <Loading failed={failed} onRetry={() => { setFailed(false); setAttempt((n) => n + 1); }} /> : (
        <ContractFormContext value={{
          form: draft.form,
          change,
          patch: (values) => change((prev) => ({ ...prev, ...values })),
          errorOf: (key) => (attempted ? problems.find((problem) => problem.key === key)?.message : undefined),
          emailDraft, setEmailDraft, uploading, uploadImage, uploadFiles,
        } satisfies ContractFormApi}>
          <form id={FORM_ID} noValidate onSubmit={handleSubmit} onKeyDown={handleKeyDown} className="lg:grid lg:grid-cols-[200px_minmax(0,1fr)] lg:gap-8">
            <Steps step={step} draft={draft} problems={problems} attempted={attempted} onPick={goTo} />
            <div className="min-w-0">
              <h3 id="contract-step-title" tabIndex={-1} className="m-0 mb-4 text-lg leading-7 font-bold outline-none">{current.title}</h3>
              {copyOf !== undefined && step === 1 && (
                <p className={`mt-0 mb-4 text-sm ${MUTED}`}>№ {source?.contractNumber} shartnomaning hamma maydonlari ko'chirildi. Raqami va sanasini tekshiring: saqlanmaguncha ro'yxatga qo'shilmaydi.</p>
              )}
              {attempted && problems.length > 0 && (
                <div role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
                  <p className="m-0 font-semibold">Saqlash uchun {problems.length} ta maydonni to'g'rilang:</p>
                  <ul className="m-0 mt-1 flex list-none flex-wrap gap-x-4 p-0">
                    {problems.map(({ key, label, step: target }) => (
                      <li key={key}><button type="button" onClick={() => goTo(target, key)} className="min-h-7 underline underline-offset-2 hover:no-underline">{label}</button></li>
                    ))}
                  </ul>
                </div>
              )}
              {step === 1 && <StepBasics autoFocus={isNew && !moved} />}
              {step === 2 && (
                <StepParties
                  hasShipper={draft.hasShipper}
                  setHasShipper={(hasShipper) => setDraft((prev) => prev && { ...prev, hasShipper })}
                  hasConsignee={draft.hasConsignee}
                  setHasConsignee={(hasConsignee) => setDraft((prev) => prev && { ...prev, hasConsignee })}
                />
              )}
              {step === 3 && <StepSpecification loadingProducts={loadingProducts} onAddProducts={() => void addProducts()} />}
              {step === 4 && <StepDelivery />}
              {step === 5 && <StepFiles />}
            </div>
          </form>
        </ContractFormContext>
      )}
    </Modal>
  );
}

function Loading({ failed, onRetry }: { failed: boolean; onRetry: () => void }) {
  if (!failed) return <div role="status" aria-label="Yuklanmoqda" className="flex justify-center py-20"><Icon icon="solar:refresh-bold-duotone" className={`h-7 w-7 animate-spin ${MUTED}`} /></div>;
  return (
    <div role="alert" className="flex flex-col items-center gap-1.5 py-16 text-center">
      <Icon icon="solar:danger-circle-bold-duotone" className={`h-10 w-10 ${DANGER}`} aria-hidden="true" />
      <p className="m-0 text-[15px] font-semibold">Shartnomani yuklab bo'lmadi</p>
      <p className={`m-0 text-sm ${MUTED}`}>Hech narsa o'zgarmadi. Internet aloqasini tekshiring.</p>
      <button type="button" onClick={onRetry} className={`${SECONDARY} mt-3`}>Qayta urinish</button>
    </div>
  );
}

/** Keng ekranda chapdagi ro'yxat, telefonda tepadagi bitta qator: tanlangan qadam nomi bilan, qolgani raqam */
function Steps({ step, draft: { form }, problems, attempted, onPick }: {
  step: StepId;
  draft: Draft;
  problems: { step: StepId }[];
  attempted: boolean;
  onPick: (step: StepId) => void;
}) {
  const missing = (id: StepId) => problems.filter((problem) => problem.step === id).length;
  const required = (id: StepId) => (missing(id) > 0 ? `${missing(id)} ta maydon qoldi` : "To'ldirilgan");
  const products = form.specification.filter(({ productName }) => productName.trim()).length;
  const terms = form.deliveryTerms.filter((term) => term.trim()).length;
  const status: Record<StepId, string> = {
    1: required(1),
    2: required(2),
    3: products > 0 ? `${products} ta mahsulot` : "Mahsulot yo'q",
    4: terms > 0 ? `${terms} ta shart` : "Shart yo'q",
    5: form.files.length > 0 ? `${form.files.length} ta fayl` : "Fayl yo'q",
  };
  return (
    <nav aria-label="Qadamlar" className="max-lg:sticky max-lg:-top-4 max-lg:z-10 max-lg:-mx-4 max-lg:-mt-4 max-lg:mb-4 max-lg:border-b max-lg:border-gray-200 max-lg:bg-[#FFFFFF] max-lg:px-2 sm:max-lg:-mx-6 dark:max-lg:border-gray-700 dark:max-lg:bg-gray-800 lg:sticky lg:top-0 lg:self-start">
      <ol className="m-0 flex list-none gap-1 p-0 lg:flex-col">
        {STEPS.map(({ id, label }) => {
          const active = id === step;
          const wrong = attempted && missing(id) > 0;
          return (
            <li key={id} className={`min-w-0 ${active ? 'max-lg:flex-1' : ''}`}>
              <button
                type="button"
                onClick={() => onPick(id)}
                aria-current={active ? 'step' : undefined}
                aria-label={`${id}-qadam: ${label}. ${status[id]}`}
                className={`flex h-12 w-full min-w-11 items-center gap-2.5 px-2 text-left text-sm font-semibold transition-colors lg:h-14 lg:rounded-xl lg:px-2.5 ${active ? `max-lg:border-b-2 max-lg:border-current lg:bg-[#EAF2FA] lg:dark:bg-[#17304A] ${LINK}` : 'hover:bg-[#F4F6F9] dark:hover:bg-gray-700'}`}
              >
                <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-[13px] tabular-nums ${wrong ? `border-current ${DANGER}` : active ? 'border-[#004E98] bg-[#004E98] text-[#FFFFFF] dark:border-[#1D6DBB] dark:bg-[#1D6DBB]' : 'border-[#8A93A1] dark:border-gray-600'}`}>{wrong ? '!' : id}</span>
                <span className={`min-w-0 ${active ? '' : 'max-lg:hidden'}`}>
                  <span className="block truncate">{label}</span>
                  <span className={`block truncate text-[13px] font-normal max-lg:hidden ${wrong ? DANGER : active ? '' : MUTED}`}>{status[id]}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
