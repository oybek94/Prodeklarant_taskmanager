export interface FaqItem {
  id: number;
  question: string;
  answer: string;
  topic: string | null;
  imageUrl: string | null;
  imageDescription: string | null;
}

/** "to'lov", "to‘lov", "toʻlov" va "tolov" bitta so'z: apostrof qidiruvda hisobga olinmaydi */
const APOSTROPHE = "['‘’ʻʼ`´′]";
const APOSTROPHES = new RegExp(APOSTROPHE, 'g');
const wordPattern = (word: string): string =>
  [...word].map((char) => char.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')).join(`${APOSTROPHE}*`);

/** Qidiruvga yozilgan matn → so'zlar (ortiqcha bo'shliq va apostroflarsiz) */
export const searchWords = (query: string): string[] =>
  [...new Set(query.replace(APOSTROPHES, '').toLowerCase().split(/\s+/).filter(Boolean))];

const has = (text: string, word: string): boolean => new RegExp(wordPattern(word), 'iu').test(text);

/** Matnni belgilanadigan va oddiy bo'laklarga ajratadi */
export function markWords(text: string, words: string[]): { text: string; match: boolean }[] {
  if (words.length === 0) return [{ text, match: false }];
  const pattern = [...words].sort((a, b) => b.length - a.length).map(wordPattern).join('|');
  return text.split(new RegExp(`(${pattern})`, 'giu')).map((part, i) => ({ text: part, match: i % 2 === 1 })).filter((part) => part.text);
}

const PLACEHOLDER = /\[RASM JOYI[^\]\n]*\]?/gi;

/** Javobdagi "[RASM JOYI: ...]" — hali qo'yilmagan rasm o'rni: xodimga ko'rinmaydi, adminga alohida aytiladi */
export function readAnswer(answer: string): { text: string; missingImages: string[] } {
  const missingImages = [...answer.matchAll(PLACEHOLDER)].map(([found]) => found.replace(/^\[RASM JOYI\s*[:—-]?\s*/i, '').replace(/\]$/, '').trim());
  const lines = answer.split(/\r?\n/).flatMap((line) => {
    const rest = line.replace(PLACEHOLDER, '').trimEnd();
    return rest === line.trimEnd() || rest.trim() ? [rest] : [];
  });
  return { text: lines.join('\n').replace(/\n{3,}/g, '\n\n').trim(), missingImages };
}

/** Hamma so'z uchragan savollar; so'zlari savolning o'zida bo'lgani tepada */
export function searchFaq(items: FaqItem[], words: string[]): FaqItem[] {
  return items
    .flatMap((item) => {
      const everything = `${item.question}\n${item.topic ?? ''}\n${readAnswer(item.answer).text}\n${item.imageDescription ?? ''}`;
      if (!words.every((word) => has(everything, word))) return [];
      const inQuestion = words.filter((word) => has(item.question, word)).length;
      return [{ item, rank: words.length - inQuestion }];
    })
    .sort((a, b) => a.rank - b.rank)
    .map(({ item }) => item);
}

const BEFORE = 50;
const LENGTH = 160;

/** So'z savolda emas, javobda uchragan bo'lsa — o'sha joyi; aks holda bo'sh */
export function answerSnippet(item: FaqItem, words: string[]): string {
  const inAnswer = words.filter((word) => !has(item.question, word));
  if (inAnswer.length === 0) return '';
  const text = readAnswer(item.answer).text.replace(/\s+/g, ' ');
  const at = text.search(new RegExp(inAnswer.map(wordPattern).join('|'), 'iu'));
  if (at < 0) return '';
  const start = at <= BEFORE ? 0 : text.indexOf(' ', at - BEFORE) + 1;
  const end = start + LENGTH >= text.length ? text.length : text.lastIndexOf(' ', start + LENGTH);
  const cut = text.slice(start, Math.max(end, at + 1));
  return `${start > 0 ? '… ' : ''}${cut}${end < text.length ? ' …' : ''}`;
}

/** Javobdagi internet manzillari bosiladigan bo'lsin; gap oxiridagi nuqta havolaga kirmaydi */
export function splitLinks(text: string): { text: string; href?: string }[] {
  return text.split(/((?:https?:\/\/|www\.)[^\s<>"]*[^\s<>"'.,;:!?)\]»”’])/gi).flatMap((part, i) => {
    if (!part) return [];
    return i % 2 === 0 ? [{ text: part }] : [{ text: part, href: /^www\./i.test(part) ? `https://${part}` : part }];
  });
}

export interface TopicGroup { key: string; label: string; items: FaqItem[] }

export const topicKey = (topic: string | null): string => (topic ?? '').replace(APOSTROPHES, '').trim().toLowerCase();

/** Mavzular birinchi savolining o'rni bo'yicha; mavzusizlar oxirida */
export function groupByTopic(items: FaqItem[]): TopicGroup[] {
  const groups = new Map<string, TopicGroup>();
  for (const item of items) {
    const key = topicKey(item.topic);
    const group = groups.get(key) ?? { key, label: item.topic?.trim() || 'Boshqa savollar', items: [] };
    group.items.push(item);
    groups.set(key, group);
  }
  return [...groups.values()].sort((a, b) => Number(a.key === '') - Number(b.key === ''));
}

const swap = <T,>(list: T[], at: number, delta: -1 | 1): T[] | null => {
  const to = at + delta;
  if (at < 0 || to < 0 || to >= list.length) return null;
  const next = [...list];
  [next[at], next[to]] = [next[to], next[at]];
  return next;
};
const idsOf = (groups: TopicGroup[]): number[] => groups.flatMap(({ items }) => items.map(({ id }) => id));

/** Savolni mavzusi ichida bir qator suradi; suradigan joy bo'lmasa null */
export function moveQuestion(groups: TopicGroup[], id: number, delta: -1 | 1): number[] | null {
  const group = groups.find(({ items }) => items.some((item) => item.id === id));
  const items = group && swap(group.items, group.items.findIndex((item) => item.id === id), delta);
  return items ? idsOf(groups.map((other) => (other === group ? { ...other, items } : other))) : null;
}

/** Mavzuni butun savollari bilan suradi; "Boshqa savollar" doim oxirida qoladi */
export function moveTopic(groups: TopicGroup[], key: string, delta: -1 | 1): number[] | null {
  const named = groups.filter((group) => group.key);
  const moved = swap(named, named.findIndex((group) => group.key === key), delta);
  return moved ? idsOf([...moved, ...groups.filter((group) => !group.key)]) : null;
}

export const isVideoUrl = (url: string): boolean => /\/videos\/|\.(mp4|webm|ogv|mov)(?:$|[?#])/i.test(url);
