import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { Icon } from '@iconify/react';
import toast from 'react-hot-toast';
import { EXPORT_COUNTRIES } from '../../constants/countries';
import apiClient from '../../lib/api';
import { apiErrorMessage } from '../../utils/apiErrorMessage';
import { getDefaultTnvedProducts } from '../../utils/tnvedProducts';
import { documentUploadError } from '../../utils/uploadRules';
import { Modal } from '../common/Modal';
import { DANGER, MUTED, SECONDARY } from '../common/ui';
import { contractFormFrom, contractPayload, withTnvedProducts, type ApiContract } from './contractForm';
import ContractWorkspaceModal, { type ContractFormState, type ContractImageField } from './ContractWorkspaceModal';

interface Props {
  clientId: number;
  clientName: string;
  /** null — yangi shartnoma */
  contractId: number | null;
  onClose: () => void;
  onSaved: () => void;
}

const MULTIPART = { headers: { 'Content-Type': 'multipart/form-data' } };

/** Tahrirlashda forma faqat shartnoma to'liq kelgach ochiladi: chala forma saqlansa rekvizitlar o'chib ketardi */
export default function ContractEditor({ clientId, clientName, contractId, onClose, onSaved }: Props) {
  const [form, setForm] = useState<ContractFormState | null>(() => (contractId === null ? contractFormFrom() : null));
  const [hasShipper, setHasShipper] = useState(false);
  const [hasConsignee, setHasConsignee] = useState(false);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (contractId === null) return;
    let stale = false;
    apiClient.get<ApiContract>(`/contracts/${contractId}`)
      .then(({ data }) => {
        if (stale) return;
        setForm(contractFormFrom(data));
        setHasShipper(Boolean(data.shipperName));
        setHasConsignee(Boolean(data.consigneeName));
      })
      .catch(() => { if (!stale) setFailed(true); });
    return () => { stale = true; };
  }, [contractId, attempt]);

  if (!form) {
    return (
      <Modal title="Shartnomani tahrirlash" subtitle={clientName} icon="solar:document-text-bold-duotone" onClose={onClose} compact>
        {failed ? (
          <div role="alert" className="flex flex-col items-center gap-1.5 py-8 text-center">
            <Icon icon="solar:danger-circle-bold-duotone" className={`h-10 w-10 ${DANGER}`} aria-hidden="true" />
            <p className="m-0 text-[15px] font-semibold">Shartnomani yuklab bo'lmadi</p>
            <p className={`m-0 text-sm ${MUTED}`}>Hech narsa o'zgarmadi. Internet aloqasini tekshiring.</p>
            <button type="button" onClick={() => { setFailed(false); setAttempt((n) => n + 1); }} className={`${SECONDARY} mt-3`}>Qayta urinish</button>
          </div>
        ) : (
          <div role="status" aria-label="Yuklanmoqda" className="flex justify-center py-12"><Icon icon="solar:refresh-bold-duotone" className={`h-7 w-7 animate-spin ${MUTED}`} /></div>
        )}
      </Modal>
    );
  }

  const change = (update: (prev: ContractFormState) => ContractFormState) => setForm((prev) => (prev ? update(prev) : prev));

  const uploadImage = async (file: File, field: ContractImageField) => {
    const body = new FormData();
    body.append('image', file);
    const { data } = await apiClient.post<{ fileUrl?: string }>('/upload/image', body, MULTIPART);
    if (!data.fileUrl) throw new Error('Rasm manzili kelmadi');
    const { fileUrl } = data;
    change((prev) => ({ ...prev, [field]: fileUrl }));
  };

  const uploadFiles = async (e: ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    const files = Array.from(input.files ?? []);
    if (files.length === 0) return;
    const invalid = documentUploadError(files);
    if (invalid) {
      toast.error(invalid);
      input.value = '';
      return;
    }
    const body = new FormData();
    files.forEach((file) => body.append('documents', file));
    try {
      const { data } = await apiClient.post<{ files?: ContractFormState['files'] }>('/upload/documents', body, MULTIPART);
      change((prev) => ({ ...prev, files: [...(prev.files ?? []), ...(data.files ?? [])] }));
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Fayllar yuklanmadi'));
    } finally {
      input.value = '';
    }
  };

  const enterSpecStep = async () => {
    const products = await getDefaultTnvedProducts();
    change((prev) => ({ ...prev, specification: withTnvedProducts(prev.specification, products) }));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      const body = contractPayload(form, { clientId, hasShipper, hasConsignee });
      if (contractId === null) await apiClient.post('/contracts', body);
      else await apiClient.put(`/contracts/${contractId}`, body);
      toast.success(contractId === null ? "Shartnoma qo'shildi" : 'Shartnoma saqlandi');
      onSaved();
      onClose();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Shartnoma saqlanmadi'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <ContractWorkspaceModal
      clientName={clientName}
      isEditing={contractId !== null}
      form={form}
      setForm={(update) => change((prev) => (typeof update === 'function' ? update(prev) : update))}
      hasShipper={hasShipper}
      setHasShipper={setHasShipper}
      hasConsignee={hasConsignee}
      setHasConsignee={setHasConsignee}
      saving={saving}
      countries={EXPORT_COUNTRIES}
      onSubmit={handleSubmit}
      onClose={onClose}
      onUploadImage={uploadImage}
      onUploadFiles={uploadFiles}
      onEnterSpecStep={enterSpecStep}
    />
  );
}
