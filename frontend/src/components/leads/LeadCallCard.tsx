import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Icon } from '@iconify/react';
import toast from 'react-hot-toast';
import apiClient from '../../lib/api';
import { apiErrorMessage } from '../../utils/apiErrorMessage';
import { playSuccessSound } from '../../utils/sound';
import { isCallDue, nextCall } from './leadCall';
import { EMPTY_DRAFT, PLAN_PRESETS, isDirty, isPast, leadUpdate, localInput, presetValue, weekday, type LeadDraft } from './leadDraft';
import { FINISHED_STAGES, STAGES, type LeadFull, type LeadStage } from './leadStages';
import { CARD, DANGER, FIELD, MUTED, PRIMARY, choice } from '../common/ui';

interface Props {
  lead: LeadFull;
  /** Mijoz kartasini faqat admin ocha oladi: u "Mijoz"ni tanlasa, lid karta saqlangach o'tadi */
  isAdmin: boolean;
  onSaved: (lead: LeadFull) => void;
  onDirty: (dirty: boolean) => void;
  onOpenClientForm: (lead: LeadFull) => void;
}

const LABEL = 'mb-1 block text-sm font-medium';
const TEXTAREA = `${FIELD} h-auto! py-2.5 leading-normal`;
const TYPES = [
  { key: 'call', label: "Qo'ng'iroq", icon: 'solar:phone-bold-duotone' },
  { key: 'comment', label: 'Izoh', icon: 'solar:chat-square-bold-duotone' },
] as const;

/** Qo'ng'iroqdan keyingi hamma ish bitta joyda: nima gaplashildi, bosqich, keyingi vaqt — bitta "Saqlash" */
export default function LeadCallCard({ lead, isAdmin, onSaved, onDirty, onOpenClientForm }: Props) {
  const ids = useId();
  const [draft, setDraft] = useState<LeadDraft>(EMPTY_DRAFT);
  const [error, setError] = useState<{ field: 'note' | 'plan'; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const noteRef = useRef<HTMLTextAreaElement>(null);
  const planRef = useRef<HTMLInputElement>(null);
  const now = new Date();

  const stage = draft.stage ?? lead.stage;
  const finished = FINISHED_STAGES.includes(stage);
  const due = isCallDue(lead, now);
  const opensClientForm = isAdmin && draft.stage === 'CLOSED_WON';
  // Bugungi yoki o'tib ketgan vaqt maydonda turmaydi: u yangi vaqt emas, pastda yozib qo'yiladi
  const planValue = draft.plan === undefined ? (lead.nextCallAt && !due ? localInput(new Date(lead.nextCallAt)) : '') : draft.plan ?? '';
  const dirty = isDirty(draft);
  useEffect(() => onDirty(dirty), [dirty, onDirty]);

  const change = (patch: Partial<LeadDraft>) => { setDraft((prev) => ({ ...prev, ...patch })); setError(null); };
  const fail = (field: 'note' | 'plan', text: string) => {
    setError({ field, text });
    (field === 'note' ? noteRef : planRef).current?.focus();
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;
    if (!finished && isPast(draft.plan, new Date())) return fail('plan', "Bu vaqt o'tib ketgan, keyingisini tanlang");
    const update = leadUpdate(lead, draft, new Date());
    if (opensClientForm) {
      // Karta saqlanmay qolsa, lid mijoz bo'lib qolmasin: bosqichni mijoz formasi o'zgartiradi
      delete update.stage;
      delete update.nextCallAt;
    }
    const empty = Object.keys(update).length === 0;
    if (empty && !opensClientForm) return fail('note', "Nima gaplashilganini yozing yoki bosqich, vaqtni o'zgartiring");
    setSaving(true);
    try {
      const saved = empty ? lead : (await apiClient.put<LeadFull>(`/leads/${lead.id}`, update)).data;
      if (!empty) {
        toast.success(!update.activity ? 'Saqlandi' : draft.type === 'call' ? "Qo'ng'iroq saqlandi" : 'Izoh saqlandi');
        if (update.nextCallAt) playSuccessSound();
        onSaved(saved);
      }
      setDraft(EMPTY_DRAFT);
      if (opensClientForm) onOpenClientForm(saved);
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Saqlanmadi'));
    } finally {
      setSaving(false);
    }
  };

  const planHint = () => {
    if (draft.plan) return `Tanlangan kun: ${weekday(draft.plan)}`;
    if (!due || draft.plan === null) return null;
    const current = `Hozirgi reja: ${nextCall(lead, now)?.text}.`;
    return draft.type === 'call' ? `${current} Vaqt tanlanmasa, qo'ng'iroq saqlangach lid bugungi navbatdan chiqadi.` : current;
  };
  const hint = planHint();
  const errorText = (field: 'note' | 'plan') => error?.field === field && (
    <p id={`${ids}-${field}-error`} role="alert" className={`mb-0 mt-1 text-[13px] ${DANGER}`}>{error.text}</p>
  );
  const invalid = (field: 'note' | 'plan') => ({
    'aria-invalid': error?.field === field,
    'aria-describedby': error?.field === field ? `${ids}-${field}-error` : undefined,
  });

  return (
    <section aria-labelledby={`${ids}-title`} className={CARD}>
      <h2 id={`${ids}-title`} className="m-0 mb-3 text-[17px] font-bold">Qo'ng'iroq natijasi</h2>
      <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div role="group" aria-label="Yozuv turi" className="grid grid-cols-2 gap-2 sm:flex">
          {TYPES.map(({ key, label, icon }) => (
            <button key={key} type="button" aria-pressed={draft.type === key} onClick={() => change({ type: key })} className={choice(draft.type === key)}>
              <Icon icon={icon} className="h-4 w-4" aria-hidden="true" />
              {label}
            </button>
          ))}
        </div>

        <div>
          <label htmlFor={`${ids}-note`} className={LABEL}>{draft.type === 'call' ? 'Nima gaplashildi?' : 'Izoh'}</label>
          <textarea
            ref={noteRef}
            id={`${ids}-note`}
            rows={3}
            className={TEXTAREA}
            placeholder={draft.type === 'call' ? "Narx so'radi, direktor bilan kelishib javob beradi" : "Lid haqida bilib qo'yish kerak bo'lgan narsa"}
            value={draft.note}
            onChange={(e) => change({ note: e.target.value })}
            {...invalid('note')}
          />
          {errorText('note')}
        </div>

        <div className="grid items-start gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor={`${ids}-stage`} className={LABEL}>Bosqich</label>
            <select
              id={`${ids}-stage`}
              className={FIELD}
              value={stage}
              onChange={(e) => change({ stage: e.target.value === lead.stage ? null : e.target.value as LeadStage })}
            >
              {STAGES.map(({ key, label }) => <option key={key} value={key}>{label}</option>)}
            </select>
          </div>
          {!finished && (
            <div>
              <label htmlFor={`${ids}-plan`} className={LABEL}>{stage === 'MEETING' ? 'Uchrashuv vaqti' : "Keyingi qo'ng'iroq"}</label>
              <input
                ref={planRef}
                id={`${ids}-plan`}
                type="datetime-local"
                className={FIELD}
                min={localInput(now)}
                value={planValue}
                onChange={(e) => change({ plan: e.target.value || (lead.nextCallAt ? null : undefined) })}
                {...invalid('plan')}
              />
              {errorText('plan')}
            </div>
          )}
        </div>

        {!finished && (
          <div className="-mt-1.5 flex flex-col gap-2">
            <div role="group" aria-label="Tayyor vaqtlar" className="flex flex-wrap gap-2">
              {PLAN_PRESETS.map(({ label, days }) => {
                const value = presetValue(days, now);
                return <button key={days} type="button" aria-pressed={draft.plan === value} onClick={() => change({ plan: value })} className={choice(draft.plan === value)}>{label}</button>;
              })}
              {lead.nextCallAt && (
                <button type="button" aria-pressed={draft.plan === null} onClick={() => change({ plan: null })} className={choice(draft.plan === null)}>Kerak emas</button>
              )}
            </div>
            {hint && <p className={`m-0 text-[13px] ${MUTED}`}>{hint}</p>}
          </div>
        )}

        {draft.stage === 'CLOSED_LOST' && (
          <div>
            <label htmlFor={`${ids}-reason`} className={LABEL}>Rad etish sababi</label>
            <textarea id={`${ids}-reason`} rows={2} className={TEXTAREA} placeholder="Narx mos kelmadi, raqobatchini tanladi" value={draft.reason} onChange={(e) => change({ reason: e.target.value })} />
          </div>
        )}
        {draft.stage === 'CLOSED_WON' && (
          <p className={`m-0 text-sm ${MUTED}`}>
            {isAdmin ? "Mijoz kartasi ochiladi. Uni saqlaganingizdan keyin lid mijozga o'tadi." : "Lid mijozga o'tadi, adminga karta ochish haqida xabar boradi."}
          </p>
        )}

        <button type="submit" disabled={saving} className={`${PRIMARY} sm:self-start sm:min-w-40`}>
          {saving && <Icon icon="solar:refresh-bold-duotone" className="h-4 w-4 animate-spin" aria-hidden="true" />}
          {opensClientForm ? 'Mijoz kartasini ochish' : 'Saqlash'}
        </button>
      </form>
    </section>
  );
}
