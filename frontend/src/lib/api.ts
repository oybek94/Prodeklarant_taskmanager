import axios, { AxiosError, type InternalAxiosRequestConfig } from 'axios';
import { API_BASE_URL, getAccessToken, isSessionRejected, refreshSession } from './session';

export { API_BASE_URL };

// Timeout 60s — sekin backend yoki tarmoqda so'rovlar tugashiga vaqt beradi; token faqat 401/refresh muvaffaqiyatsiz bo'lganda tozalanadi
const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  withCredentials: false,
  timeout: 60000,
});

// Request interceptor: Add access token to headers
apiClient.interceptors.request.use(
  (config) => {
    const accessToken = getAccessToken();
    if (accessToken && config.headers) {
      config.headers.Authorization = `Bearer ${accessToken}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Kirish/chiqish so'rovlarining o'zi 401 qaytarsa (masalan, parol noto'g'ri) yangilash urinilmaydi
const isAuthFlowRequest = (url: string | undefined): boolean =>
  !!url && ['/auth/login', '/auth/refresh', '/auth/logout'].some((path) => url.startsWith(path));

type RetriableRequest = InternalAxiosRequestConfig & { _retry?: boolean };

// Response interceptor: 401 da access token yangilanadi va so'rov bir marta takrorlanadi
apiClient.interceptors.response.use(
  (response) => {
    return response;
  },
  async (error: AxiosError) => {
    // Timeout — tokenni tozalamaymiz, faqat xato qaytaramiz (foydalanuvchi sahifani yangilashi yoki qayta urinishi mumkin)
    if (error.code === 'ECONNABORTED' || error.message?.includes('timeout')) {
      const errorMsg = 'Server javob bermadi (vaqt tugadi). Iltimos, sahifani yangilang yoki keyinroq qayta urinib ko\'ring.';
      console.error('Timeout Error:', errorMsg);
      return Promise.reject(new Error(errorMsg));
    }
    // Tarmoq xatosi — tokenni tozalamaymiz (vaqtincha tarmoq uzilishi bo‘lishi mumkin)
    if (error.code === 'ERR_NETWORK' || error.message === 'Network Error') {
      const errorMsg = 'Serverga ulanib bo\'lmadi. Internetingiz va serverni tekshiring, sahifani yangilang yoki keyinroq qayta urinib ko\'ring.';
      console.error('Network Error:', errorMsg);
      return Promise.reject(new Error(errorMsg));
    }

    const originalRequest = error.config as RetriableRequest | undefined;

    if (error.response?.status === 401 && originalRequest && !originalRequest._retry && !isAuthFlowRequest(originalRequest.url)) {
      originalRequest._retry = true;
      try {
        // Yangi tokenni request interceptor o'zi qo'yadi
        await refreshSession();
      } catch (refreshError) {
        // Faqat server sessiyani rad etsa kirish sahifasiga; tarmoq xatosida foydalanuvchi chiqarilmaydi
        if (isSessionRejected(refreshError) && window.location.pathname !== '/login') {
          window.location.href = '/login';
        }
        return Promise.reject(refreshError);
      }
      return apiClient(originalRequest);
    }

    return Promise.reject(error);
  }
);

export default apiClient;

