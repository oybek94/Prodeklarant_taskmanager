import { useId, useRef, useState } from 'react';
import apiClient from '../../lib/api';
import { Field } from '../common/formFields';
import { FormWindow } from '../common/FormWindow';
import { INPUT, MUTED } from '../common/ui';
import { useForm, type FormErrors } from '../common/useForm';
import { FaqMediaField } from './FaqMediaField';
import { isVideoUrl, topicKey, type FaqItem } from './faqText';

interface FaqForm { question: string; answer: string; topic: string; imageUrl: string; imageDescription: string }

const validate = (form: FaqForm): FormErrors<FaqForm> => ({
  ...(form.question.trim() ? {} : { question: 'Savolni yozing' }),
  ...(form.answer.trim() ? {} : { answer: 'Javobni yozing' }),
});
const TEXTAREA = `${INPUT} h-auto! py-2.5 leading-normal`;
const optional = <span className={`font-normal ${MUTED}`}>(ixtiyoriy)</span>;

/** Savol-javob qo'shish yoki tuzatish (faqat admin). `question` — xodim yuborgan yoki qidirilgan savol */
export function FaqWindow({ item, question = '', topics, onClose, onSaved }: {
  item?: FaqItem;
  question?: string;
  topics: string[];
  onClose: () => void;
  onSaved: (id: number) => void;
}) {
  const topicList = useId();
  const [uploading, setUploading] = useState(false);
  const savedId = useRef(0);
  const state = useForm<FaqForm>({
    question: item?.question ?? question,
    answer: item?.answer ?? '',
    topic: item?.topic ?? '',
    imageUrl: item?.imageUrl ?? '',
    imageDescription: item?.imageDescription ?? '',
  }, validate);
  const { form, set, errors } = state;

  const save = async () => {
    // "cmr" deb yozilsa ham bor mavzuga ("CMR") tushadi, yonida ikkinchisi ochilmaydi
    const topic = topics.find((known) => topicKey(known) === topicKey(form.topic)) ?? form.topic.trim();
    const payload = { ...form, topic, imageDescription: form.imageUrl ? form.imageDescription : '' };
    const { data } = item ? await apiClient.put<FaqItem>(`/faq/${item.id}`, payload) : await apiClient.post<FaqItem>('/faq', payload);
    savedId.current = data.id;
  };

  return (
    <FormWindow
      title={item ? 'Savol-javobni tahrirlash' : "Savol qo'shish"}
      icon="solar:question-circle-bold-duotone"
      size="lg"
      state={{ dirty: state.dirty || uploading, check: state.check }}
      busy={uploading}
      submitLabel={item ? 'Saqlash' : "Qo'shish"}
      save={save}
      saved={item ? 'Savol-javob saqlandi' : "Savol qo'shildi"}
      failed={item ? 'Savol-javob saqlanmadi' : "Savol qo'shilmadi"}
      onClose={onClose}
      onSaved={() => onSaved(savedId.current)}
    >
      <Field label="Savol" required error={errors.question}>
        {(ids) => <textarea {...ids} autoFocus={!form.question} required rows={2} maxLength={500} value={form.question} onChange={(e) => set({ question: e.target.value })} className={TEXTAREA} />}
      </Field>
      <Field label="Javob" required error={errors.answer} hint="Internet manzilini yozsangiz, u bosiladigan havola bo'ladi.">
        {(ids) => <textarea {...ids} autoFocus={!item && Boolean(form.question)} required rows={10} maxLength={20000} value={form.answer} onChange={(e) => set({ answer: e.target.value })} className={TEXTAREA} />}
      </Field>
      <Field label={<>Mavzu {optional}</>} hint="Bir xil mavzudagi savollar ro'yxatda birga turadi.">
        {(ids) => (
          <>
            <input {...ids} list={topicList} maxLength={60} autoComplete="off" value={form.topic} onChange={(e) => set({ topic: e.target.value })} className={INPUT} />
            <datalist id={topicList}>{topics.map((topic) => <option key={topic} value={topic} />)}</datalist>
          </>
        )}
      </Field>
      <FaqMediaField url={form.imageUrl} onChange={(imageUrl) => set({ imageUrl })} onUploading={setUploading} />
      {form.imageUrl && (
        <Field label={<>{isVideoUrl(form.imageUrl) ? 'Videoda' : 'Rasmda'} nima ko'rsatilgan {optional}</>} hint={`${isVideoUrl(form.imageUrl) ? 'Video' : 'Rasm'} ostida izoh bo'lib chiqadi.`}>
          {(ids) => <input {...ids} maxLength={300} autoComplete="off" value={form.imageDescription} onChange={(e) => set({ imageDescription: e.target.value })} className={INPUT} />}
        </Field>
      )}
    </FormWindow>
  );
}
