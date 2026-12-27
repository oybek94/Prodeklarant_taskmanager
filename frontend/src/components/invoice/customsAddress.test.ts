import { describe, expect, it } from 'vitest';
import { customsAddressForTerm } from './customsAddress';

const contract = { deliveryTerms: 'CPT Moskva\nDAP Kazan\nFCA Toshkent', customsAddress: 'Moskva posti\nKazan posti' };

describe('customsAddressForTerm — yetkazish sharti o‘zgarganda bojxona manzili', () => {
  it("shartnomada shartga manzil biriktirilgan bo'lsa, o'sha qo'yiladi", () => {
    expect(customsAddressForTerm(contract, 'DAP Kazan', 'Moskva posti')).toBe('Kazan posti');
  });

  it("qo'lda yozilgan manzil o'zgarmaydi", () => {
    expect(customsAddressForTerm(contract, 'DAP Kazan', "Qo'lda yozilgan post")).toBe("Qo'lda yozilgan post");
  });

  it("shart qo'lda yozilayotganda tanlangan manzil o'chib ketmaydi", () => {
    expect(customsAddressForTerm(contract, 'CPT Sam', 'Moskva posti')).toBe('Moskva posti');
    expect(customsAddressForTerm({ deliveryTerms: '', customsAddress: 'A post\nB post' }, 'C', 'B post')).toBe('B post');
  });

  it("boshqa shartning manzili manzilsiz shartga o'tib qolmaydi", () => {
    expect(customsAddressForTerm(contract, 'FCA Toshkent', 'Moskva posti')).toBe('');
  });

  it("shartnoma tanlanmagan bo'lsa, manzilga tegilmaydi", () => {
    expect(customsAddressForTerm(null, 'CPT Moskva', 'Post')).toBe('Post');
    expect(customsAddressForTerm(null, 'CPT Moskva', undefined)).toBe('');
  });
});
