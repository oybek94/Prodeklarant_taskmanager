import toast from 'react-hot-toast';
import apiClient from '../../lib/api';
import { confirmAction } from '../../lib/confirmAction';
import { apiErrorMessage } from '../../utils/apiErrorMessage';

/** Arxivlash yoki arxivdan qaytarish: savol va xabarlar Xodimlar sahifasida ham, profilda ham bir xil. O'zgarsa true */
export async function changeWorkerActive({ id, name }: { id: number; name: string }, active: boolean): Promise<boolean> {
  const agreed = await confirmAction(active
    ? { title: `${name} arxivdan qaytarilsinmi?`, message: 'U tizimga qayta kira oladi.', confirmLabel: 'Qaytarish', tone: 'primary' }
    : {
        title: `${name} arxivlansinmi?`,
        message: "U ishdan chiqqan deb belgilanadi, tizimga kira olmaydi va asosiy ro'yxatda ko'rinmaydi. Ma'lumotlari saqlanadi.",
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
