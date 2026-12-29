import { useEffect, useId, useRef, useState } from 'react';
import { Icon } from '@iconify/react';
import { apiErrorMessage } from '../../utils/apiErrorMessage';
import { MEDIA_ACCEPT, MEDIA_HINT, mediaRejectReason, uploadMedia } from '../../utils/uploadMedia';
import { SecureImage } from '../common/SecureImage';
import { DANGER, DANGER_BUTTON, FIELD_LABEL, MUTED, SECONDARY } from '../common/ui';
import { isVideoUrl } from './faqText';

/** Savolga bitta rasm yoki video: tanlangan zahoti yuklanadi, xatosi shu yerda ko'rinadi */
export function FaqMediaField({ url, onChange, onUploading }: { url: string; onChange: (url: string) => void; onUploading: (uploading: boolean) => void }) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const request = useRef<AbortController | null>(null);
  const [percent, setPercent] = useState<number | null>(null);
  const [error, setError] = useState('');
  useEffect(() => () => request.current?.abort(), []);

  const finish = () => {
    request.current = null;
    setPercent(null);
    onUploading(false);
  };
  const cancel = () => {
    request.current?.abort();
    finish();
  };
  const upload = async (file: File) => {
    const reason = mediaRejectReason(file);
    setError(reason ?? '');
    if (reason) return;
    const controller = new AbortController();
    request.current = controller;
    setPercent(0);
    onUploading(true);
    try {
      const uploaded = await uploadMedia(file, { signal: controller.signal, onProgress: setPercent });
      if (controller.signal.aborted) return;
      onChange(uploaded);
      finish();
    } catch (err) {
      if (controller.signal.aborted) return;
      setError(apiErrorMessage(err, 'Fayl yuklanmadi'));
      finish();
    }
  };

  const uploading = percent !== null;
  const video = isVideoUrl(url);
  return (
    <div role="group" aria-labelledby={`${id}-label`}>
      <p id={`${id}-label`} className={`m-0 mb-1 ${FIELD_LABEL}`}>Rasm yoki video <span className={`font-normal ${MUTED}`}>(ixtiyoriy)</span></p>
      <input
        ref={input}
        type="file"
        hidden
        aria-label="Rasm yoki video fayli"
        accept={MEDIA_ACCEPT}
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = ''; // xatodan keyin aynan shu faylni qayta tanlash mumkin bo'lsin
          if (file) void upload(file);
        }}
      />
      <div className="flex flex-wrap items-center gap-3">
        {uploading ? (
          <>
            <progress aria-label="Fayl yuklanmoqda" max={100} value={percent} className="h-2 min-w-32 flex-1 accent-[#004E98] dark:accent-[#8FBFEA]" />
            <span className="text-sm tabular-nums">{percent}%</span>
            <button type="button" onClick={cancel} className={SECONDARY}>To'xtatish</button>
          </>
        ) : (
          <>
            {url && (video
              ? <span className="inline-flex items-center gap-2 text-sm"><Icon icon="solar:videocamera-record-bold-duotone" className={`h-6 w-6 ${MUTED}`} aria-hidden="true" />Video qo'yilgan</span>
              : <SecureImage src={url} alt="Qo'yilgan rasm" className="h-16 max-w-40 rounded-lg border border-[#E3E6EB] object-contain dark:border-gray-700" />)}
            <button type="button" onClick={() => input.current?.click()} aria-describedby={`${id}-hint`} className={SECONDARY}>{url ? 'Almashtirish' : 'Fayl tanlash'}</button>
            {url && <button type="button" onClick={() => { setError(''); onChange(''); }} className={DANGER_BUTTON}>Olib tashlash</button>}
          </>
        )}
      </div>
      {error && <p role="alert" className={`m-0 mt-1 text-[13px] ${DANGER}`}>{error}</p>}
      <p id={`${id}-hint`} className={`m-0 mt-1 text-[13px] ${MUTED}`}>{uploading ? "Yuklanib bo'lgach saqlash mumkin bo'ladi." : MEDIA_HINT}</p>
    </div>
  );
}
