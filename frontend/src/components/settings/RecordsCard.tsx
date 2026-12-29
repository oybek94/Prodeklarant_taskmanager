import { useState, type HTMLAttributes, type ReactNode } from 'react';
import { Icon } from '@iconify/react';
import toast from 'react-hot-toast';
import apiClient from '../../lib/api';
import { confirmAction } from '../../lib/confirmAction';
import { apiErrorMessage } from '../../utils/apiErrorMessage';
import { Field } from '../common/formFields';
import { DANGER, FIELD, ICON_BUTTON, INPUT, LINK, MUTED, PRIMARY } from '../common/ui';
import { FormWindow } from '../common/FormWindow';
import { ResourceCard } from '../common/ResourceCard';
import { useForm, type FormErrors } from '../common/useForm';
import type { Resource } from '../common/useResource';

type RecordForm = Record<string, string>;
interface RecordItem { id: number | string; name: string }

export interface RecordField {
  key: string;
  label: string;
  /** Bo'sh qoldirilgandagi xato; berilmasa maydon ixtiyoriy */
  required?: string;
  hint?: ReactNode;
  inputMode?: HTMLAttributes<HTMLInputElement>['inputMode'];
  half?: true;
}

export interface RecordsConfig<T extends RecordItem> {
  url: string;
  title: string;
  hint: string;
  icon: string;
  /** "Mahsulot" — xabar va oyna nomlarida */
  noun: string;
  fields: RecordField[];
  toForm: (item: T) => RecordForm;
  toPayload: (form: RecordForm) => object;
  validate?: (form: RecordForm) => FormErrors<RecordForm>;
  /** Nom ostidagi qator: kodlari */
  meta: (item: T) => string;
  /** O'chirish oqibati */
  deleteMessage: (item: T) => string;
}

const SEARCH_FROM = 10;
const SHOWN = 20;

const formErrors = <T extends RecordItem>({ fields, validate }: RecordsConfig<T>, form: RecordForm): FormErrors<RecordForm> => ({
  ...validate?.(form),
  ...Object.fromEntries(fields.flatMap(({ key, required }) => (required && !form[key].trim() ? [[key, required]] : []))),
});

/** Nomi va kodlari bor ro'yxat: xodim qo'shadi va tuzatadi, o'chirish faqat adminda */
export function RecordsCard<T extends RecordItem>({ config, resource, isAdmin, onChanged }: {
  config: RecordsConfig<T>;
  resource: Resource<T[]>;
  isAdmin: boolean;
  onChanged?: () => void;
}) {
  const { url, title, hint, noun, meta, deleteMessage } = config;
  const [editing, setEditing] = useState<T | 'new' | null>(null);
  const [search, setSearch] = useState('');
  const [all, setAll] = useState(false);
  const refresh = () => { resource.reload(); onChanged?.(); };

  const remove = async (item: T) => {
    if (!(await confirmAction({ title: `"${item.name}" o'chirilsinmi?`, message: deleteMessage(item), confirmLabel: "O'chirish" }))) return;
    try {
      await apiClient.delete(`${url}/${item.id}`);
      toast.success(`${noun} o'chirildi`);
    } catch (error) {
      toast.error(apiErrorMessage(error, `${noun} o'chirilmadi`));
    }
    refresh();
  };

  return (
    <ResourceCard title={title} hint={hint} resource={resource} action={<button type="button" onClick={() => setEditing('new')} aria-label={`${noun} qo'shish`} className={PRIMARY}>Qo'shish</button>}>
      {(list) => {
        const words = search.trim().toLowerCase();
        const found = words ? list.filter((item) => `${item.name} ${meta(item)}`.toLowerCase().includes(words)) : list;
        const shown = all || words ? found : found.slice(0, SHOWN);
        return (
          <>
            {list.length > SEARCH_FROM && (
              <div className="relative mb-2">
                <Icon icon="solar:magnifer-bold-duotone" className={`absolute top-1/2 left-3 h-5 w-5 -translate-y-1/2 ${MUTED}`} aria-hidden="true" />
                <input type="search" aria-label={`Qidirish: ${title}`} placeholder="Nomi yoki kodi" value={search} onChange={(e) => setSearch(e.target.value)} className={`${FIELD} pl-10`} />
              </div>
            )}
            {found.length === 0 && <p className={`m-0 text-sm ${MUTED}`}>{words ? 'Hech narsa topilmadi.' : "Ro'yxat bo'sh."}</p>}
            <ul className="m-0 list-none p-0">
              {shown.map((item) => (
                <li key={item.id} className="flex items-center gap-1 border-b border-[#E3E6EB] py-1.5 last:border-b-0 dark:border-gray-700">
                  <div className="min-w-0 flex-1">
                    <p className="m-0 break-words text-sm font-medium">{item.name}</p>
                    <p className={`m-0 break-words text-[13px] tabular-nums ${MUTED}`}>{meta(item)}</p>
                  </div>
                  <button type="button" title="Tahrirlash" aria-label={`Tahrirlash: ${item.name}`} onClick={() => setEditing(item)} className={`${ICON_BUTTON} ${MUTED}`}>
                    <Icon icon="solar:pen-bold-duotone" className="h-5 w-5" aria-hidden="true" />
                  </button>
                  {isAdmin && (
                    <button type="button" title="O'chirish" aria-label={`O'chirish: ${item.name}`} onClick={() => void remove(item)} className={`${ICON_BUTTON} ${DANGER}`}>
                      <Icon icon="solar:trash-bin-trash-bold-duotone" className="h-5 w-5" aria-hidden="true" />
                    </button>
                  )}
                </li>
              ))}
            </ul>
            {!words && list.length > SHOWN && (
              <button type="button" aria-expanded={all} onClick={() => setAll(!all)} className={`mt-1 h-11 text-sm font-semibold ${LINK}`}>{all ? "Kamroq ko'rsatish" : `Hammasini ko'rsatish (${list.length} ta)`}</button>
            )}
            {editing && <RecordWindow config={config} item={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); refresh(); }} />}
          </>
        );
      }}
    </ResourceCard>
  );
}

function RecordWindow<T extends RecordItem>({ config, item, onClose, onSaved }: { config: RecordsConfig<T>; item: T | null; onClose: () => void; onSaved: () => void }) {
  const { url, icon, noun, fields, toForm, toPayload } = config;
  const start: RecordForm = item ? toForm(item) : Object.fromEntries(fields.map(({ key }) => [key, '']));
  const state = useForm(start, (form) => formErrors(config, form));
  return (
    <FormWindow
      title={item ? item.name : `${noun} qo'shish`}
      subtitle={item ? noun : undefined}
      icon={icon}
      state={state}
      submitLabel={item ? 'Saqlash' : "Qo'shish"}
      save={() => (item ? apiClient.put(`${url}/${item.id}`, toPayload(state.form)) : apiClient.post(url, toPayload(state.form)))}
      saved={item ? `${noun} saqlandi` : `${noun} qo'shildi`}
      failed={item ? `${noun} saqlanmadi` : `${noun} qo'shilmadi`}
      onClose={onClose}
      onSaved={onSaved}
    >
      <div className="grid grid-cols-2 gap-4">
        {fields.map(({ key, label, required, hint, inputMode, half }, i) => (
          <Field
            key={key}
            label={required ? label : <>{label} <span className={`font-normal ${MUTED}`}>(ixtiyoriy)</span></>}
            required={Boolean(required)}
            hint={hint}
            error={state.errors[key]}
            className={half ? '' : 'col-span-2'}
          >
            {(ids) => <input {...ids} autoFocus={i === 0} required={Boolean(required)} inputMode={inputMode} autoComplete="off" value={state.form[key]} onChange={(e) => state.set({ [key]: e.target.value })} className={INPUT} />}
          </Field>
        ))}
      </div>
    </FormWindow>
  );
}
