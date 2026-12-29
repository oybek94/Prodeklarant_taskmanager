import { useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Icon } from '@iconify/react';
import toast from 'react-hot-toast';
import { apiErrorMessage } from '../../utils/apiErrorMessage';
import { useLeaveGuard } from '../../utils/useLeaveGuard';
import { Modal, ModalCancelButton } from './Modal';
import { PRIMARY } from './ui';
import type { FormState } from './useForm';

interface Props {
  title: string;
  subtitle?: string;
  icon: string;
  size?: 'md' | 'lg';
  state: Pick<FormState<object>, 'dirty' | 'check'>;
  submitLabel?: string;
  /** Hali tugamagan ish bor (fayl yuklanmoqda): saqlab bo'lmaydi */
  busy?: boolean;
  /** false qaytarsa saqlanmadi (tasdiqlanmagan), oyna ochiq qoladi */
  save: () => Promise<unknown>;
  /** "Saqlandi" va "saqlanmadi" xabarlari */
  saved: string;
  failed: string;
  onClose: () => void;
  onSaved: () => void;
  children: ReactNode;
}

/** Forma oynasi: xatoda ochiq qoladi, yozilgani yo'qolmaydi, yopishdan oldin so'raydi */
export function FormWindow({ title, subtitle, icon, size, state, submitLabel = 'Saqlash', busy = false, save, saved, failed, onClose, onSaved, children }: Props) {
  const id = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const [saving, setSaving] = useState(false);
  const allowLeave = useLeaveGuard(state.dirty, "Kiritilgan ma'lumot saqlanmagan");

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (saving || busy) return;
    if (!state.check()) {
      requestAnimationFrame(() => formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return;
    }
    setSaving(true);
    try {
      if ((await save()) === false) {
        setSaving(false);
        return;
      }
      toast.success(saved);
      allowLeave();
      onSaved();
    } catch (error) {
      toast.error(apiErrorMessage(error, failed));
      setSaving(false);
    }
  };

  return (
    <Modal
      title={title}
      subtitle={subtitle}
      icon={icon}
      size={size}
      onClose={onClose}
      dismissible={!saving}
      dirty={state.dirty}
      footer={(
        <>
          <ModalCancelButton disabled={saving} />
          <button type="submit" form={id} disabled={saving || busy} className={PRIMARY}>
            {saving && <Icon icon="solar:refresh-bold-duotone" className="h-4 w-4 animate-spin" aria-hidden="true" />}
            {submitLabel}
          </button>
        </>
      )}
    >
      <form id={id} ref={formRef} noValidate onSubmit={handleSubmit} className="flex flex-col gap-4">{children}</form>
    </Modal>
  );
}
