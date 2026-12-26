import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { io, type Socket } from 'socket.io-client';
import { getAccessToken, getFreshAccessToken, refreshSession } from '../lib/session';
import { useAuth } from './AuthContext';

const SocketContext = createContext<Socket | null>(null);

const SOCKET_URL = import.meta.env.VITE_API_BASE_URL
  ? import.meta.env.VITE_API_BASE_URL.replace('/api', '')
  : (import.meta.env.PROD ? '' : 'http://localhost:3001');

export function SocketProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const userId = user?.id;
  const [socket, setSocket] = useState<Socket | null>(null);

  // Faqat tizimga kirgan xodim uchun; chiqqanda yoki boshqa xodim kirganda qayta quriladi
  useEffect(() => {
    if (!userId) return;

    let closed = false;
    let retriedAuth = false;
    const s = io(SOCKET_URL, {
      // Har (qayta) ulanishda amaldagi token olinadi: 1 soatlik token eskirgan bo'lishi mumkin
      auth: (send) => {
        getFreshAccessToken().then(
          (token) => send({ token }),
          () => send({ token: getAccessToken() ?? '' }),
        );
      },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionDelay: 2000,
    });

    s.on('connect', () => {
      retriedAuth = false;
      if (import.meta.env.DEV) console.log('🔌 Socket connected');
    });
    if (import.meta.env.DEV) {
      s.on('disconnect', (reason) => console.log('🔌 Socket disconnected:', reason));
    }

    s.on('connect_error', (err) => {
      console.warn('🔌 Socket connection error:', err.message);
      // s.active — tarmoq xatosi, kutubxona o'zi qayta ulanadi. Aks holda server tokenni rad etgan:
      // bir marta yangilab ko'riladi, bo'lmasa to'xtaydi
      if (s.active || retriedAuth) return;
      retriedAuth = true;
      refreshSession().then(
        () => { if (!closed) s.connect(); },
        () => {},
      );
    });

    setSocket(s);
    return () => {
      closed = true;
      s.disconnect();
      setSocket(null);
    };
  }, [userId]);

  return <SocketContext.Provider value={socket}>{children}</SocketContext.Provider>;
}

/** Socket.io instance ni olish hook'i. null bo'lsa ulanmagan. */
export function useSocket(): Socket | null {
  return useContext(SocketContext);
}
