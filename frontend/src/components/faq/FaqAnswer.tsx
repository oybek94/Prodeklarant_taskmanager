import { useState } from 'react';
import { Icon } from '@iconify/react';
import { Modal } from '../common/Modal';
import { SecureImage } from '../common/SecureImage';
import { SecureMedia } from '../common/SecureMedia';
import { LINK, MUTED } from '../common/ui';
import { Marked } from './Marked';
import { isVideoUrl, readAnswer, splitLinks, type FaqItem } from './faqText';

/** Javob matni, rasmi yoki videosi. Faqat savol ochilganda chiziladi: yopiq savolning rasmi yuklanmaydi */
export function FaqAnswer({ item, words, isAdmin }: { item: FaqItem; words: string[]; isAdmin: boolean }) {
  const { text, missingImages } = readAnswer(item.answer);
  return (
    <>
      <div className="max-w-[70ch] text-base leading-7 break-words whitespace-pre-wrap">
        {splitLinks(text).map((part, i) => (part.href
          ? <a key={i} href={part.href} target="_blank" rel="noopener noreferrer" className={`underline underline-offset-2 ${LINK}`}>{part.text}</a>
          : <Marked key={i} text={part.text} words={words} />))}
      </div>
      {item.imageUrl && <FaqMedia url={item.imageUrl} description={item.imageDescription} question={item.question} />}
      {isAdmin && missingImages.length > 0 && (
        <p className="m-0 mt-4 flex items-start gap-2 rounded-xl bg-[#FFF6E0] px-3 py-2.5 text-sm text-[#7A4B00] dark:bg-[#3A2E10] dark:text-[#F5D08A]">
          <Icon icon="solar:gallery-remove-bold-duotone" className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Rasm qo'yilmagan{missingImages.some(Boolean) && `: ${missingImages.filter(Boolean).join('; ')}`}. Buni faqat admin ko'radi.</span>
        </p>
      )}
    </>
  );
}

function FaqMedia({ url, description, question }: { url: string; description: string | null; question: string }) {
  const [zoomed, setZoomed] = useState(false);
  const alt = description || `${question} — rasm`;
  return (
    <figure className="m-0 mt-4 max-w-2xl">
      <div className="overflow-hidden rounded-xl border border-[#E3E6EB] dark:border-gray-700">
        {isVideoUrl(url) ? <SecureMedia src={url} type="video" title={description || question} className="max-h-[70vh]" /> : (
          <button type="button" onClick={() => setZoomed(true)} aria-label={`Rasmni kattalashtirish: ${alt}`} className="flex min-h-24 w-full cursor-zoom-in items-center justify-center bg-[#F4F6F9] p-0 dark:bg-gray-900">
            {/* Hujjat namunasining cheti ham kerak: qirqilmaydi */}
            <SecureImage src={url} alt={alt} className="max-h-[420px] max-w-full object-contain" />
          </button>
        )}
      </div>
      {description && <figcaption className={`mt-2 text-sm ${MUTED}`}>{description}</figcaption>}
      {zoomed && (
        <Modal title={description || question} icon="solar:gallery-bold-duotone" size="full" onClose={() => setZoomed(false)}>
          <SecureImage src={url} alt={alt} className="mx-auto max-w-full" />
        </Modal>
      )}
    </figure>
  );
}
