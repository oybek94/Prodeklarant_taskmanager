import { useState } from 'react';
import apiClient from '../../lib/api';
import type { CompanySettings, YearlyGoal } from '../../types/settings';
import { formatSom } from '../transactions/format';
import { Field } from '../common/formFields';
import { INPUT, MUTED, SECONDARY } from '../common/ui';
import { FormWindow } from '../common/FormWindow';
import { ResourceCard } from '../common/ResourceCard';
import { useForm, type FormErrors } from '../common/useForm';
import { useResource } from '../common/useResource';

type CompanyKey = Exclude<keyof CompanySettings, 'id'>;
type CompanyForm = Record<CompanyKey, string>;
interface CompanyField { key: CompanyKey; label: string; required?: string; hint?: string; long?: true; inputMode?: 'numeric' | 'tel' | 'email' }

const GROUPS: { title: string; fields: CompanyField[] }[] = [
  {
    title: 'Asosiy',
    fields: [
      { key: 'name', label: 'Kompaniya nomi', required: 'Kompaniya nomini yozing', long: true },
      { key: 'legalAddress', label: 'Yuridik manzil', required: 'Yuridik manzilni yozing', long: true },
      { key: 'actualAddress', label: 'Haqiqiy manzil', required: 'Haqiqiy manzilni yozing', long: true },
      { key: 'director', label: 'Direktor', hint: "To'liq yozing: shartnoma boshida to'liq, rekvizitlarda qisqa chiqadi", long: true },
      { key: 'inn', label: 'INN', inputMode: 'numeric' },
      { key: 'phone', label: 'Telefon', inputMode: 'tel' },
      { key: 'email', label: 'Email', inputMode: 'email' },
    ],
  },
  {
    title: 'Bank',
    fields: [
      { key: 'bankName', label: 'Bank nomi', long: true },
      { key: 'bankAddress', label: 'Bank manzili', long: true },
      { key: 'bankAccount', label: 'Hisob raqami', inputMode: 'numeric' },
      { key: 'mfo', label: 'MFO', inputMode: 'numeric' },
      { key: 'swiftCode', label: 'SWIFT kodi' },
    ],
  },
  {
    title: 'Vakil bank',
    fields: [
      { key: 'correspondentBank', label: 'Vakil bank nomi', long: true },
      { key: 'correspondentBankAddress', label: 'Vakil bank manzili', long: true },
      { key: 'correspondentBankSwift', label: 'Vakil bank SWIFT kodi' },
    ],
  },
];
const FIELDS = GROUPS.flatMap(({ fields }) => fields);

const formOf = (company: CompanySettings | null) => Object.fromEntries(FIELDS.map(({ key }) => [key, company?.[key] ?? ''])) as CompanyForm;

const companyErrors = (form: CompanyForm): FormErrors<CompanyForm> => {
  const errors: FormErrors<CompanyForm> = {};
  for (const { key, required } of FIELDS) if (required && !form[key].trim()) errors[key] = required;
  if (form.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) errors.email = "Email noto'g'ri yozilgan";
  return errors;
};

export default function CompanySection() {
  const company = useResource<CompanySettings | null>('/company-settings');
  const goals = useResource<YearlyGoal[]>('/yearly-goal-config');
  const [editing, setEditing] = useState(false);
  const [goalYear, setGoalYear] = useState<number | null>(null);
  const thisYear = goals.data?.[0]?.year ?? new Date().getFullYear();
  const target = (year: number) => goals.data?.find((goal) => goal.year === year)?.targetTasks;

  return (
    <>
      <ResourceCard
        title="Kompaniya ma'lumotlari"
        hint="Shartnoma, invoys va ishonchnomalarga shu yerdan tushadi"
        resource={company}
        action={<button type="button" onClick={() => setEditing(true)} aria-label="Kompaniya ma'lumotlarini o'zgartirish" className={SECONDARY}>O'zgartirish</button>}
      >
        {(data) => (
          <div className="flex flex-col gap-5">
            {GROUPS.map(({ title, fields }) => (
              <div key={title}>
                <h3 className="m-0 mb-2 text-sm font-bold">{title}</h3>
                <dl className="m-0 grid gap-x-6 gap-y-2.5 sm:grid-cols-2">
                  {fields.map(({ key, label, long }) => (
                    <div key={key} className={`min-w-0 ${long ? 'sm:col-span-2' : ''}`}>
                      <dt className={`text-[13px] ${MUTED}`}>{label}</dt>
                      <dd className={`m-0 break-words text-sm ${data?.[key] ? 'font-medium' : MUTED}`}>{data?.[key] || 'Kiritilmagan'}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            ))}
          </div>
        )}
      </ResourceCard>

      <ResourceCard title="Yillik maqsad" hint="Bosh sahifada yil davomida bajarilgan vazifalar shu songa solishtiriladi" resource={goals}>
        {() => (
          <ul className="m-0 flex list-none flex-col gap-1 p-0">
            {[thisYear, thisYear + 1].map((year) => {
              const value = target(year);
              return (
                <li key={year} className="flex flex-wrap items-center gap-x-4 gap-y-1">
                  <span className="w-14 shrink-0 text-sm font-semibold tabular-nums">{year}</span>
                  <span className={`min-w-0 flex-1 text-sm ${value ? '' : MUTED}`}>{value ? `${formatSom(value)} ta vazifa` : 'Kiritilmagan'}</span>
                  <button type="button" onClick={() => setGoalYear(year)} aria-label={`${year}-yil maqsadini ${value ? "o'zgartirish" : 'kiritish'}`} className={SECONDARY}>{value ? "O'zgartirish" : 'Kiritish'}</button>
                </li>
              );
            })}
          </ul>
        )}
      </ResourceCard>

      {editing && <CompanyWindow company={company.data ?? null} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); company.reload(); }} />}
      {goalYear && <GoalWindow year={goalYear} value={target(goalYear)} onClose={() => setGoalYear(null)} onSaved={() => { setGoalYear(null); goals.reload(); }} />}
    </>
  );
}

function CompanyWindow({ company, onClose, onSaved }: { company: CompanySettings | null; onClose: () => void; onSaved: () => void }) {
  const state = useForm(formOf(company), companyErrors);
  return (
    <FormWindow
      title="Kompaniya ma'lumotlari"
      subtitle="Bo'sh qoldirilgan qator hujjatlarda ham bo'sh chiqadi"
      icon="solar:buildings-3-bold-duotone"
      size="lg"
      state={state}
      save={() => apiClient.post('/company-settings', state.form)}
      saved="Kompaniya ma'lumotlari saqlandi"
      failed="Kompaniya ma'lumotlari saqlanmadi"
      onClose={onClose}
      onSaved={onSaved}
    >
      {GROUPS.map(({ title, fields }) => (
        <fieldset key={title} className="m-0 grid min-w-0 gap-4 border-0 p-0 sm:grid-cols-2">
          <legend className="mb-2 p-0 text-sm font-bold">{title}</legend>
          {fields.map(({ key, label, required, hint, long, inputMode }) => (
            <Field key={key} label={label} required={Boolean(required)} hint={hint} error={state.errors[key]} className={long ? 'sm:col-span-2' : ''}>
              {(ids) => <input {...ids} required={Boolean(required)} inputMode={inputMode} autoComplete="off" value={state.form[key]} onChange={(e) => state.set({ [key]: e.target.value })} className={INPUT} />}
            </Field>
          ))}
        </fieldset>
      ))}
    </FormWindow>
  );
}

function GoalWindow({ year, value, onClose, onSaved }: { year: number; value?: number; onClose: () => void; onSaved: () => void }) {
  const state = useForm({ target: value ? formatSom(value) : '' }, ({ target }) => (Number(target.replace(/\D/g, '')) > 0 ? {} : { target: 'Vazifalar sonini yozing' }));
  return (
    <FormWindow
      title={`${year}-yil maqsadi`}
      icon="solar:target-bold-duotone"
      state={state}
      save={() => apiClient.post('/yearly-goal-config', { year, targetTasks: Number(state.form.target.replace(/\D/g, '')) })}
      saved={`${year}-yil maqsadi saqlandi`}
      failed="Yillik maqsad saqlanmadi"
      onClose={onClose}
      onSaved={onSaved}
    >
      <Field label="Vazifalar soni" required error={state.errors.target}>
        {(ids) => <input {...ids} autoFocus required inputMode="numeric" autoComplete="off" value={state.form.target} onChange={(e) => { const digits = e.target.value.replace(/\D/g, ''); state.set({ target: digits && formatSom(digits) }); }} className={`${INPUT} tabular-nums`} />}
      </Field>
    </FormWindow>
  );
}
