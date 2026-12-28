import { useState } from 'react';
import { Icon } from '@iconify/react';
import toast from 'react-hot-toast';
import { Field } from '../../components/common/formFields';
import { Modal, ModalCancelButton } from '../../components/common/Modal';
import { DANGER_BUTTON, INPUT } from '../../components/common/ui';
import { apiErrorMessage } from '../../utils/apiErrorMessage';
import { terminateAgreement } from './api';
import type { ServiceAgreement } from './types';

interface Props {
  agreement: ServiceAgreement;
  /** Shartnomada saqlanmagan o'zgarish bor */
  dirty: boolean;
  onClose: () => void;
  onDone: () => void;
}

export default function TerminateModal({ agreement, dirty, onClose, onDone }: Props) {
  const [reason, setReason] = useState('');
  const [attempted, setAttempted] = useState(false);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setAttempted(true);
    if (busy || !reason.trim()) return;
    setBusy(true);
    try {
      await terminateAgreement(agreement.id, reason.trim());
      toast.success('Shartnoma tugatildi');
      onDone();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Shartnoma tugatilmadi'));
      setBusy(false);
    }
  };

  return (
    <Modal
      title="Shartnomani tugatish"
      subtitle={`№ ${agreement.agreementNumber}, ${agreement.customerName}`}
      icon="solar:document-cross-bold-duotone"
      size="sm"
      compact
      onClose={onClose}
      dismissible={!busy}
      dirty={reason.trim() !== ''}
      footer={(
        <>
          <ModalCancelButton disabled={busy} />
          <button type="button" onClick={submit} disabled={busy} className={DANGER_BUTTON}>
            {busy && <Icon icon="solar:refresh-bold-duotone" className="h-4 w-4 animate-spin" aria-hidden="true" />}
            Shartnomani tugatish
          </button>
        </>
      )}
    >
      <p className="m-0 mb-4 text-sm">
        Tugatilgan shartnoma qayta ochilmaydi va o'zgartirilmaydi, raqami BYuD'ga tushmaydi.
        {dirty && " Hozir saqlanmagan o'zgarishlaringiz ham yo'qoladi."}
      </p>
      <Field label="Tugatish sababi" required error={attempted && !reason.trim() ? 'Sababini yozing' : undefined}>
        {(ids) => <textarea {...ids} autoFocus rows={3} className={`${INPUT} h-auto! resize-y py-2.5`} value={reason} onChange={(e) => setReason(e.target.value)} />}
      </Field>
    </Modal>
  );
}
