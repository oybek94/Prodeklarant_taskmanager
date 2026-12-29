import { useEffect, useRef, useState } from 'react';
import { Icon } from '@iconify/react';
import apiClient from '../../lib/api';
import { secureUploadPath } from '../../lib/secureImage';

type State = { kind: 'idle' } | { kind: 'loading'; percent: number | null } | { kind: 'ready'; url: string } | { kind: 'error' };

const BUTTON = 'inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#FFFFFF] px-4 text-sm font-semibold text-[#151A22] transition-colors hover:bg-[#E3E6EB]';

/**
 * `/uploads/...` videosi va audiosi uchun `<video>` / `<audio>` o'rniga: ular token yubora olmaydi, server esa
 * tokensiz bermaydi. Fayl to'liq yuklab olingach ochiladi, shuning uchun faqat bosilganda yuklanadi. Tashqi manzil o'zgarishsiz.
 */
export function SecureMedia({ src, type, title, className = '' }: { src: string; type: 'video' | 'audio'; title: string; className?: string }) {
  const [state, setState] = useState<State>({ kind: 'idle' });
  const request = useRef<AbortController | null>(null);
  const path = secureUploadPath(src);
  const noun = type === 'video' ? 'Video' : 'Audio';

  useEffect(() => () => {
    request.current?.abort();
    setState({ kind: 'idle' });
  }, [src]);
  const url = state.kind === 'ready' ? state.url : null;
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);

  const load = async () => {
    const controller = new AbortController();
    request.current = controller;
    setState({ kind: 'loading', percent: null });
    try {
      const { data } = await apiClient.get<Blob>(path!, {
        responseType: 'blob',
        timeout: 0,
        signal: controller.signal,
        onDownloadProgress: ({ loaded, total }) => { if (total) setState({ kind: 'loading', percent: Math.round((loaded / total) * 100) }); },
      });
      if (!controller.signal.aborted) setState({ kind: 'ready', url: URL.createObjectURL(data) });
    } catch {
      if (!controller.signal.aborted) setState({ kind: 'error' });
    }
  };

  const playable = path ? url : src;
  if (playable) {
    return type === 'video'
      ? <video src={playable} controls playsInline autoPlay={Boolean(path)} aria-label={title} className={`w-full bg-black ${className}`} />
      : <audio src={playable} controls autoPlay={Boolean(path)} aria-label={title} className="w-full" />;
  }
  return (
    <div className={`flex w-full flex-col items-center justify-center gap-3 bg-[#151A22] p-4 text-center text-sm text-[#FFFFFF] ${type === 'video' ? 'aspect-video' : 'min-h-24'} ${className}`}>
      {state.kind === 'loading' ? (
        <>
          <progress aria-label={`${noun} yuklanmoqda`} max={100} value={state.percent ?? undefined} className="h-2 w-48 max-w-full accent-[#8FBFEA]" />
          <span className="tabular-nums">Yuklanmoqda{state.percent === null ? '…' : `: ${state.percent}%`}</span>
        </>
      ) : (
        <>
          {state.kind === 'error' && <p role="alert" className="m-0">{noun} yuklanmadi. Internet aloqasini tekshiring.</p>}
          <button type="button" onClick={() => void load()} aria-label={state.kind === 'error' ? `Qayta urinish: ${title}` : `${noun}ni ochish: ${title}`} className={BUTTON}>
            <Icon icon={state.kind === 'error' ? 'solar:refresh-bold-duotone' : 'solar:play-bold-duotone'} className="h-5 w-5" aria-hidden="true" />
            {state.kind === 'error' ? 'Qayta urinish' : `${noun}ni ochish`}
          </button>
        </>
      )}
    </div>
  );
}
