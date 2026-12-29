import { useAuth } from '../../contexts/AuthContext';
import apiClient from '../../lib/api';
import { groupMoney, parseMoney } from '../clients/clientMoney';
import { Field } from '../common/formFields';
import { FormWindow } from '../common/FormWindow';
import { INPUT } from '../common/ui';
import { useForm, type FormErrors } from '../common/useForm';
import { useResource } from '../common/useResource';
import { realEmail } from '../profile/profileText';
import { ROLE_META } from './roles';

export interface EditableWorker {
  id: number;
  name: string;
  email?: string | null;
  phone?: string | null;
  googleEmail?: string | null;
  role: string;
  salary?: number | string | null;
  branch?: { id: number; name: string } | null;
}

interface WorkerForm { name: string; phone: string; googleEmail: string; email: string; password: string; role: string; branchId: string; salary: string }

/** Filial tanlanmagan (yangi xodim) va "barcha filiallar" boshqa narsa: ikkinchisi cheklovni olib tashlaydi */
const ALL_BRANCHES = 'all';
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const isPhone = (text: string): boolean => /^(998)?\d{9}$/.test(text.replace(/\D/g, ''));

const validateFor = (worker?: EditableWorker) => (form: WorkerForm): FormErrors<WorkerForm> => {
  const errors: FormErrors<WorkerForm> = {};
  if (form.name.trim().length < 2) errors.name = 'Ismni yozing';
  if (form.phone.trim() ? !isPhone(form.phone) : !worker || worker.phone) errors.phone = 'Telefon raqamini yozing. Namuna: 90 123 45 67';
  if (form.googleEmail.trim() ? !EMAIL.test(form.googleEmail.trim()) : !worker) errors.googleEmail = 'Google pochtasini yozing. Namuna: xodim@gmail.com';
  if (form.email.trim() ? !EMAIL.test(form.email.trim()) : worker && realEmail(worker.email)) errors.email = "Email noto'g'ri yozilgan. Namuna: xodim@korxona.uz";
  if (form.password ? form.password.length < 8 : !worker) errors.password = "Parol kamida 8 belgidan iborat bo'lsin";
  if (form.role !== 'MANAGER' && !form.branchId) errors.branchId = 'Filialni tanlang';
  if (form.salary.trim() && parseMoney(form.salary) === null) errors.salary = 'Summani raqam bilan yozing';
  return errors;
};

/** Xodim qo'shish va tahrirlash: Xodimlar sahifasida ham, profilda ham shu bitta forma */
export function WorkerWindow({ worker, onClose, onSaved }: { worker?: EditableWorker; onClose: () => void; onSaved: () => void }) {
  const { user } = useAuth();
  const own = worker !== undefined && worker.id === user?.id;
  const branches = useResource<{ id: number; name: string }[]>('/branches');
  const state = useForm<WorkerForm>({
    name: worker?.name ?? '',
    phone: worker?.phone ?? '',
    googleEmail: worker?.googleEmail ?? '',
    email: realEmail(worker?.email),
    password: '',
    role: worker?.role ?? 'DEKLARANT',
    // Menejerda filial yozilmaydi: bu boshqa rolga ham "barcha filiallar" berilgan degani emas
    branchId: worker?.branch ? String(worker.branch.id) : worker && worker.role !== 'MANAGER' ? ALL_BRANCHES : '',
    salary: worker?.salary ? groupMoney(String(Number(worker.salary))) : '',
  }, validateFor(worker));
  const { form, set, errors } = state;
  const text = (key: keyof WorkerForm) => ({ value: form[key], onChange: (e: { target: { value: string } }) => set({ [key]: e.target.value }) });

  // Rol almashsa, cheklovsiz kirish o'zi bilan o'tib ketmaydi: filialni admin qaytadan tanlaydi
  const setRole = (role: string) => set(form.branchId === ALL_BRANCHES && role !== worker?.role ? { role, branchId: '' } : { role });

  const save = () => {
    const salary = parseMoney(form.salary);
    const branchId = form.role === 'MANAGER' || form.branchId === ALL_BRANCHES ? null : Number(form.branchId);
    const payload = {
      name: form.name.trim(),
      ...(form.phone.trim() ? { phone: form.phone.trim() } : {}),
      googleEmail: form.googleEmail.trim(),
      ...(form.email.trim() ? { email: form.email.trim() } : {}),
      ...(form.password ? { password: form.password } : {}),
      role: form.role,
    };
    // Tahrirda bo'sh qoldirilgani ham yuboriladi: aks holda eski qiymat indamay qolardi
    return worker
      ? apiClient.put(`/users/${worker.id}`, { ...payload, branchId, salary })
      : apiClient.post('/users', { ...payload, ...(branchId === null ? {} : { branchId }), ...(salary === null ? {} : { salary }) });
  };

  return (
    <FormWindow
      title={worker ? 'Xodimni tahrirlash' : "Xodim qo'shish"}
      subtitle={worker?.name}
      icon="solar:user-id-bold-duotone"
      state={state}
      submitLabel={worker ? 'Saqlash' : "Qo'shish"}
      busy={branches.status === 'loading'}
      save={save}
      saved={worker ? "Xodim ma'lumotlari saqlandi" : "Xodim qo'shildi"}
      failed={worker ? "Xodim ma'lumotlari saqlanmadi" : "Xodim qo'shilmadi"}
      onClose={onClose}
      onSaved={onSaved}
    >
      <Field label="Ism" required error={errors.name}>
        {(ids) => <input {...ids} {...text('name')} type="text" required autoComplete="off" className={INPUT} />}
      </Field>
      <Field label="Telefon" required={!worker || Boolean(worker.phone)} error={errors.phone} hint="Har bir xodimda alohida raqam bo'ladi">
        {(ids) => <input {...ids} {...text('phone')} type="tel" inputMode="tel" autoComplete="off" placeholder="90 123 45 67" className={INPUT} />}
      </Field>
      <Field label="Google pochtasi" required={!worker} error={errors.googleEmail} hint="Xodim tizimga faqat shu akkaunt bilan kiradi. Bo'sh bo'lsa, kira olmaydi">
        {(ids) => <input {...ids} {...text('googleEmail')} type="email" autoComplete="off" placeholder="xodim@gmail.com" className={INPUT} />}
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Rol" required hint={own ? "O'z rolingizni o'zgartirib bo'lmaydi" : undefined}>
          {(ids) => (
            <select {...ids} disabled={own} value={form.role} onChange={(e) => setRole(e.target.value)} className={INPUT}>
              {Object.entries(ROLE_META).map(([role, { label }]) => <option key={role} value={role}>{label}</option>)}
              {!(form.role in ROLE_META) && <option value={form.role}>{form.role}</option>}
            </select>
          )}
        </Field>
        {form.role === 'MANAGER' ? <p className="m-0 self-end pb-3 text-sm">Menejer barcha filiallarni ko'radi</p> : (
          <Field
            label="Filial"
            required
            error={errors.branchId}
            hint={branches.status === 'error' ? "Filiallar yuklanmadi, oynani qayta oching" : form.branchId === ALL_BRANCHES ? "Barcha filiallarning ishini ko'radi" : undefined}
          >
            {(ids) => (
              <select {...ids} {...text('branchId')} className={INPUT}>
                {(!worker || !form.branchId) && <option value="">Tanlang</option>}
                {worker && <option value={ALL_BRANCHES}>Barcha filiallar</option>}
                {worker?.branch && !branches.data?.some(({ id }) => id === worker.branch!.id) && <option value={worker.branch.id}>{worker.branch.name}</option>}
                {branches.data?.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
              </select>
            )}
          </Field>
        )}
      </div>
      <Field label={worker ? 'Yangi parol' : 'Parol'} required={!worker} error={errors.password} hint={worker ? "Bo'sh qoldirilsa, eskisi saqlanadi. Kirish uchun emas, muhim amallarni tasdiqlash uchun" : 'Kamida 8 belgi. Kirish uchun emas, muhim amallarni tasdiqlash uchun'}>
        {(ids) => <input {...ids} {...text('password')} type="password" autoComplete="new-password" className={INPUT} />}
      </Field>
      <Field label="Aloqa emaili" error={errors.email} hint="Ixtiyoriy, kirishga ta'sir qilmaydi">
        {(ids) => <input {...ids} {...text('email')} type="email" autoComplete="off" className={INPUT} />}
      </Field>
      <Field label="Oylik maosh, so'm" error={errors.salary} hint="Ixtiyoriy, faqat eslab qolish uchun: qolgan haq hisobiga ta'sir qilmaydi">
        {(ids) => <input {...ids} type="text" inputMode="numeric" autoComplete="off" value={form.salary} onChange={(e) => set({ salary: groupMoney(e.target.value) })} className={INPUT} />}
      </Field>
    </FormWindow>
  );
}
