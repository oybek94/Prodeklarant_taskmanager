import { useCallback, useEffect, useState } from 'react';
import apiClient from '../../lib/api';

export interface Resource<T> {
  /** Birinchi yuklanishgacha undefined; qayta yuklanayotganda eskisi turadi */
  data: T | undefined;
  status: 'loading' | 'ready' | 'error';
  reload: () => void;
}

/** Bitta GET: xato "bo'sh" bo'lib ko'rinmaydi, `status` da qoladi */
export function useResource<T>(url: string): Resource<T> {
  const [data, setData] = useState<T>();
  const [status, setStatus] = useState<Resource<T>['status']>('loading');
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let stale = false;
    setStatus('loading');
    apiClient.get<T>(url)
      .then((response) => {
        if (stale) return;
        setData(response.data);
        setStatus('ready');
      })
      .catch(() => { if (!stale) setStatus('error'); });
    return () => { stale = true; };
  }, [url, version]);
  return { data, status, reload: useCallback(() => setVersion((n) => n + 1), []) };
}
