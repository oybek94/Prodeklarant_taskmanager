import { describe, expect, it } from 'vitest';
import { answerSnippet, groupByTopic, isVideoUrl, markWords, moveQuestion, moveTopic, readAnswer, searchFaq, searchWords, splitLinks, type FaqItem } from './faqText';

const item = (id: number, over: Partial<FaqItem> = {}): FaqItem => ({ id, question: `Savol ${id}`, answer: 'Javob', topic: null, imageUrl: null, imageDescription: null, ...over });
const ids = (items: FaqItem[]) => items.map(({ id }) => id);

describe('qidiruv', () => {
  const list = [item(1, { answer: 'Davlat to‘lovi bank orqali qilinadi' }), item(2, { question: "To'lov tartibi (CMR)" }), item(3, { topic: 'Tranzit' })];

  it.each(["to'lov", 'to‘lov', 'toʻlov', 'tolov', "  TO'LOV  "])('%s: apostrofning turi, katta harf va ortiqcha bo\'shliq xalaqit bermaydi', (query) => {
    expect(ids(searchFaq(list, searchWords(query)))).toEqual([2, 1]);
  });

  it("so'zlar istalgan tartibda, lekin hammasi uchrashi kerak; maxsus belgi xato bermaydi", () => {
    expect(ids(searchFaq(list, searchWords("bank to'lovi")))).toEqual([1]);
    expect(ids(searchFaq(list, searchWords('tranzit')))).toEqual([3]);
    expect(ids(searchFaq(list, searchWords('(cmr)')))).toEqual([2]);
    expect(searchFaq(list, searchWords('*[+'))).toEqual([]);
    expect(searchWords(" ' ")).toEqual([]);
  });

  it("belgilash matnni o'zgartirmaydi", () => {
    const parts = markWords('Davlat to‘lovi va Toʻlov', searchWords("to'lov"));
    expect(parts.filter((part) => part.match).map((part) => part.text)).toEqual(['to‘lov', 'Toʻlov']);
    expect(parts.map((part) => part.text).join('')).toBe('Davlat to‘lovi va Toʻlov');
  });

  it("so'z savolda bo'lmasa, javobdagi joyi ko'rsatiladi", () => {
    const long = item(1, { answer: `${"boshqa gap ".repeat(30)}muhr shu yerda ${"davomi ".repeat(60)}` });
    const snippet = answerSnippet(long, ['muhr']);
    expect(snippet).toMatch(/^… .*muhr shu yerda.* …$/);
    expect(snippet.length).toBeLessThan(180);
    expect(answerSnippet(item(1), ['savol'])).toBe('');
  });
});

describe('javob matni', () => {
  it('tugallanmagan "[RASM JOYI]" matndan chiqariladi, yonidagi gap qoladi', () => {
    expect(readAnswer("Birinchi\n[RASM JOYI: muhr namunasi]\n\nIkkinchi [RASM JOYI]\noxiri")).toEqual({ text: 'Birinchi\n\nIkkinchi\noxiri', missingImages: ['muhr namunasi', ''] });
    expect(readAnswer('Bir\n\nikki').text).toBe('Bir\n\nikki');
  });

  it('havola ajratiladi, gap oxiridagi nuqta unga kirmaydi', () => {
    expect(splitLinks("Sayt: https://singlewindow.uz/a?b=1. Yoki (www.customs.uz)").filter((part) => part.href)).toEqual([
      { text: 'https://singlewindow.uz/a?b=1', href: 'https://singlewindow.uz/a?b=1' },
      { text: 'www.customs.uz', href: 'https://www.customs.uz' },
    ]);
    expect(splitLinks('javascript:alert(1)')).toEqual([{ text: 'javascript:alert(1)' }]);
  });

  it('video manzili taniladi', () => {
    expect(['/uploads/videos/a.mp4', 'https://a.uz/b.webm?x=1'].map(isVideoUrl)).toEqual([true, true]);
    expect(isVideoUrl('/uploads/images/a.png')).toBe(false);
  });
});

describe('tartib', () => {
  const groups = groupByTopic([item(1, { topic: 'CMR' }), item(2), item(3, { topic: 'Tranzit' }), item(4, { topic: ' cmr ' }), item(5, { topic: 'CMR' })]);

  it("bir xil mavzu (katta-kichik harf farqsiz) birga, mavzusizlar oxirida", () => {
    expect(groups.map((group) => [group.label, ids(group.items)])).toEqual([['CMR', [1, 4, 5]], ['Tranzit', [3]], ['Boshqa savollar', [2]]]);
  });

  it("savol mavzusi ichida, mavzu esa butunicha suriladi; chetida hech narsa bo'lmaydi", () => {
    expect(moveQuestion(groups, 4, -1)).toEqual([4, 1, 5, 3, 2]);
    expect(moveQuestion(groups, 1, -1)).toBeNull();
    expect(moveQuestion(groups, 3, 1)).toBeNull();
    expect(moveTopic(groups, 'tranzit', -1)).toEqual([3, 1, 4, 5, 2]);
    expect(moveTopic(groups, 'tranzit', 1)).toBeNull();
  });
});
