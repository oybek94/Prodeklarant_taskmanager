import { useEffect, useState, type ImgHTMLAttributes } from 'react';
import { cachedImageUrl, loadSecureImage } from '../../lib/secureImage';

type SecureImageProps = Omit<ImgHTMLAttributes<HTMLImageElement>, 'src'> & { src: string; alt: string };

/** `/uploads/...` rasmi uchun `<img>` o'rniga: rasmni token bilan oladi. Tashqi manzillar o'zgarishsiz. */
export const SecureImage = ({ src, alt, ...rest }: SecureImageProps) => {
  const [state, setState] = useState<{ src: string; url?: string; failed?: boolean }>({ src });
  const url = cachedImageUrl(src) ?? (state.src === src ? state.url : undefined);

  useEffect(() => {
    if (cachedImageUrl(src)) return;
    let cancelled = false;
    loadSecureImage(src)
      .then((loaded) => { if (!cancelled) setState({ src, url: loaded }); })
      .catch(() => { if (!cancelled) setState({ src, failed: true }); });
    return () => { cancelled = true; };
  }, [src]);

  if (url) return <img {...rest} src={url} alt={alt} />;
  if (state.src === src && state.failed) return <span className="text-xs text-red-600">Rasm yuklanmadi{alt ? ` (${alt})` : ''}</span>;
  return null;
};
