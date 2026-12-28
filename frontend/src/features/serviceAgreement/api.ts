import apiClient from '../../lib/api';
import type { ClientRequisites, ExecutorRequisites } from './agreementForm';
import type {
  AgreementInput,
  AgreementListResponse,
  AgreementSummaryListResponse,
  ServiceAgreement,
} from './types';

const BASE = '/service-agreements';

export async function listAgreements(params: {
  q?: string;
  status?: string;
  clientId?: number;
  page?: number;
  limit?: number;
}): Promise<AgreementListResponse> {
  const { data } = await apiClient.get<AgreementListResponse>(BASE, { params });
  return data;
}

/** Ro'yxat sahifasi uchun: faqat jadval maydonlari + holatlar sanog'i */
export async function listAgreementSummaries(params: {
  q?: string;
  status?: string;
  page?: number;
  limit?: number;
}): Promise<AgreementSummaryListResponse> {
  const { data } = await apiClient.get<AgreementSummaryListResponse>(BASE, { params: { ...params, view: 'list' } });
  return data;
}

export async function getAgreement(id: number): Promise<ServiceAgreement> {
  const { data } = await apiClient.get<ServiceAgreement>(`${BASE}/${id}`);
  return data;
}

export async function getNextNumber(year: number): Promise<string> {
  const { data } = await apiClient.get<{ agreementNumber: string }>(`${BASE}/next-number`, {
    params: { year },
  });
  return data.agreementNumber;
}

export async function createAgreement(input: AgreementInput): Promise<ServiceAgreement> {
  const { data } = await apiClient.post<ServiceAgreement>(BASE, input);
  return data;
}

export async function updateAgreement(id: number, input: Partial<AgreementInput>): Promise<ServiceAgreement> {
  const { data } = await apiClient.patch<ServiceAgreement>(`${BASE}/${id}`, input);
  return data;
}

/** Bazadan butunlay o'chiradi — qaytarib bo'lmaydi (qarang: `DELETE /:id`) */
export async function deleteAgreement(id: number): Promise<void> {
  await apiClient.delete(`${BASE}/${id}`);
}

export async function terminateAgreement(id: number, terminationReason: string): Promise<ServiceAgreement> {
  const { data } = await apiClient.post<ServiceAgreement>(`${BASE}/${id}/terminate`, { terminationReason });
  return data;
}

/** Shartnomaga ko'chiriladigan mijoz rekvizitlari */
export async function getClientRequisites(clientId: number): Promise<ClientRequisites> {
  const { data } = await apiClient.get<ClientRequisites>(`/clients/${clientId}/requisites`);
  return data;
}

/** Bajaruvchi rekvizitlari; Sozlamalar hali to'ldirilmagan bo'lsa null */
export async function getExecutorRequisites(): Promise<ExecutorRequisites | null> {
  const { data } = await apiClient.get<ExecutorRequisites | null>('/company-settings/requisites');
  return data;
}

/** Joriy BHM so'mda. Faqat ko'rsatma uchun, shuning uchun xato bo'lsa 0 */
export async function getCurrentBhm(): Promise<number> {
  try {
    const { data } = await apiClient.get<{ amountUzs: string | number }>('/bxm/current');
    return Number(data.amountUzs) || 0;
  } catch {
    return 0;
  }
}
