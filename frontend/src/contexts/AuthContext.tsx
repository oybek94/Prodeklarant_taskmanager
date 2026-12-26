import { createContext, useContext, useState, useEffect, type ReactNode } from 'react';
import apiClient from '../lib/api';
import { clearSession, mayHaveSession, purgeLegacyTokens, refreshSession, startSession } from '../lib/session';

interface User {
  id: number;
  name: string;
  email?: string;
  role: 'ADMIN' | 'MANAGER' | 'DEKLARANT' | 'CLIENT' | 'CERTIFICATE_WORKER' | 'WORKER' | 'OPERATOR' | 'ACCOUNTANT' | 'OWNER' | 'SELLER';
  branchId?: number | null;
}

interface AuthContextType {
  user: User | null;
  login: (phone: string, password: string) => Promise<User>;
  logout: () => Promise<void>;
  logoutAll: () => Promise<void>;
  isLoading: boolean;
  isAuthenticated: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const isGoogleReturn = (): boolean =>
  window.location.pathname === '/login' && new URLSearchParams(window.location.search).get('google') === 'ok';

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // Sahifa ochilganda: access token cookie orqali tiklanadi, keyin xodim ma'lumoti olinadi
  useEffect(() => {
    purgeLegacyTokens();
    const checkAuth = async () => {
      try {
        // Google'dan qaytganda sessiya cookie'si bor, lekin bu brauzerda belgi hali qo'yilmagan
        if (!mayHaveSession() && !isGoogleReturn()) return;
        await refreshSession();
        const response = await apiClient.get<User>('/auth/me');
        setUser(response.data);
      } catch (error) {
        // Rad etilgan sessiyani refreshSession o'zi tozalaydi; tarmoq xatosida sahifani yangilash kifoya
        console.error('checkAuth:', error instanceof Error ? error.message : error);
      } finally {
        setIsLoading(false);
      }
    };
    checkAuth();
  }, []);

  const login = async (phone: string, password: string) => {
    try {
      const response = await apiClient.post('/auth/login', { phone: phone.trim(), password }, { withCredentials: true });
      if (response.status >= 400 || response.data?.error) {
        throw new Error(response.data?.error || 'Login failed');
      }
      const { accessToken, user: userData } = response.data;

      startSession(accessToken);
      setUser(userData);
      return userData;
    } catch (error: any) {
      console.error('Login API error:', error?.message || error?.code);
      // Timeout yoki network xatolik bo'lsa, maxsus xabar qaytaramiz
      if (error.code === 'ECONNABORTED' || error.code === 'ERR_NETWORK' || error.message?.includes('timeout')) {
        throw new Error('Backend serverga ulanib bo\'lmayapti. Iltimos, server ishlayotganini tekshiring.');
      }
      throw error;
    }
  };

  // Server javob bermasa ham shu brauzerdan chiqiladi; xato chaqiruvchiga qaytadi — sessiya serverda ochiq qolgan
  const endSession = async (path: '/auth/logout' | '/auth/logout-all') => {
    try {
      await apiClient.post(path, {}, { withCredentials: true });
    } finally {
      clearSession();
      setUser(null);
    }
  };
  const logout = () => endSession('/auth/logout');
  const logoutAll = () => endSession('/auth/logout-all');

  return (
    <AuthContext.Provider
      value={{
        user,
        login,
        logout,
        logoutAll,
        isLoading,
        isAuthenticated: !!user,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

