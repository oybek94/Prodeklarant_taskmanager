import apiClient from '../lib/api';

const MB = 1024 * 1024;
const RULES = {
  image: { types: ['image/jpeg', 'image/png', 'image/webp', 'image/gif'], maxMb: 20 },
  // Video to'liq yuklab olingach ochiladi: kattasi telefonda juda uzoq kutdiradi
  video: { types: ['video/mp4', 'video/webm'], maxMb: 100 },
} as const;

export const MEDIA_ACCEPT = [...RULES.image.types, ...RULES.video.types].join(',');
export const MEDIA_HINT = `Rasm (JPG, PNG, WEBP, GIF) ${RULES.image.maxMb} MB gacha yoki video (MP4, WEBM) ${RULES.video.maxMb} MB gacha.`;

const kindOf = (file: File): keyof typeof RULES | null =>
  (['image', 'video'] as const).find((kind) => (RULES[kind].types as readonly string[]).includes(file.type)) ?? null;

/** @returns rad etish sababi yoki null */
export const mediaRejectReason = (file: File): string | null => {
  const kind = kindOf(file);
  if (!kind) return `Bu turdagi fayl qo'yilmaydi. ${MEDIA_HINT}`;
  const { maxMb } = RULES[kind];
  return file.size > maxMb * MB ? `Fayl ${Math.ceil(file.size / MB)} MB. ${kind === 'video' ? 'Video' : 'Rasm'} ${maxMb} MB dan oshmasin.` : null;
};

/** Rasm yoki videoni serverga yuklaydi va manzilini (`/uploads/...`) qaytaradi */
export async function uploadMedia(file: File, { signal, onProgress }: { signal: AbortSignal; onProgress: (percent: number) => void }): Promise<string> {
  const kind = kindOf(file) ?? 'image';
  const body = new FormData();
  body.append(kind, file);
  const { data } = await apiClient.post<{ fileUrl: string }>(`/upload/${kind}`, body, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 0,
    signal,
    onUploadProgress: ({ loaded, total }) => { if (total) onProgress(Math.round((loaded / total) * 100)); },
  });
  return data.fileUrl;
}
