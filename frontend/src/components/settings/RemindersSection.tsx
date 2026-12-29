import { useState } from 'react';
import apiClient from '../../lib/api';
import type { ProcessSetting } from '../../types/settings';
import { Field } from '../common/formFields';
import { INPUT, MUTED, SECONDARY } from '../common/ui';
import { FormWindow } from '../common/FormWindow';
import { PROCESS_LABELS, REMINDER_KEYS, durationText, reminderErrors, withDefaults } from './reminders';
import { ResourceCard } from '../common/ResourceCard';
import { useForm } from '../common/useForm';
import { useResource } from '../common/useResource';

export default function RemindersSection() {
  const settings = useResource<ProcessSetting[]>('/process/settings');
  const [editing, setEditing] = useState<ProcessSetting | null>(null);
  return (
    <ResourceCard title="Jarayon eslatmalari" hint="Xodim shablonni yuklab olgach, bosqich tugamaguncha unga uch marta eslatma boradi. Vaqt shablon yuklab olingan paytdan sanaladi" resource={settings}>
      {(saved) => (
        <>
          <ul className="m-0 list-none p-0">
            {withDefaults(saved).map((item) => {
              const label = PROCESS_LABELS[item.processType];
              return (
                <li key={item.processType} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-[#E3E6EB] py-2.5 last:border-b-0 dark:border-gray-700">
                  <div className="min-w-0 flex-1 basis-52">
                    <h3 className="m-0 text-sm font-semibold">{label}</h3>
                    <p className={`m-0 text-sm tabular-nums ${MUTED}`}>{REMINDER_KEYS.map((key) => durationText(item[key])).join(', ')}dan keyin</p>
                  </div>
                  <button type="button" onClick={() => setEditing(item)} aria-label={`${label}: eslatma vaqtini o'zgartirish`} className={SECONDARY}>O'zgartirish</button>
                </li>
              );
            })}
          </ul>
          {editing && <ReminderWindow item={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); settings.reload(); }} />}
        </>
      )}
    </ResourceCard>
  );
}

function ReminderWindow({ item, onClose, onSaved }: { item: ProcessSetting; onClose: () => void; onSaved: () => void }) {
  const state = useForm({ reminder1: String(item.reminder1), reminder2: String(item.reminder2), reminder3: String(item.reminder3) }, reminderErrors);
  const label = PROCESS_LABELS[item.processType];
  return (
    <FormWindow
      title={`${label} eslatmalari`}
      subtitle="Hammasi shablon yuklab olingan paytdan sanaladi"
      icon="solar:bell-bold-duotone"
      state={state}
      save={() => apiClient.put('/process/settings', { settings: [{ processType: item.processType, ...Object.fromEntries(REMINDER_KEYS.map((key) => [key, Number(state.form[key])])) }] })}
      saved={`${label} eslatmalari saqlandi`}
      failed="Eslatmalar saqlanmadi"
      onClose={onClose}
      onSaved={onSaved}
    >
      {REMINDER_KEYS.map((key, i) => {
        const minutes = Number(state.form[key]);
        return (
          <Field key={key} label={`${i + 1}-eslatma, daqiqa`} required error={state.errors[key]} hint={minutes >= 60 ? durationText(minutes) : undefined}>
            {(ids) => <input {...ids} autoFocus={i === 0} required inputMode="numeric" autoComplete="off" maxLength={5} value={state.form[key]} onChange={(e) => state.set({ [key]: e.target.value.replace(/\D/g, '') })} className={`${INPUT} tabular-nums`} />}
          </Field>
        );
      })}
    </FormWindow>
  );
}
