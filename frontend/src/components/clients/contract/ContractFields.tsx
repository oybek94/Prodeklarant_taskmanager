import type { ComponentProps, ReactNode } from 'react';
import { Icon } from '@iconify/react';
import type { ContractFieldHintKey } from '../../../constants/contractFieldHints';
import ContractFieldHint from '../../contracts/ContractFieldHint';
import { SecureFileButton } from '../../common/SecureFileButton';
import { SecureImage } from '../../common/SecureImage';
import { DANGER, FIELD, MUTED } from '../../common/ui';
import type { ContractImageKey, ContractTextKey } from '../contractForm';
import { fieldId, useContractForm } from './contractContext';

const INPUT = `${FIELD} aria-invalid:border-[#B42318]`;
const LABEL = 'mb-1 flex items-center gap-1.5 text-sm font-medium text-[#151A22] dark:text-gray-300';
const ICON_BUTTON = 'inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-colors hover:bg-[#F4F6F9] dark:hover:bg-gray-700';
const DROPZONE = 'flex cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-[#8A93A1] px-3 text-center text-sm font-semibold transition-colors hover:border-[#004E98] hover:bg-[#F4F6F9] has-focus-visible:ring-2 has-focus-visible:ring-[#004E98] dark:border-gray-600 dark:hover:bg-gray-700 dark:has-focus-visible:ring-[#8FBFEA]';

export interface FieldControlProps { id: string; className: string; 'aria-invalid'?: true; 'aria-describedby'?: string }

/** Yorliq, izoh belgisi va xato matni: maydonning o'zi `children` da shu id bilan chiziladi */
export function FieldFrame({ name, label, hint, required, error: ownError, className, labelClassName = '', children }: {
  name: string;
  label: string;
  hint?: ContractFieldHintKey;
  required?: boolean;
  /** Saqlashga urinilmasdan ham ko'rsatiladigan xato */
  error?: string | null;
  className?: string;
  labelClassName?: string;
  children: (props: FieldControlProps) => ReactNode;
}) {
  const id = fieldId(name);
  const { errorOf } = useContractForm();
  const error = ownError ?? errorOf(name);
  return (
    <div className={`min-w-0 ${className ?? ''}`}>
      <div className={`${LABEL} ${labelClassName}`}>
        <label htmlFor={id}>{label}{required && <span className={DANGER} aria-hidden="true"> *</span>}</label>
        {hint && <ContractFieldHint field={hint} />}
      </div>
      {children({ id, className: INPUT, ...(error ? { 'aria-invalid': true, 'aria-describedby': `${id}-error` } : {}) })}
      {error && <p id={`${id}-error`} role="alert" className={`mb-0 mt-1 text-[13px] ${DANGER}`}>{error}</p>}
    </div>
  );
}

type TextFieldProps = Pick<ComponentProps<'input'>, 'inputMode' | 'placeholder' | 'autoFocus'> & {
  name: ContractTextKey;
  label: string;
  hint?: ContractFieldHintKey;
  required?: boolean;
  /** Berilsa ko'p qatorli maydon */
  rows?: number;
  className?: string;
};

export function TextField({ name, label, hint, required, rows, className, ...rest }: TextFieldProps) {
  const { form, patch } = useContractForm();
  const onChange = (value: string) => patch({ [name]: value } as Partial<Record<ContractTextKey, string>>);
  return (
    <FieldFrame name={name} label={label} hint={hint} required={required} className={className}>
      {(props) => (rows
        ? <textarea {...rest} {...props} rows={rows} required={required} className={`${props.className} h-auto! py-2.5 leading-snug`} value={form[name]} onChange={(e) => onChange(e.target.value)} />
        : <input {...rest} {...props} required={required} autoComplete="off" value={form[name]} onChange={(e) => onChange(e.target.value)} />)}
    </FieldFrame>
  );
}

const Busy = () => <><Icon icon="solar:refresh-bold-duotone" className="h-5 w-5 animate-spin" aria-hidden="true" /><span role="status">Yuklanmoqda…</span></>;

export function ImageField({ name, label, hint }: { name: ContractImageKey; label: string; hint: ContractFieldHintKey }) {
  const { form, patch, uploading, uploadImage } = useContractForm();
  const url = form[name];
  const busy = uploading.includes(name);
  return (
    <div className="min-w-0">
      <div className={LABEL}><span>{label}</span><ContractFieldHint field={hint} /></div>
      {url && !busy ? (
        <div className="flex min-h-22 items-center gap-1 rounded-xl border border-[#E3E6EB] p-2 dark:border-gray-700">
          {/* Imzo va muhr shaffof PNG bo'ladi: qorong'i rejimda ham oq qog'ozda ko'rinsin */}
          <SecureImage src={url} alt={label} className="h-16 w-auto min-w-0 max-w-[55%] rounded-lg bg-[#fff] object-contain" />
          <div className="ml-auto flex">
            <SecureFileButton fileUrl={url} fileName={url.split('/').pop() || label} mode="download" className={`${ICON_BUTTON} ${MUTED}`} title={`${label}: yuklab olish`}>
              <Icon icon="solar:download-bold-duotone" className="h-5 w-5" />
            </SecureFileButton>
            <button type="button" onClick={() => patch({ [name]: '' } as Partial<Record<ContractImageKey, string>>)} className={`${ICON_BUTTON} ${DANGER}`} title={`${label}: o'chirish`} aria-label={`${label}: o'chirish`}>
              <Icon icon="solar:trash-bin-trash-bold-duotone" className="h-5 w-5" />
            </button>
          </div>
        </div>
      ) : (
        <label className={`${DROPZONE} min-h-22 ${busy ? 'pointer-events-none' : ''}`}>
          {busy ? <Busy /> : (
            <>
              <Icon icon="solar:upload-bold-duotone" className={`h-5 w-5 ${MUTED}`} aria-hidden="true" />
              {label} rasmini tanlang
              <span className={`text-xs font-normal ${MUTED}`}>PNG yoki JPG</span>
            </>
          )}
          <input
            type="file"
            accept="image/png,image/jpeg"
            className="sr-only"
            disabled={busy}
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (file) uploadImage(file, name);
            }}
          />
        </label>
      )}
    </div>
  );
}

export function FilesField({ accept }: { accept: string }) {
  const { form, change, uploading, uploadFiles } = useContractForm();
  const busy = uploading.includes('files');
  return (
    <div className="flex flex-col gap-3">
      <label className={`${DROPZONE} min-h-24 ${busy ? 'pointer-events-none' : ''}`}>
        {busy ? <Busy /> : (
          <>
            <Icon icon="solar:upload-bold-duotone" className={`h-6 w-6 ${MUTED}`} aria-hidden="true" />
            Fayllarni tanlang
            <span className={`text-xs font-normal ${MUTED}`}>Bir nechtasini birga tanlasa bo'ladi</span>
          </>
        )}
        <input
          type="file"
          multiple
          accept={accept}
          className="sr-only"
          disabled={busy}
          onChange={(e) => {
            const files = Array.from(e.target.files ?? []);
            e.target.value = '';
            if (files.length > 0) uploadFiles(files);
          }}
        />
      </label>
      {form.files.length > 0 && (
        <ul className="m-0 list-none divide-y divide-[#E3E6EB] rounded-xl border border-[#E3E6EB] p-0 dark:divide-gray-700 dark:border-gray-700">
          {form.files.map((file, index) => (
            <li key={file.fileUrl || file.name} className="flex items-center gap-1 py-1 pr-1 pl-3.5">
              <span className="min-w-0 flex-1 text-sm font-medium [overflow-wrap:anywhere]">{file.name}</span>
              <SecureFileButton fileUrl={file.fileUrl} fileName={file.name || 'hujjat'} mode="view" className={`${ICON_BUTTON} ${MUTED}`} title={`${file.name}: ko'rish`}>
                <Icon icon="solar:eye-bold-duotone" className="h-5 w-5" />
              </SecureFileButton>
              <SecureFileButton fileUrl={file.fileUrl} fileName={file.name || 'hujjat'} mode="download" className={`${ICON_BUTTON} ${MUTED}`} title={`${file.name}: yuklab olish`}>
                <Icon icon="solar:download-bold-duotone" className="h-5 w-5" />
              </SecureFileButton>
              <button type="button" onClick={() => change((prev) => ({ ...prev, files: prev.files.filter((_, i) => i !== index) }))} className={`${ICON_BUTTON} ${DANGER}`} title={`${file.name}: o'chirish`} aria-label={`${file.name}: o'chirish`}>
                <Icon icon="solar:trash-bin-trash-bold-duotone" className="h-5 w-5" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
