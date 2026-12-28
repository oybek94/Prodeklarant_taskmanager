import { useId, useRef, useState, type FormEvent, type InputHTMLAttributes, type ReactNode } from 'react';
import { Icon } from '@iconify/react';
import toast from 'react-hot-toast';
import apiClient from '../../lib/api';
import { apiErrorMessage } from '../../utils/apiErrorMessage';
import { Modal } from '../common/Modal';
import { REGIONS } from './leadOptions';

const EMPTY = {
  companyName: '', phone: '', contactPerson: '', region: '', district: '',
  inn: '', productType: '', estimatedExportVolume: '', exportedCountries: '', partners: '',
};
type FormKey = keyof typeof EMPTY;

// Telefonda 16px: undan kichik bo'lsa iPhone maydonga bosilganda sahifani kattalashtirib yuboradi
const INPUT = 'h-11 w-full rounded-xl border border-[#D5D9E0] bg-white px-3 text-base text-[#151A22] placeholder:text-[#5B6472] focus:outline-none focus:ring-2 focus:ring-[#004E98] aria-invalid:border-[#B42318] md:text-sm dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100 dark:focus:ring-[#8FBFEA]';

function Field({ label, children }: { label: ReactNode; children: (id: string) => ReactNode }) {
  const id = useId();
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="mb-1 block text-sm font-medium text-[#151A22] dark:text-gray-300">{label}</label>
      {children(id)}
    </div>
  );
}

export default function AddLeadModal({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const formId = useId();
  const [form, setForm] = useState(EMPTY);
  const [nameMissing, setNameMissing] = useState(false);
  const [saving, setSaving] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const set = (key: FormKey, value: string) => setForm((prev) => ({ ...prev, [key]: value }));
  const text = (key: FormKey, label: string, props: InputHTMLAttributes<HTMLInputElement> = {}) => (
    <Field label={label}>
      {(id) => <input id={id} className={INPUT} value={form[key]} onChange={(e) => set(key, e.target.value)} {...props} />}
    </Field>
  );

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!form.companyName.trim()) {
      setNameMissing(true);
      nameRef.current?.focus();
      return;
    }
    setSaving(true);
    try {
      await apiClient.post('/leads', form);
      toast.success("Lid qo'shildi");
      onCreated();
      onClose();
    } catch (err) {
      toast.error(apiErrorMessage(err, "Lid qo'shilmadi"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title="Yangi lid"
      icon="solar:target-bold-duotone"
      onClose={onClose}
      dismissible={!saving}
      guardInput
      footer={(
        <>
          <button type="button" onClick={onClose} disabled={saving} className="rounded-xl border border-[#D5D9E0] px-4 text-sm font-semibold text-[#151A22] transition-colors hover:bg-[#F4F6F9] disabled:opacity-50 dark:border-gray-700 dark:text-gray-100 dark:hover:bg-gray-700">
            Bekor qilish
          </button>
          <button type="submit" form={formId} disabled={saving} className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-indigo-700 disabled:opacity-60">
            {saving && <Icon icon="solar:refresh-bold-duotone" className="h-4 w-4 animate-spin" aria-hidden="true" />}
            Lid qo'shish
          </button>
        </>
      )}
    >
      <form id={formId} noValidate onSubmit={handleSubmit} className="flex flex-col gap-4">
        <Field label={<>Firma nomi <span className="text-[#B42318] dark:text-red-400" aria-hidden="true">*</span></>}>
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
              {nameMissing && <p id={`${id}-error`} role="alert" className="mb-0 mt-1 text-[13px] text-[#B42318] dark:text-red-400">Firma nomini yozing</p>}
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
                {REGIONS.map((region) => <option key={region} value={region}>{region}</option>)}
              </select>
            )}
          </Field>
          {text('district', 'Tuman', { placeholder: 'Uychi tumani' })}
        </div>
        <details className="group rounded-xl border border-[#E3E6EB] dark:border-gray-700">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 rounded-xl px-3.5 text-sm font-semibold text-[#151A22] dark:text-gray-100 [&::-webkit-details-marker]:hidden">
            Qo'shimcha ma'lumotlar
            <Icon icon="solar:alt-arrow-down-bold-duotone" className="h-5 w-5 text-[#5B6472] transition-transform group-open:rotate-180 dark:text-gray-400" aria-hidden="true" />
          </summary>
          <div className="grid gap-4 px-3.5 pb-4 pt-1 sm:grid-cols-2">
            {text('inn', 'STIR', { inputMode: 'numeric', placeholder: '123456789' })}
            {text('estimatedExportVolume', 'Taxminiy hajmi, tonna', { type: 'number', min: 0, step: 'any', inputMode: 'decimal', placeholder: '100' })}
            {text('productType', 'Mahsulot turi', { placeholder: 'Meva-sabzavot' })}
            {text('exportedCountries', 'Eksport davlatlari', { placeholder: 'Rossiya, Xitoy' })}
            {text('partners', 'Hamkorlari', { placeholder: 'Logistika kompaniyasi, agent' })}
          </div>
        </details>
      </form>
    </Modal>
  );
}
