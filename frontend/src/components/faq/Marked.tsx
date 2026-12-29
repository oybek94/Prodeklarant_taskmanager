import { markWords } from './faqText';

/** Qidirilgan so'zlar belgilangan matn */
export function Marked({ text, words }: { text: string; words: string[] }) {
  return markWords(text, words).map((part, i) => (part.match
    ? <mark key={i} className="rounded-sm bg-[#FFE08A] text-[#151A22]">{part.text}</mark>
    : part.text));
}
