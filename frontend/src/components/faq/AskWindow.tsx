import apiClient from '../../lib/api';
import { Field } from '../common/formFields';
import { FormWindow } from '../common/FormWindow';
import { INPUT } from '../common/ui';
import { useForm } from '../common/useForm';

const MAX = 500;

/** Javob topilmadi: savol adminlarga sayt bildirishnomasi bo'lib boradi */
export function AskWindow({ question, onClose }: { question: string; onClose: () => void }) {
  const state = useForm({ question: question.slice(0, MAX) }, (form) => (form.question.trim().length < 5 ? { question: "Savolingizni to'liqroq yozing" } : {}));
  return (
    <FormWindow
      title="Savol yuborish"
      subtitle="Adminlarga bildirishnoma bo'lib boradi, ismingiz ham ko'rinadi"
      icon="solar:question-circle-bold-duotone"
      state={state}
      submitLabel="Yuborish"
      save={() => apiClient.post('/faq/questions', { question: state.form.question.trim() })}
      saved="Savol adminlarga yuborildi"
      failed="Savol yuborilmadi"
      onClose={onClose}
      onSaved={onClose}
    >
      <Field label="Savolingiz" required error={state.errors.question} hint="Qaysi hujjat yoki qaysi bosqich haqida ekanini ham yozing.">
        {(ids) => <textarea {...ids} autoFocus required rows={4} maxLength={MAX} value={state.form.question} onChange={(e) => state.set({ question: e.target.value })} className={`${INPUT} h-auto! py-2.5 leading-normal`} />}
      </Field>
    </FormWindow>
  );
}
