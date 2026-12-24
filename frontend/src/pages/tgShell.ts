import { useEffect } from 'react';
import { API_BASE_URL } from '../lib/api';

// Telegram Mini App sahifalari (yuk formasi, debitor qarzdorlik) uchun umumiy qism: SDK, mavzu va API so'rovi.
// Asosiy ilovaning login tizimi ishlatilmaydi: so'rov Telegram initData bilan imzolanadi.

interface TelegramWebApp {
  initData: string;
  colorScheme?: 'light' | 'dark';
  ready: () => void;
  expand: () => void;
  close: () => void;
  setHeaderColor?: (color: string) => void;
  setBackgroundColor?: (color: string) => void;
  onEvent?: (event: 'themeChanged', handler: () => void) => void;
  offEvent?: (event: 'themeChanged', handler: () => void) => void;
  HapticFeedback?: { notificationOccurred: (type: 'success' | 'error' | 'warning') => void };
  /** Yoqilgan bo'lsa Mini App'ni yopishdan oldin Telegram tasdiq so'raydi */
  enableClosingConfirmation?: () => void;
  disableClosingConfirmation?: () => void;
  BackButton?: {
    show: () => void;
    hide: () => void;
    onClick: (handler: () => void) => void;
    offClick: (handler: () => void) => void;
  };
}

declare global {
  interface Window {
    Telegram?: { WebApp?: TelegramWebApp };
  }
}

export type Scheme = 'light' | 'dark';

const TELEGRAM_SDK_URL = 'https://telegram.org/js/telegram-web-app.js';
const FONT_URL = 'https://fonts.googleapis.com/css2?family=Onest:wght@400;500;600;700&display=swap';
const OFFLINE_MESSAGE = "Internet aloqasi yo'q. Aloqani tekshirib, qayta urinib ko'ring.";
const SCHEME_COLORS: Record<Scheme, string> = { light: '#eaf0f7', dark: '#121212' };

/** SDK yuklanmagan bo'lsa initData Telegram bergan URL hash'idan olinadi */
export const readInitData = (): string => {
  const fromSdk = window.Telegram?.WebApp?.initData;
  if (fromSdk) return fromSdk;
  return new URLSearchParams(window.location.hash.slice(1)).get('tgWebAppData') ?? '';
};

export const systemScheme = (): Scheme => (window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');

export const loadTelegramSdk = (): Promise<void> =>
  new Promise((resolve) => {
    if (window.Telegram?.WebApp) return resolve();
    const script = document.createElement('script');
    script.src = TELEGRAM_SDK_URL;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => resolve(); // SDK'siz ham ishlaydi (hash'dan initData olinadi)
    document.head.appendChild(script);
  });

/** Shrift tarmoqdan kelmasa tizim shrifti ishlatiladi, shuning uchun yuklanishini kutmaymiz */
export const loadFont = () => {
  if (document.querySelector(`link[href="${FONT_URL}"]`)) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = FONT_URL;
  document.head.appendChild(link);
};

/** Mini App qaysi tugma bilan ochilgani (`-100..._debitor`); imzoni backend tekshiradi, bu yerda faqat sahifa tanlanadi */
export const readStartParam = (): string =>
  new URLSearchParams(readInitData()).get('start_param') ?? new URLSearchParams(window.location.search).get('tgWebAppStartParam') ?? '';

export type FieldErrors = Partial<Record<string, string>>;

export class ApiError extends Error {
  fieldErrors?: FieldErrors;
  status?: number;
  constructor(message: string, fieldErrors?: FieldErrors, status?: number) {
    super(message);
    this.fieldErrors = fieldErrors;
    this.status = status;
  }
}

/** So'rov serverga yetib bormadi: brauzerning inglizcha xatosi o'rniga tushunarli matn */
export class OfflineError extends Error {
  constructor() {
    super(OFFLINE_MESSAGE);
  }
}

export async function tgFetch<T>(path: string, initData: string, body?: unknown, method?: 'POST' | 'PATCH'): Promise<T> {
  const response = await fetch(`${API_BASE_URL}/tg-cargo${path}`, {
    method: method ?? (body === undefined ? 'GET' : 'POST'),
    headers: { Authorization: `tma ${initData}`, 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  }).catch(() => {
    throw new OfflineError();
  });
  const json = (await response.json().catch(() => ({}))) as { error?: string; errors?: FieldErrors } & T;
  if (!response.ok) throw new ApiError(json.error ?? 'Xatolik yuz berdi', json.errors, response.status);
  return json;
}

/** Telegram paneli va brauzerning o'z ranglarini sahifa mavzusiga moslaydi */
export function useTelegramScheme(scheme: Scheme): void {
  // Telegram'ning yuqori paneli va overscroll foni sahifa rangiga mos bo'lsin
  useEffect(() => {
    const webApp = window.Telegram?.WebApp;
    try {
      webApp?.setHeaderColor?.(SCHEME_COLORS[scheme]);
      webApp?.setBackgroundColor?.(SCHEME_COLORS[scheme]);
    } catch {
      // eski Telegram versiyalarida mavjud emas — ko'rinishga ta'sir qilmaydi
    }
  }, [scheme]);

  // Sahifa yorug'/tungi rejimni o'zi boshqarishini e'lon qilamiz: aks holda Telegram Android'ning avtomatik
  // "force dark"i ranglarni qisman almashtiradi (fokus olgan maydonda matn oqarib, yorliqlar yo'qolib qoladi).
  useEffect(() => {
    const root = document.documentElement;
    const previous = root.style.colorScheme;
    let meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
    const created = !meta;
    if (!meta) {
      meta = document.createElement('meta');
      meta.name = 'color-scheme';
      document.head.appendChild(meta);
    }
    const previousContent = meta.content;
    meta.content = 'light dark';
    root.style.colorScheme = scheme;
    return () => {
      root.style.colorScheme = previous;
      if (created) meta.remove();
      else meta.content = previousContent;
    };
  }, [scheme]);
}
