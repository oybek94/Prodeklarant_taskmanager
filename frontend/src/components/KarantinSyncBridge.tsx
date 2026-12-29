import { useEffect } from 'react';
import axios from 'axios';
import apiClient from '../lib/api';
import { useAuth } from '../contexts/AuthContext';

/** backend/src/routes/karantin.ts dagi ro'yxat bilan bir xil */
const KARANTIN_ROLES = ['ADMIN', 'MANAGER', 'DEKLARANT', 'CERTIFICATE_WORKER'];

/** Kengaytma xabari → qayerga yoziladi va qanday javob qaytadi (singlewindow-extension/prodeklarant-sync.js) */
const SOURCES = {
  PRODEKLARANT_KARANTIN_SNAPSHOT: { path: '/karantin/snapshot', response: 'PRODEKLARANT_KARANTIN_RESPONSE' },
  PRODEKLARANT_EXPERTIZA_SNAPSHOT: { path: '/expertiza/snapshot', response: 'PRODEKLARANT_EXPERTIZA_RESPONSE' },
} as const;

interface SnapshotMessage {
  type: keyof typeof SOURCES;
  requestId: string;
  snapshot: Record<string, unknown>;
}

const isSnapshotMessage = (data: unknown): data is SnapshotMessage => {
  if (typeof data !== 'object' || data === null) return false;
  const candidate = data as Partial<SnapshotMessage>;
  return (
    typeof candidate.type === 'string' &&
    Object.hasOwn(SOURCES, candidate.type) &&
    typeof candidate.requestId === 'string' &&
    typeof candidate.snapshot === 'object' &&
    candidate.snapshot !== null
  );
};

/**
 * Kengaytma karantin kabinetidan (oferta qoldig'i, ichki sertifikatlar) va app.expertiza.uz dan
 * (shartnomalar balansi) eslab qolgan ma'lumotni bazaga yozadi. Kirish tokeni faqat ilovada —
 * kengaytma uni ko'rmaydi.
 */
export function KarantinSyncBridge() {
  const { user } = useAuth();
  const allowed = !!user && KARANTIN_ROLES.includes(user.role);

  useEffect(() => {
    if (!allowed) return;
    const handleMessage = async (event: MessageEvent) => {
      if (event.source !== window || !isSnapshotMessage(event.data)) return;
      const { type, requestId, snapshot } = event.data;
      const { path, response } = SOURCES[type];
      let ok: boolean;
      try {
        await apiClient.post(path, snapshot);
        ok = true;
      } catch (error) {
        // Server formatni rad etgan bo'lsa qayta yuborish foydasiz; boshqa xatoda kengaytma keyinroq qayta uradi
        ok = axios.isAxiosError(error) && error.response?.status === 400;
        console.warn(`Kengaytma ma'lumoti saqlanmadi (${path}):`, error instanceof Error ? error.message : error);
      }
      window.postMessage({ type: response, requestId, ok }, window.location.origin);
    };
    window.addEventListener('message', handleMessage);
    // Kengaytma sahifadan oldin yuklangan bo'lsa, navbatdagisini endi yuborsin
    window.postMessage({ type: 'PRODEKLARANT_KARANTIN_READY' }, window.location.origin);
    return () => window.removeEventListener('message', handleMessage);
  }, [allowed]);

  return null;
}
