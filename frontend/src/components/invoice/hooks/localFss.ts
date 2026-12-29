import apiClient from '../../../lib/api';

export interface LocalFssPayload {
  /** Mos ichki sertifikat; topilmasa null */
  LOCAL_FSS: { number: string; date: string } | null;
  /** So'rov bajarilmadi ("topilmadi" bilan adashtirilmasin) */
  LOCAL_FSS_FAILED?: true;
}

/** Kengaytma oynasi javobni 3 soniya kutadi */
const TIMEOUT_MS = 2000;

/** Singlewindow'dagi ichki sertifikat maydoni uchun: eksportyor INN i va mashina raqamiga mosi */
export async function loadLocalFss(inn: string, vehicle: string): Promise<LocalFssPayload> {
  if (!inn.trim() || !vehicle.trim()) return { LOCAL_FSS: null };
  try {
    const { data } = await apiClient.get<{ certificate: LocalFssPayload['LOCAL_FSS'] }>('/karantin/certificate', {
      params: { inn, vehicle },
      timeout: TIMEOUT_MS,
    });
    return { LOCAL_FSS: data.certificate };
  } catch {
    return { LOCAL_FSS: null, LOCAL_FSS_FAILED: true };
  }
}
