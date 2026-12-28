import { useCallback, useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import apiClient from '../../lib/api';
import { apiErrorMessage } from '../../utils/apiErrorMessage';

/** Ulanish holatini yuklaydi va amallarni birma-bir bajaradi: har amaldan keyin holat yangilanadi */
export function useConnection<T>(url: string) {
  const [data, setData] = useState<T | null>(null);
  const [state, setState] = useState<'loading' | 'failed' | 'ready'>('loading');
  const [busy, setBusy] = useState(false);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  const load = useCallback(async () => {
    try {
      const { data: fresh } = await apiClient.get<T>(url);
      if (alive.current) { setData(fresh); setState('ready'); }
    } catch {
      // Amaldan keyingi yangilash uzilsa karta joyida qoladi: hozirgina yaratilgan parol yo'qolmasin
      if (alive.current) setState((prev) => (prev === 'ready' ? 'ready' : 'failed'));
    }
  }, [url]);
  useEffect(() => { void load(); }, [load]);

  /** Muvaffaqiyatli tugasa true qaytaradi */
  const run = async (action: () => Promise<unknown>, failure: string, success?: string): Promise<boolean> => {
    setBusy(true);
    try {
      await action();
      if (success) toast.success(success);
      await load();
      return true;
    } catch (err) {
      toast.error(apiErrorMessage(err, failure));
      return false;
    } finally {
      if (alive.current) setBusy(false);
    }
  };

  const retry = () => { setState('loading'); void load(); };
  return { data, state, busy, run, retry };
}
