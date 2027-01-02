import { describe, expect, it } from 'vitest';
import { numberToWordsEn, numberToWordsRu } from './invoiceUtils';

describe('Сумма прописью', () => {
  it.each([
    [1, 'Один доллар США'],
    [2, 'Два доллара США'],
    [5, 'Пять долларов США'],
    [11, 'Одиннадцать долларов США'],
    [12, 'Двенадцать долларов США'],
    [21, 'Двадцать один доллар США'],
    [22, 'Двадцать два доллара США'],
    [111, 'Сто одиннадцать долларов США'],
    [1000, 'Одна тысяча долларов США'],
    [2000, 'Две тысячи долларов США'],
    [13151.5, 'Тринадцать тысяч сто пятьдесят один доллар США 50 центов'],
    [21001, 'Двадцать одна тысяча один доллар США'],
    [22454, 'Двадцать две тысячи четыреста пятьдесят четыре доллара США'],
    [112000, 'Сто двенадцать тысяч долларов США'],
    [1_000_000, 'Один миллион долларов США'],
    [122_000_003, 'Сто двадцать два миллиона три доллара США'],
    [2_001_000_000, 'Два миллиарда один миллион долларов США'],
  ])('%d USD', (amount, words) => {
    expect(numberToWordsRu(amount, 'USD')).toBe(words);
  });

  it('sent ham songa moslashadi, butun qismi nol bo‘lsa «Ноль» yoziladi', () => {
    expect(numberToWordsRu(3.01, 'USD')).toBe('Три доллара США 1 цент');
    expect(numberToWordsRu(3.22, 'USD')).toBe('Три доллара США 22 цента');
    expect(numberToWordsRu(3.11, 'USD')).toBe('Три доллара США 11 центов');
    expect(numberToWordsRu(0.5, 'USD')).toBe('Ноль долларов США 50 центов');
    expect(numberToWordsRu(0, 'USD')).toBe('Ноль долларов США');
    expect(numberToWordsEn(3.01, 'USD')).toBe('Three US Dollars 1 cent');
  });

  it('boshqa valyutalar', () => {
    expect(numberToWordsRu(21.02, 'RUB')).toBe('Двадцать один рубль РФ 2 копейки');
    expect(numberToWordsRu(42, 'RUB')).toBe('Сорок два рубля РФ');
    expect(numberToWordsRu(21.21, 'EUR')).toBe('Двадцать один евро 21 евроцент');
    expect(numberToWordsRu(21, 'UZS')).toBe('Двадцать один узбекский сум');
    expect(numberToWordsRu(165_000_000, 'UZS')).toBe('Сто шестьдесят пять миллионов узбекских сум');
  });

  // Brauzerning o'z rus tili qoidasi bilan solishtiriladi: ro'yxatga kirmagan sonlar ham tekshiriladi
  it("1 dan 2500 gacha har bir songa va mingga to'g'ri shakl tanlanadi", () => {
    const rule = new Intl.PluralRules('ru');
    const dollars: Record<string, string> = { one: 'доллар США', few: 'доллара США', many: 'долларов США' };
    const thousands: Record<string, string> = { one: 'тысяча', few: 'тысячи', many: 'тысяч' };
    const wrong: string[] = [];
    for (let n = 1; n <= 2500; n++) {
      const text = numberToWordsRu(n, 'USD');
      if (!text.endsWith(` ${dollars[rule.select(n)]}`) || /\s\s/.test(text)) wrong.push(text);
      if (n > 999) continue;
      const big = numberToWordsRu(n * 1000, 'USD');
      if (!big.endsWith(` ${thousands[rule.select(n)]} долларов США`) || /(один|два) тысяч|\s\s/.test(big)) wrong.push(big);
    }
    expect(wrong).toEqual([]);
  });
});
