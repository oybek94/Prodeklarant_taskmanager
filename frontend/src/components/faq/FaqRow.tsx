import { useId } from 'react';
import { Icon } from '@iconify/react';
import toast from 'react-hot-toast';
import { DANGER_BUTTON, LINK, MUTED, SECONDARY } from '../common/ui';
import { FaqAnswer } from './FaqAnswer';
import { Marked } from './Marked';
import { answerSnippet, type FaqItem } from './faqText';

export interface FaqAdminActions {
  edit: () => void;
  remove: () => void;
  /** Qidiruvda berilmaydi: u yerda tartib boshqa */
  move?: (delta: -1 | 1) => void;
  isFirst?: boolean;
  isLast?: boolean;
}

const copyLink = async (id: number) => {
  try {
    await navigator.clipboard.writeText(`${window.location.origin}/faq?savol=${id}`);
    toast.success('Havola nusxalandi');
  } catch {
    toast.error("Havola nusxalanmadi. Uni brauzerning manzil qatoridan oling.");
  }
};

/** Bitta savol: bosilsa javobi shu yerda ochiladi. Admin amallari ochiq javob ostida turadi */
export function FaqRow({ item, open, words, admin, onToggle }: {
  item: FaqItem;
  open: boolean;
  words: string[];
  admin?: FaqAdminActions;
  onToggle: () => void;
}) {
  const id = useId();
  const snippet = open ? '' : answerSnippet(item, words);
  return (
    <li id={`savol-${item.id}`} className="scroll-mt-4 border-b border-[#E3E6EB] last:border-b-0 dark:border-gray-700">
      <h3 className="m-0">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          aria-controls={open ? `${id}-answer` : undefined}
          aria-labelledby={`${id}-question`}
          aria-describedby={snippet ? `${id}-snippet` : undefined}
          className="flex min-h-14 w-full items-start gap-3 px-4 py-4 text-left -outline-offset-2 transition-colors hover:bg-[#F4F6F9] sm:px-5 dark:hover:bg-gray-700"
        >
          <span className="min-w-0 flex-1">
            <span id={`${id}-question`} className="block text-base leading-6 font-semibold break-words"><Marked text={item.question} words={words} /></span>
            {snippet && <span id={`${id}-snippet`} className={`mt-1 block text-sm leading-5 font-normal break-words ${MUTED}`}><Marked text={snippet} words={words} /></span>}
            {words.length > 0 && item.topic && <span className={`mt-1 block text-[13px] font-medium ${LINK}`}>{item.topic}</span>}
          </span>
          <Icon icon="solar:alt-arrow-down-linear" className={`mt-0.5 h-5 w-5 shrink-0 transition-transform motion-reduce:transition-none ${MUTED} ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
        </button>
      </h3>
      {open && (
        <div id={`${id}-answer`} className="px-4 pt-1 pb-5 sm:px-5">
          <FaqAnswer item={item} words={words} isAdmin={Boolean(admin)} />
          <div className="mt-5 flex flex-wrap gap-2">
            <button type="button" onClick={() => void copyLink(item.id)} aria-label={`Havolani nusxalash: ${item.question}`} className={SECONDARY}>
              <Icon icon="solar:link-bold-duotone" className="h-4 w-4" aria-hidden="true" />Havolani nusxalash
            </button>
            {admin && (
              <>
                <button type="button" onClick={admin.edit} aria-label={`Tahrirlash: ${item.question}`} className={SECONDARY}>Tahrirlash</button>
                {admin.move && (
                  <>
                    <button type="button" id={`yuqoriga-${item.id}`} disabled={admin.isFirst} onClick={() => admin.move?.(-1)} aria-label={`Yuqoriga surish: ${item.question}`} className={SECONDARY}>Yuqoriga</button>
                    <button type="button" id={`pastga-${item.id}`} disabled={admin.isLast} onClick={() => admin.move?.(1)} aria-label={`Pastga surish: ${item.question}`} className={SECONDARY}>Pastga</button>
                  </>
                )}
                <button type="button" onClick={admin.remove} aria-label={`O'chirish: ${item.question}`} className={`${DANGER_BUTTON} sm:ml-auto`}>O'chirish</button>
              </>
            )}
          </div>
        </div>
      )}
    </li>
  );
}
