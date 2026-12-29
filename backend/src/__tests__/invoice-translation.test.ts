/**
 * Inglizcha invoys tarjimasi: AI javobini tekshirish va keshlash.
 *
 * Kesh kaliti — MATNNING O'ZI. Ilgari kalitda tovar qatori id si bor edi, invoys saqlanganda
 * esa qatorlar o'chirilib yangi id bilan yoziladi: har saqlashdan keyin hammasi qayta so'ralardi.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({ create: vi.fn(), findUnique: vi.fn(), findMany: vi.fn(), updateMany: vi.fn() }));
vi.mock('../prisma', () => ({ prisma: { invoice: { findUnique: m.findUnique, findMany: m.findMany, updateMany: m.updateMany } } }));
vi.mock('../ai/openai.client', () => ({ default: { getClient: () => ({ chat: { completions: { create: m.create } } }) } }));

import { translateTexts, translationProblem } from '../services/translate.service';
import { TranslationQuotaError, translateInvoiceTexts } from '../services/invoice-translation.service';

/** AI o'rniga: berilgan lug'at bo'yicha javob beradi, so'ralgan matnlarni yozib boradi */
const asked: string[][] = [];
const aiAnswers = (...rounds: Record<string, string>[]) => {
  let round = 0;
  m.create.mockImplementation(async ({ messages }: { messages: { content: string }[] }) => {
    const request = JSON.parse(messages[1].content) as Record<string, string>;
    const answers = rounds[Math.min(round++, rounds.length - 1)];
    asked.push(Object.values(request));
    const reply = Object.fromEntries(Object.entries(request).flatMap(([id, text]) => (text in answers ? [[id, answers[text]]] : [])));
    return { choices: [{ message: { content: JSON.stringify(reply) } }] };
  });
};

const UPDATED_AT = new Date('2026-12-29T10:00:00Z');
const invoice = (additionalInfo: unknown = {}) => ({ id: 5, clientId: 2, additionalInfo });
const noLimit = () => null;
const written = () => m.updateMany.mock.calls[0][0].data.additionalInfo;

beforeEach(() => {
  vi.resetAllMocks();
  asked.length = 0;
  m.findMany.mockResolvedValue([]);
  m.findUnique.mockResolvedValue({ additionalInfo: {}, updatedAt: UPDATED_AT });
  m.updateMany.mockResolvedValue({ count: 1 });
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

describe('translationProblem — tarjimani hujjatga chiqarish mumkinmi', () => {
  const details = 'Банк: Ипотека\nр/с 20208000000000000001\nSWIFT: SABRRUMM\nmail@firma.uz';

  it("to'g'ri tarjima o'tadi", () => {
    expect(translationProblem(details, 'Bank: Ipoteka\nAcc. 20208000000000000001\nSWIFT: SABRRUMM\nmail@firma.uz')).toBeNull();
    expect(translationProblem('15 января 2026 г.', 'January 15, 2026')).toBeNull();
    expect(translationProblem('нетто 1000 кг', 'net 1,000 kg')).toBeNull();
    expect(translationProblem('площадь 20 м2', 'area 20 m²')).toBeNull();
  });

  it.each([
    ['hisob raqami buzilgan', details.replace('0001', '0010')],
    ['SWIFT buzilgan', details.replace('SABRRUMM', 'SABRUMM')],
    ['email buzilgan', details.replace('firma', 'company')],
  ])('%s', (_name, broken) => {
    const translated = broken.replace('Банк: Ипотека', 'Bank: Ipoteka').replace('р/с', 'Acc.');
    expect(translationProblem(details, translated)).not.toBeNull();
  });

  it("kirill harfi qolgan, bo'sh yoki qatorlari yopishgan tarjima o'tmaydi", () => {
    expect(translationProblem('ул. Леваневского', 'Levanевского str.')).not.toBeNull();
    expect(translationProblem('Москва', 'Москва')).not.toBeNull();
    expect(translationProblem('Москва', ' ')).not.toBeNull();
    expect(translationProblem('Банк\nСчёт', 'Bank Account')).not.toBeNull();
  });
});

it("uzun matnda ham tekshiruv tez (email qidiruvi kvadratik emas)", () => {
  const long = 'a'.repeat(200_000);
  const startedAt = performance.now();
  expect(translationProblem(long, long)).toBeNull();
  expect(performance.now() - startedAt).toBeLessThan(1000);
});

describe('translateTexts', () => {
  it("matn AI'ga bir marta, kalit nomisiz ketadi", async () => {
    aiAnswers({ Москва: 'Moscow', Казань: 'Kazan' });
    const result = await translateTexts(['Москва', 'Казань', 'Москва']);
    expect(asked).toEqual([['Москва', 'Казань']]);
    expect(Object.fromEntries(result)).toEqual({ Москва: 'Moscow', Казань: 'Kazan' });
  });

  it("tekshiruvdan o'tmagan matngina qayta so'raladi, bu safar qatorma-qator", async () => {
    const details = 'Банк: Ипотека\n\nСчёт 2020';
    aiAnswers(
      { Москва: 'Moscow', [details]: 'Bank: Ipoteka, Account 2020' },
      { 'Банк: Ипотека': 'Bank: Ipoteka', 'Счёт 2020': 'Account 2020' },
    );
    const result = await translateTexts(['Москва', details]);
    expect(asked[1]).toEqual(['Банк: Ипотека', 'Счёт 2020']);
    expect(result.get(details)).toBe('Bank: Ipoteka\n\nAccount 2020');
  });

  it("qayta so'rashda ham buzilgan bo'lsa natijaga kirmaydi, qolganlari saqlanadi", async () => {
    aiAnswers({ Москва: 'Moscow', 'Счёт 2020': 'Account 2002' });
    expect(Object.fromEntries(await translateTexts(['Москва', 'Счёт 2020']))).toEqual({ Москва: 'Moscow' });
    expect(m.create).toHaveBeenCalledTimes(2);
  });

  it("AI ishlamasa xato tashlanadi — ruscha matn tarjima o'rniga qaytmaydi", async () => {
    m.create.mockRejectedValue(new Error('AI yiqildi'));
    await expect(translateTexts(['Москва'])).rejects.toThrow('AI yiqildi');
  });

  it("manbada savdo belgisi bo'lsa tarjimada qoladi, bo'lmasa olib tashlanadi", async () => {
    aiAnswers({ 'Сок ТМ Водий': 'Juice TM Vodiy', 'ООО Хоразм': 'Khorazm™ LLC' });
    const result = await translateTexts(['Сок ТМ Водий', 'ООО Хоразм']);
    expect([...result.values()]).toEqual(['Juice TM Vodiy', 'Khorazm LLC']);
  });
});

describe('translateInvoiceTexts — kesh', () => {
  it("saqlashdan keyin kalit o'zgarsa ham matn o'sha bo'lsa AI chaqirilmaydi", async () => {
    const own = { translatedRequisitesEn: { item_name_101: { source: 'Виноград', translated: 'Grapes' } } };
    const result = await translateInvoiceTexts(invoice(own), { item_name_0: 'Виноград', item_name_1: 'Виноград' }, noLimit);
    expect(result).toEqual({ item_name_0: 'Grapes', item_name_1: 'Grapes' });
    expect(m.create).not.toHaveBeenCalled();
    expect(m.findMany).not.toHaveBeenCalled();
    expect(m.updateMany).not.toHaveBeenCalled();
  });

  it("shu mijozning oldingi invoysidagi tarjima ishlatiladi (eng yangisi)", async () => {
    m.findMany.mockResolvedValue([
      { additionalInfo: { translatedRequisitesEn: [{ source: 'ООО Водий', translated: 'Vodiy LLC' }] } },
      { additionalInfo: { translatedRequisitesEn: { sellerName: { source: 'ООО Водий', translated: 'Vodii LLC' } } } },
    ]);
    expect(await translateInvoiceTexts(invoice(), { sellerName: 'ООО Водий' }, noLimit)).toEqual({ sellerName: 'Vodiy LLC' });
    expect(m.create).not.toHaveBeenCalled();
    expect(m.findMany.mock.calls[0][0].where).toMatchObject({ clientId: 2, id: { not: 5 } });
    expect(written().translatedRequisitesEn).toEqual([{ source: 'ООО Водий', translated: 'Vodiy LLC' }]);
  });

  it("ilgari xato bilan keshlangan ruscha matn tarjima hisoblanmaydi", async () => {
    aiAnswers({ Москва: 'Moscow' });
    const poisoned = { translatedRequisitesEn: { destination: { source: 'Москва', translated: 'Москва' } } };
    expect(await translateInvoiceTexts(invoice(poisoned), { destination: 'Москва' }, noLimit)).toEqual({ destination: 'Moscow' });
  });

  it("tarjima paytida saqlangan invoys ma'lumoti eskisi bilan bosib yozilmaydi", async () => {
    aiAnswers({ Москва: 'Moscow' });
    m.findUnique.mockResolvedValue({ additionalInfo: { vehicleNumber: 'YANGI' }, updatedAt: UPDATED_AT });
    await translateInvoiceTexts(invoice({ vehicleNumber: 'ESKI' }), { destination: 'Москва' }, noLimit);
    expect(written().vehicleNumber).toBe('YANGI');
    // Oradagi saqlash updatedAt ni o'zgartiradi — unda yozuv umuman tegmaydi
    expect(m.updateMany.mock.calls[0][0].where).toEqual({ id: 5, updatedAt: UPDATED_AT });
    expect(m.updateMany.mock.calls[0][0].data.updatedAt).toEqual(UPDATED_AT);
  });

  it("tarjima qilinmagan matn javobda ham, keshda ham bo'lmaydi", async () => {
    aiAnswers({ Москва: 'Moscow' });
    expect(await translateInvoiceTexts(invoice(), { a: 'Москва', b: 'Казань' }, noLimit)).toEqual({ a: 'Moscow' });
    expect(written().translatedRequisitesEn).toEqual([{ source: 'Москва', translated: 'Moscow' }]);
  });

  it("kesh yozilmasa ham tarjima qaytadi", async () => {
    aiAnswers({ Москва: 'Moscow' });
    m.updateMany.mockRejectedValue(new Error('baza band'));
    expect(await translateInvoiceTexts(invoice(), { a: 'Москва' }, noLimit)).toEqual({ a: 'Moscow' });
  });

  it("AI chegarasi faqat yangi matn bo'lsa to'xtatadi", async () => {
    const full = () => 'chegara tugadi';
    const own = { translatedRequisitesEn: [{ source: 'Москва', translated: 'Moscow' }] };
    expect(await translateInvoiceTexts(invoice(own), { a: 'Москва' }, full)).toEqual({ a: 'Moscow' });
    await expect(translateInvoiceTexts(invoice(own), { a: 'Казань' }, full)).rejects.toBeInstanceOf(TranslationQuotaError);
    expect(m.create).not.toHaveBeenCalled();
  });
});
