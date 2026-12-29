import toast from 'react-hot-toast';
import apiClient from '../../lib/api';
import { confirmAction } from '../../lib/confirmAction';
import { apiErrorMessage } from '../../utils/apiErrorMessage';
import { money, type Balance } from '../profile/profileText';

interface Person { id: number; name: string }

/** Arxivlashdan oldin aytiladi: xodimning puli qolgan bo'lsa, ishdan chiqishi uni yopmaydi */
const debtNote = async (id: number): Promise<string> => {
  try {
    const { data: { left, currency } } = await apiClient.get<Balance>(`/workers/${id}/balance`);
    return left > 0 ? `Unga ${money(left, currency)} to'lanishi kerak: bu haq arxivda ham saqlanadi. ` : '';
  } catch {
    return "Unga to'lanishi kerak bo'lgan haqni tekshirib bo'lmadi. ";
  }
};

/** Arxivlash yoki arxivdan qaytarish: savol va xabarlar Xodimlar sahifasida ham, profilda ham bir xil. O'zgarsa true */
export async function changeWorkerActive({ id, name }: Person, active: boolean): Promise<boolean> {
  const agreed = await confirmAction(active
    ? { title: `${name} arxivdan qaytarilsinmi?`, message: 'U tizimga qayta kira oladi.', confirmLabel: 'Qaytarish', tone: 'primary' }
    : {
        title: `${name} arxivlansinmi?`,
        message: `${await debtNote(id)}U tizimga kira olmaydi va asosiy ro'yxatda ko'rinmaydi. Ma'lumotlari saqlanadi.`,
        confirmLabel: 'Arxivlash',
      });
  if (!agreed) return false;
  try {
    await apiClient.put(`/users/${id}`, { active });
    toast.success(active ? `${name} arxivdan qaytarildi` : `${name} arxivlandi`);
    return true;
  } catch (error) {
    toast.error(apiErrorMessage(error, active ? 'Xodim arxivdan qaytarilmadi' : 'Xodim arxivlanmadi'));
    return false;
  }
}

/** Butunlay o'chirish. Ish tarixi bor xodimni server o'chirmaydi, sababi xabarda chiqadi. O'chsa true */
export async function deleteWorker({ id, name }: Person): Promise<boolean> {
  const agreed = await confirmAction({
    title: `${name} butunlay o'chirilsinmi?`,
    message: "Uni qayta tiklab bo'lmaydi. Faqat ish tarixi yo'q xodim o'chadi, masalan adashib qo'shilgani.",
    confirmLabel: "O'chirish",
  });
  if (!agreed) return false;
  try {
    await apiClient.delete(`/users/${id}`);
    toast.success(`${name} o'chirildi`);
    return true;
  } catch (error) {
    toast.error(apiErrorMessage(error, "Xodim o'chirilmadi"));
    return false;
  }
}
