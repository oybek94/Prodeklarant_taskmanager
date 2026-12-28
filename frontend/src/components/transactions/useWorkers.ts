import { useCallback, useEffect, useState } from 'react';
import apiClient from '../../lib/api';

export interface Person { id: number; name: string }
export interface Workers { list: Person[]; failed: boolean; reload: () => void }

/** Xodimlar ro'yxati: filtr va formaga bir marta yuklanadi */
export function useWorkers(enabled: boolean): Workers {
  const [list, setList] = useState<Person[]>([]);
  const [failed, setFailed] = useState(false);
  const reload = useCallback(() => {
    setFailed(false);
    apiClient.get<Person[]>('/workers', { params: { forDropdown: true } })
      .then(({ data }) => setList(data))
      .catch(() => setFailed(true));
  }, []);
  useEffect(() => { if (enabled) reload(); }, [enabled, reload]);
  return { list, failed, reload };
}
