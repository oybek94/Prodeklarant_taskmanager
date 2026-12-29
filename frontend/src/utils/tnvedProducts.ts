import apiClient from '../lib/api';

export interface TnvedProduct {
  id: string;
  name: string;
  code: string;
  botanicalName?: string;
}

/** Barcha TNVED mahsulotlar; tahrirlash Sozlamalar > Mahsulot va qadoqlar bo'limida */
export async function getTnvedProducts(): Promise<TnvedProduct[]> {
  try {
    const res = await apiClient.get<TnvedProduct[]>('/tnved-products');
    return Array.isArray(res.data) ? res.data : [];
  } catch {
    return [];
  }
}

/** Standart (default) TNVED mahsulotlar — masofaviy serverdan */
export async function getDefaultTnvedProducts(): Promise<TnvedProduct[]> {
  return getTnvedProducts();
}
