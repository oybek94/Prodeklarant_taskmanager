interface AxiosLikeError {
  request?: unknown;
  response?: { data?: { error?: unknown; message?: unknown; details?: unknown } | null };
}

const text = (value: unknown): string | null => (typeof value === 'string' && value.trim() ? value : null);

/** Validatsiya xatolari ro'yxati (Zod): [{ path, message }] → "maydon: izoh" qatorlari */
const validationText = (value: unknown): string | null => {
  if (!Array.isArray(value)) return null;
  const lines = value.flatMap((item: { path?: unknown; message?: unknown } | string) => {
    if (typeof item === 'string') return [item];
    const message = text(item?.message);
    if (!message) return [];
    const path = Array.isArray(item.path) ? item.path.join('.') : text(item.path);
    return [path ? `${path}: ${message}` : message];
  });
  return lines.length > 0 ? lines.join('\n') : null;
};

/**
 * Xatoni foydalanuvchi tilida: avval serverning o'z izohi, bo'lmasa "nima bo'lmadi" + nima qilish kerak.
 * @param action Bajarilmagan amal: "Filial saqlanmadi"
 */
export function apiErrorMessage(error: unknown, action: string): string {
  const { request, response } = (error ?? {}) as AxiosLikeError;
  const data = response?.data;
  const fromServer = validationText(data?.details) ?? validationText(data?.error) ?? text(data?.error) ?? text(data?.details) ?? text(data?.message);
  if (fromServer) return fromServer;
  if (!response && request) return `${action}: serverga ulanib bo'lmadi. Internetni tekshirib, qayta urinib ko'ring.`;
  // O'zimiz tashlagan Error (axios'niki emas) — izohi allaqachon foydalanuvchiga mo'ljallangan
  if (!response && error instanceof Error && error.name === 'Error' && text(error.message)) return error.message;
  return `${action}. Qayta urinib ko'ring.`;
}
