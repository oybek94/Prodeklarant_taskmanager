import { useEffect, useId, useRef, useState, type FormEvent, type InputHTMLAttributes, type ReactNode } from 'react';
import { Icon } from '@iconify/react';
import toast from 'react-hot-toast';
import apiClient from '../../lib/api';
import { apiErrorMessage } from '../../utils/apiErrorMessage';
import { Modal } from '../common/Modal';
import { REGIONS } from './leadOptions';
import type { LeadFull } from './leadStages';
import { DANGER, FIELD, MUTED, PRIMARY, SECONDARY } from '../common/ui';

const EMPTY = {
  companyName: '', phone: '', contactPerson: '', region: '', district: '',
  inn: '', productType: '', estimatedExportVolume: '', exportedCountries: '', partners: '',
};
type FormKey = keyof typeof EMPTY;

const KEYS = Object.keys(EMPTY) as FormKey[];

const INPUT = `${FIELD} aria-invalid:border-[#B42318]`;

function Field({ label, children }: { label: ReactNode; children: (id: string) => ReactNode }) {
  const id = useId();
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="mb-1 block text-sm font-medium text-[#151A22] dark:text-gray-300">{label}</label>
      {children(id)}
    </div>
  );
}

interface Props {
  /** Berilsa — tahrirlash; oyna har safar lidning hozirgi qiymatlari bilan ochiladi */
  lead?: LeadFull;
  onClose: () => void;
  onSaved: (lead: LeadFull) => void;
}

export default function LeadFormModal({ lead, onClose, onSaved }: Props) {
  const formId = useId();
  const [initial] = useState(() => (lead ? Object.fromEntries(KEYS.map((key) => [key, lead[key] ?? ''])) as typeof EMPTY : EMPTY));
  const [form, setForm] = useState(initial);
  const [seller, setSeller] = useState(String(lead?.assignedTo?.id ?? ''));
  const [discount, setDiscount] = useState(lead?.hasDiscount ?? false);
  const [sellers, setSellers] = useState<{ id: number; name: string }[]>([]);
  const [nameMissing, setNameMissing] = useState(false);
  const [saving, setSaving] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const set = (key: FormKey, value: string) => setForm((prev) => ({ ...prev, [key]: value }));
  const text = (key: FormKey, label: string, props: InputHTMLAttributes<HTMLInputElement> = {}) => (
    <Field label={label}>
      {(id) => <input id={id} className={INPUT} value={form[key]} onChange={(e) => set(key, e.target.value)} {...props} />}
    </Field>
  );

  const editing = lead !== undefined;
  useEffect(() => {
    if (!editing) return;
    apiClient.get('/workers', { params: { forDropdown: true } })
      .then(({ data }) => setSellers(data.filter((worker: { role: string; active?: boolean }) => worker.active !== false && ['MANAGER', 'ADMIN', 'SELLER'].includes(worker.role))))
      .catch(() => { /* ro'yxat kelmasa, hozirgi sotuvchi o'zgarmay turadi */ });
  }, [editing]);
  // Ishdan ketgan sotuvchi ro'yxatda bo'lmasa ham "Biriktirilmagan" bo'lib ko'rinmasin
  const current = lead?.assignedTo;
  const sellerOptions = current && !sellers.some(({ id }) => id === current.id) ? [current, ...sellers] : sellers;

  /** Faqat o'zgargan maydonlar: shu payt boshqa xodim yozgani ustidan yozilmaydi */
  const changes = () => ({
    ...Object.fromEntries(KEYS.filter((key) => form[key] !== initial[key]).map((key) => [key, form[key].trim() || null])),
    ...(seller !== String(current?.id ?? '') ? { assignedToId: seller ? Number(seller) : null } : {}),
    ...(discount !== lead?.hasDiscount ? { hasDiscount: discount } : {}),
  });

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!form.companyName.trim()) {
      setNameMissing(true);
      nameRef.current?.focus();
      return;
    }
    setSaving(true);
    try {
      const { data } = lead ? await apiClient.put(`/leads/${lead.id}`, changes()) : await apiClient.post('/leads', form);
      toast.success(lead ? "Ma'lumotlar saqlandi" : "Lid qo'shildi");
      onSaved(data);
      onClose();
    } catch (err) {
      toast.error(apiErrorMessage(err, lead ? "Ma'lumotlar saqlanmadi" : "Lid qo'shilmadi"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title={lead ? 'Lidni tahrirlash' : 'Yangi lid'}
      icon="solar:target-bold-duotone"
      onClose={onClose}
      dismissible={!saving}
      guardInput
      footer={(
        <>
          <button type="button" onClick={onClose} disabled={saving} className={SECONDARY}>
            Bekor qilish
          </button>
          <button type="submit" form={formId} disabled={saving} className={PRIMARY}>
            {saving && <Icon icon="solar:refresh-bold-duotone" className="h-4 w-4 animate-spin" aria-hidden="true" />}
            {lead ? 'Saqlash' : "Lid qo'shish"}
          </button>
        </>
      )}
    >
      <form id={formId} noValidate onSubmit={handleSubmit} className="flex flex-col gap-4">
        <Field label={<>Firma nomi <span className={DANGER} aria-hidden="true">*</span></>}>
          {(id) => (
            <>
              <input
                ref={nameRef}
                id={id}
                autoFocus
                required
                aria-invalid={nameMissing}
                aria-describedby={nameMissing ? `${id}-error` : undefined}
                className={INPUT}
                placeholder="OOO Iqbol Trade"
                value={form.companyName}
                onChange={(e) => { set('companyName', e.target.value); setNameMissing(false); }}
              />
              {nameMissing && <p id={`${id}-error`} role="alert" className={`mb-0 mt-1 text-[13px] ${DANGER}`}>Firma nomini yozing</p>}
            </>
          )}
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          {text('phone', 'Telefon', { type: 'tel', autoComplete: 'off', placeholder: '+998 90 123 45 67' })}
          {text('contactPerson', "Mas'ul shaxs", { autoComplete: 'off', placeholder: 'Direktor ismi' })}
          <Field label="Viloyat">
            {(id) => (
              <select id={id} className={INPUT} value={form.region} onChange={(e) => set('region', e.target.value)}>
                <option value="">Tanlanmagan</option>
                {/* Import qilingan boshqacha yozuv ("Namangan viloyati") yo'qolib qolmaydi */}
                {[...new Set([...REGIONS, ...(initial.region ? [initial.region] : [])])].map((region) => <option key={region} value={region}>{region}</option>)}
              </select>
            )}
          </Field>
          {text('district', 'Tuman', { placeholder: 'Uychi tumani' })}
        </div>
        {lead && (
          <div className="grid items-end gap-4 sm:grid-cols-2">
            <Field label="Sotuvchi">
              {(id) => (
                <select id={id} className={INPUT} value={seller} onChange={(e) => setSeller(e.target.value)}>
                  <option value="">Biriktirilmagan</option>
                  {sellerOptions.map(({ id: sellerId, name }) => <option key={sellerId} value={sellerId}>{name}</option>)}
                </select>
              )}
            </Field>
            <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm font-medium text-[#151A22] dark:text-gray-300">
              <input type="checkbox" className="h-5 w-5 accent-[#004E98]" checked={discount} onChange={(e) => setDiscount(e.target.checked)} />
              Chegirma berilgan
            </label>
          </div>
        )}
        <details open={editing} className="group rounded-xl border border-[#E3E6EB] dark:border-gray-700">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 rounded-xl px-3.5 text-sm font-semibold text-[#151A22] dark:text-gray-100 [&::-webkit-details-marker]:hidden">
            Qo'shimcha ma'lumotlar
            <Icon icon="solar:alt-arrow-down-bold-duotone" className={`h-5 w-5 transition-transform group-open:rotate-180 ${MUTED}`} aria-hidden="true" />
          </summary>
          <div className="grid gap-4 px-3.5 pb-4 pt-1 sm:grid-cols-2">
            {text('inn', 'STIR', { inputMode: 'numeric', placeholder: '123456789' })}
            {/* Importda "100 tonna" deb yozilgan bo'lishi mumkin: son maydoni uni bo'sh ko'rsatib, o'chirib yuborardi */}
            {text('estimatedExportVolume', 'Taxminiy hajmi, tonna', { ...(lead ? {} : { type: 'number', min: 0, step: 'any' }), inputMode: 'decimal', placeholder: '100' })}
            {text('productType', 'Mahsulot turi', { placeholder: 'Meva-sabzavot' })}
            {text('exportedCountries', 'Eksport davlatlari', { placeholder: 'Rossiya, Xitoy' })}
            {text('partners', 'Hamkorlari', { placeholder: 'Logistika kompaniyasi, agent' })}
          </div>
        </details>
      </form>
    </Modal>
  );
}
