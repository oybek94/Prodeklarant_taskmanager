import axios from 'axios';

// Production'da faqat environment variable yoki /api, development'da localhost
export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || (import.meta.env.PROD ? '/api' : 'http://localhost:3001/api');

/**
 * Kirish sessiyasi. Access token faqat shu modul xotirasida turadi (localStorage'da emas), uzoq
 * muddatli refresh token esa httpOnly cookie'da — uni JavaScript umuman o'qiy olmaydi.
 * Sahifa yangilanganda access token cookie orqali qaytadan olinadi.
 */
const SESSION_HINT_KEY = 'hasSession';
const EXPIRY_MARGIN_MS = 30_000;

let accessToken: string | null = null;
let pendingRefresh: Promise<string> | null = null;

/** Avvalgi versiyadan qolgan ochiq tokenlar brauzerda turib qolmasin */
export const purgeLegacyTokens = (): void => {
  localStorage.removeItem('accessToken');
  localStorage.removeItem('refreshToken');
};

export const getAccessToken = (): string | null => accessToken;

/** Shu brauzerda kirilgan bo'lishi mumkin (maxfiy emas — faqat keraksiz so'rov yubormaslik uchun belgi) */
export const mayHaveSession = (): boolean => localStorage.getItem(SESSION_HINT_KEY) === '1';

export const startSession = (token: string): void => {
  accessToken = token;
  localStorage.setItem(SESSION_HINT_KEY, '1');
};

export const clearSession = (): void => {
  accessToken = null;
  localStorage.removeItem(SESSION_HINT_KEY);
};

/** Sessiya haqiqatan tugagan (server rad etgan). Tarmoq xatosi, 429 va 5xx bunga kirmaydi. */
export const isSessionRejected = (error: unknown): boolean =>
  axios.isAxiosError(error) && error.response?.status === 401;

/** Yangi access token oladi. Parallel chaqiruvlar bitta so'rovni bo'lishadi. */
export const refreshSession = (): Promise<string> => {
  pendingRefresh ??= axios
    .post<{ accessToken: string }>(`${API_BASE_URL}/auth/refresh`, {}, { withCredentials: true, timeout: 30_000 })
    .then((response) => {
      startSession(response.data.accessToken);
      return response.data.accessToken;
    })
    .catch((error: unknown) => {
      if (isSessionRejected(error)) clearSession();
      throw error;
    })
    .finally(() => {
      pendingRefresh = null;
    });
  return pendingRefresh;
};

const expiresAt = (token: string): number => {
  try {
    const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))) as { exp?: number };
    return (payload.exp ?? 0) * 1000;
  } catch {
    return 0;
  }
};

/** Amaldagi token (muddati tugayotgan bo'lsa oldindan yangilanadi) — axios'siz fetch va socket uchun */
export const getFreshAccessToken = async (): Promise<string> =>
  accessToken && expiresAt(accessToken) - Date.now() > EXPIRY_MARGIN_MS ? accessToken : refreshSession();
