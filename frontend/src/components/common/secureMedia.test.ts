import { expect, it } from 'vitest';

it("yuklangan video va audio to'g'ridan-to'g'ri <video src> ga berilmaydi: server tokensiz 403 qaytaradi", () => {
  const sources = import.meta.glob(['../../**/*.tsx', '!../../portal/**'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
  // PreviewModal'ga fayl allaqachon yuklab olingan (blob) holda beriladi
  const own = ['SecureMedia.tsx', 'PreviewModal.tsx'];
  expect(Object.entries(sources).filter(([file, code]) => /<(video|audio)\s/.test(code) && !own.some((name) => file.endsWith(name))).map(([file]) => file)).toEqual([]);
});

it("yuklangan fayl manzili (/uploads/...) type=\"url\" maydoniga qo'yilmaydi: brauzer formani yubormay qo'yadi", () => {
  const [code] = Object.values(import.meta.glob('../../pages/TrainingManageDetail.tsx', { query: '?raw', import: 'default', eager: true }) as Record<string, string>);
  expect(code).not.toMatch(/^\s*type="url"/m);
});
