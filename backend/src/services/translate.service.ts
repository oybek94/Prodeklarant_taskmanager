import OpenAIClient from '../ai/openai.client';
import { samplingParams, translationModel } from '../ai/models';

/** Brauzer so'rovni 60 soniyada uzadi — ikkala urinish ham shu vaqtga sig'ishi kerak */
const CALL_TIMEOUT_MS = 25_000;

const TRADEMARK = /[™®]|ТМ|\bTM\b/;

/**
 * Tidy up an AI translation before it is drawn / cached.
 *
 * The model sometimes invents a trademark sign ("ООО Хоразм" -> "Khorazm™ LLC"),
 * which would be a NEW error in a customs document, so those are removed and the
 * gap they leave behind is closed. A mark that IS in the source stays.
 *
 * Only HORIZONTAL whitespace is collapsed. `\s` also covers `\n`, and collapsing
 * that flattened multi-line requisites — copied verbatim out of the contract,
 * where the line breaks carry meaning (bank, account, SWIFT each on their own
 * line) — into one long paragraph. The Russian PDF never touches the text, so
 * the English one must keep the exact same layout.
 */
export const cleanTranslatedText = (text: string, source = ''): string =>
  (TRADEMARK.test(source) ? text : text.replace(/[™®]|ТМ|\bTM\b/g, ''))
    .replace(/[^\S\r\n]+/g, ' ')
    .replace(/[^\S\r\n]+\./g, '.') // fix the space before a dot left by TM removal
    .split(/\r?\n/)
    .map((line) => line.trim())
    .join('\n')
    .trim();

const nonEmptyLines = (text: string): string[] => text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);

/** So'z tartibi o'zgarishi ("15 января" → "January 15") yoki minglik ajratkichi ("1000" → "1,000") xato emas */
const sameNumbers = (source: string, translated: string): boolean => {
  const [a, b] = [source.normalize('NFKC'), translated.normalize('NFKC')]; // "м2" → "m²"
  const runs = (text: string) => (text.match(/\d+/g) ?? []).sort().join(' ');
  const digits = (text: string) => text.replace(/\D/g, '');
  return runs(a) === runs(b) || digits(a) === digits(b);
};

/**
 * Harfma-harf saqlanishi shart: email, harf-raqamli kod (IPJSUZ22), SWIFT/BIC dan keyingi kod.
 * Email qismlari uzunligi cheklangan: cheksiz `+` da uzun matn serverni soniyalab band qilardi.
 */
const identifiers = (text: string): string[] => [
  ...(text.match(/(?<![\w.+-])[\w.+-]{1,64}@[\w-]{1,63}(?:\.[\w-]{1,63})+/g) ?? []),
  ...(text.match(/\b(?=[A-Z0-9]*\d)(?=[A-Z0-9]*[A-Z])[A-Z0-9]{6,}\b/g) ?? []),
  ...[...text.matchAll(/(?:SWIFT|СВИФТ|BIC)[^A-Z0-9]{0,10}([A-Z0-9]{8,11})\b/g)].map((match) => match[1]),
];

/**
 * Tarjimani bojxona hujjatiga chiqarib bo'lmasligining sababi; hammasi joyida bo'lsa null.
 * Keshdagi yozuvlar ham shu yerdan o'tadi: ilgari AI ishlamaganda ruscha matnning o'zi
 * "tarjima" bo'lib keshlangan, qatorlari yopishgan eski yozuvlar ham bor.
 */
export function translationProblem(source: string, translated: string): string | null {
  if (!translated.trim()) return "bo'sh";
  if (/[\u0400-\u04FF]/.test(translated)) return 'kirill harfi qolgan';
  if (nonEmptyLines(source).length !== nonEmptyLines(translated).length) return "qatorlar soni o'zgargan";
  if (!sameNumbers(source, translated)) return "raqam o'zgargan";
  if (identifiers(source).some((id) => !translated.includes(id))) return "email yoki SWIFT o'zgargan";
  return null;
}

/** Tarjimasi qat'iy belgilangan nomlar */
const applyFixedNames = (text: string): string =>
  text.replace(/АО ["«]АРВИАЙ \(РАШЕН ВЕНЧУР ИНВЕСТМЕНТС\)["»]/gi, 'JSC "RVI (RUSSIAN VENTURE INVESTMENTS)"');

const SYSTEM_PROMPT = `You are a professional translator for international trade documents. The user sends a JSON object with texts from one commercial invoice for exported goods (mostly fresh fruit and vegetables): party names, addresses, bank details, goods names, packaging types, units, notes. Translate every value from Russian (or Uzbek) to English. Copy every number, INN, bank account number, SWIFT code, phone number, email address, and other identifier exactly as written, digit for digit; never spell numbers out in words. Write the labels "ИНН" and "КПП" as "INN" and "KPP" (never "TIN"). For company names, transliterate them if they don't have a common English equivalent (e.g. "ООО" → "LLC", "ЗАО" → "CJSC"). For addresses, transliterate city/region names. The result must not contain any Cyrillic letters. Preserve the line structure of every value exactly: a value containing line breaks must come back with the same number of lines in the same order, translating each line in place — never merge lines into a paragraph, never split one line into several, never add or drop blank lines. Do not add any trademark symbols (like ™, ®, TM) or other special characters that are not present in the original text. Return a JSON object with the same keys but English values.`;

/** Bitta AI so'rovi. Kalit — tartib raqami: maydon nomini yuborish va qaytartirish ortiqcha token edi */
async function askModel(texts: string[], maxRetries: number): Promise<Map<string, string>> {
  const model = translationModel();
  const response = await OpenAIClient.getClient().chat.completions.create({
    model,
    ...samplingParams(model, 0.1),
    response_format: { type: 'json_object' },
    messages: [
      { role: 'system', content: SYSTEM_PROMPT },
      { role: 'user', content: JSON.stringify(Object.fromEntries(texts.map((text, i) => [i + 1, applyFixedNames(text)]))) },
    ],
  }, { timeout: CALL_TIMEOUT_MS, maxRetries });

  const reply: unknown = JSON.parse(response.choices[0]?.message?.content || '{}');
  const answers = (reply && typeof reply === 'object' ? reply : {}) as Record<string, unknown>;
  const result = new Map<string, string>();
  texts.forEach((source, i) => {
    const answer = answers[String(i + 1)];
    if (typeof answer === 'string') result.set(source, cleanTranslatedText(answer, source));
  });
  return result;
}

/**
 * Ruscha matnlarni inglizchaga o'giradi: manba matn → tarjima.
 *
 * Tekshiruvdan o'tmagan matnlar bir marta qayta so'raladi — qatorma-qator, shunda qatorlar
 * yopishib qolmaydi. Baribir yaroqsiz bo'lsa natijaga KIRMAYDI (chaqiruvchi foydalanuvchini
 * ogohlantiradi). AI umuman ishlamasa xato tashlanadi: ruscha matn tarjima o'rnida qaytmasin.
 */
export async function translateTexts(sources: string[]): Promise<Map<string, string>> {
  const texts = [...new Set(sources.map((text) => text.trim()).filter(Boolean))];
  const result = new Map<string, string>();
  if (texts.length === 0) return result;

  const startedAt = Date.now();
  const accept = (source: string, translated: string | undefined): void => {
    if (translated !== undefined && !translationProblem(source, translated)) result.set(source, translated);
  };

  const first = await askModel(texts, 1);
  texts.forEach((text) => accept(text, first.get(text)));

  const failed = texts.filter((text) => !result.has(text));
  if (failed.length === 0 || Date.now() - startedAt > CALL_TIMEOUT_MS) return result;

  try {
    const byLine = await askModel([...new Set(failed.flatMap(nonEmptyLines))], 0);
    failed.forEach((text) => accept(text, text.split(/\r?\n/).map((line) => byLine.get(line.trim()) ?? '').join('\n')));
  } catch (error) {
    console.error('Tarjimani qayta so\'rashda xato:', error instanceof Error ? error.message : error);
  }
  const rejected = failed.filter((text) => !result.has(text)).length;
  if (rejected > 0) console.warn(`[tarjima] ${rejected} ta matn tekshiruvdan o'tmadi`);
  return result;
}
