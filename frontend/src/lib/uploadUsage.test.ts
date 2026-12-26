import { describe, expect, it } from 'vitest';

/** /uploads ochiq emas: oddiy <img>/<a> bilan qo'yilgan rasm ishlamaydi, SecureImage / SecureFileButton kerak */
const sources = import.meta.glob('../**/*.tsx', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

describe('yuklangan fayllar faqat token bilan', () => {
  it("bazadagi rasm manzili oddiy <img> yoki <a> ga berilmaydi", () => {
    expect(Object.keys(sources).length).toBeGreaterThan(50);
    const bad = Object.entries(sources).filter(([, code]) =>
      /<img\b[^>]*src=\{[^}]*(SealUrl|sealUrl|SignatureUrl|signatureUrl|LogoUrl|imageUrl|resolveUploadUrl)/.test(code) || /<a\b[^>]*href=\{[^}]*(fileUrl|resolveUploadUrl)/.test(code));
    expect(bad.map(([file]) => file)).toEqual([]);
  });
});
