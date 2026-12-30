import { useEffect, useState } from 'react';
import { useSocket } from '../../contexts/SocketContext';
import apiClient from '../../lib/api';

export interface ReviewOpen {
  /** Yuklanmaguncha undefined: shoshib noto'g'ri havola ko'rsatilmaydi */
  open: boolean | undefined;
  /** Direktor hozirgina boshladi, xodim esa saytda o'tiribdi */
  justOpened: boolean;
}

/** Istoriya xodimlarga ochilganmi. Mavsumdan tashqarida (year = null) so'rov ketmaydi */
export function useReviewOpen(year: number | null): ReviewOpen {
  const socket = useSocket();
  const [state, setState] = useState<ReviewOpen>({ open: undefined, justOpened: false });
  useEffect(() => {
    if (year === null) return;
    let stale = false;
    const load = () => {
      apiClient.get<{ open: boolean }>('/year-review/status')
        .then(({ data: { open } }) => { if (!stale) setState((prev) => ({ open, justOpened: prev.justOpened || (prev.open === false && open) })); })
        .catch(() => { /* havola chiqmaydi, keyingi ochilishda yana so'raladi */ });
    };
    const opened = () => setState({ open: true, justOpened: true });
    load();
    // Aloqa uzilib turgan paytda boshlangan bo'lsa, qayta ulanganda bilinadi
    socket?.on('connect', load);
    socket?.on('year-review:opened', opened);
    return () => {
      stale = true;
      socket?.off('connect', load);
      socket?.off('year-review:opened', opened);
    };
  }, [year, socket]);
  return state;
}
