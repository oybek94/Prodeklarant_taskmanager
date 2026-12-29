import { useEffect } from 'react';
import axios from 'axios';
import apiClient from '../lib/api';
import { useAuth } from '../contexts/AuthContext';

/** backend/src/routes/karantin.ts dagi ro'yxat bilan bir xil */
const KARANTIN_ROLES = ['ADMIN', 'MANAGER', 'DEKLARANT', 'CERTIFICATE_WORKER'];

interface SnapshotMessage {
  type: 'PRODEKLARANT_KARANTIN_SNAPSHOT';
  requestId: string;
  snapshot: Record<string, unknown>;
}

const isSnapshotMessage = (data: unknown): data is SnapshotMessage => {
  if (typeof data !== 'object' || data === null) return false;
  const candidate = data as Partial<SnapshotMessage>;
  return (
    candidate.type === 'PRODEKLARANT_KARANTIN_SNAPSHOT' &&
    typeof candidate.requestId === 'string' &&
    typeof candidate.snapshot === 'object' &&
    candidate.snapshot !== null
  );
};

/**
 * Kengaytma (prodeklarant-sync.js) karantin kabinetidan eslab qolgan oferta qoldig'i va ichki
 * sertifikatlarni bazaga yozadi. Kirish tokeni faqat ilovada — kengaytma uni ko'rmaydi.
 */
export function KarantinSyncBridge() {
  const { user } = useAuth();
  const allowed = !!user && KARANTIN_ROLES.includes(user.role);

  useEffect(() => {
    if (!allowed) return;
    const handleMessage = async (event: MessageEvent) => {
      if (event.source !== window || !isSnapshotMessage(event.data)) return;
      const { requestId, snapshot } = event.data;
      let ok: boolean;
      try {
        await apiClient.post('/karantin/snapshot', snapshot);
        ok = true;
      } catch (error) {
        // Server formatni rad etgan bo'lsa qayta yuborish foydasiz; boshqa xatoda kengaytma keyinroq qayta uradi
        ok = axios.isAxiosError(error) && error.response?.status === 400;
        console.warn("Karantin ma'lumoti saqlanmadi:", error instanceof Error ? error.message : error);
      }
      window.postMessage({ type: 'PRODEKLARANT_KARANTIN_RESPONSE', requestId, ok }, window.location.origin);
    };
    window.addEventListener('message', handleMessage);
    // Kengaytma sahifadan oldin yuklangan bo'lsa, navbatdagisini endi yuborsin
    window.postMessage({ type: 'PRODEKLARANT_KARANTIN_READY' }, window.location.origin);
    return () => window.removeEventListener('message', handleMessage);
  }, [allowed]);

  return null;
}
