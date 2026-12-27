import apiClient from './api';

/** Joriy BXM (so'm). Yuklanmasa null: eski yoki taxminiy summa hech qachon ko'rsatilmaydi va saqlanmaydi. */
export const loadCurrentBxmUzs = async (): Promise<number | null> => {
  try {
    const response = await apiClient.get<{ amountUzs?: number | string | null }>('/bxm/current');
    const amount = Number(response.data.amountUzs);
    return Number.isFinite(amount) && amount > 0 ? amount : null;
  } catch {
    return null;
  }
};
