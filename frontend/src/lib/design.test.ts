/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(resolve(process.cwd(), 'src/index.css'), 'utf8');
const theme = css.slice(css.indexOf('@theme {'), css.indexOf('.on-dark {'));
const sources = import.meta.glob('../**/*.tsx', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

const token = (name: string) => {
  const value = new RegExp(`--color-${name}:\\s*(#[0-9A-Fa-f]{6})`).exec(theme)?.[1];
  if (!value) throw new Error(`--color-${name} topilmadi`);
  return value;
};
const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

describe('rang kontrasti (WCAG 4.5:1)', () => {
  it.each(['gray-400', 'slate-400', 'green-600', 'emerald-600', 'teal-600', 'amber-600', 'orange-600', 'yellow-600', 'sky-600'])(
    '%s oq fonda matn va oq matnli tugma sifatida o‘qiladi',
    (name) => expect(contrast(token(name), '#FFFFFF')).toBeGreaterThanOrEqual(4.5),
  );

  it('yon menyudagi och matn gradientning ikki uchida ham o‘qiladi', () => {
    expect(contrast(token('indigo-200'), token('brand-dark'))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(token('indigo-200'), token('brand-mid'))).toBeGreaterThanOrEqual(4.5);
  });
});

it("klaviatura fokusi aniq ko'rinadi: shaffof halqa yo'q, umumiy halqa oq va kulrang fonda 3:1 dan yuqori", () => {
  expect(Object.entries(sources).filter(([, code]) => /focus-visible:ring-[a-z]+-\d+\/\d+/.test(code)).map(([file]) => file)).toEqual([]);
  const outline = /focus-visible \{\s*outline: 2px solid (#[0-9A-F]{6})/i.exec(css)![1];
  for (const background of ['#FFFFFF', '#F9FAFB', token('gray-100')]) expect(contrast(outline, background)).toBeGreaterThanOrEqual(3);
});

it("«Дополнительная информация» oynasidagi matn va belgilar fondan ajraladi (3:1), yashirilgan maydonning «ko'z»i ham", () => {
  const code = sources['../components/invoice/AdditionalInfoModal.tsx'];
  const colors = [...code.matchAll(/(?<![\w:-])text-\[(#[0-9A-Fa-f]{6})\]/g)].map((m) => m[1]);
  expect(colors.length).toBeGreaterThan(5);
  expect([...new Set(colors)].filter((color) => contrast(color, '#FFFFFF') < 3)).toEqual([]);
});

it('hover ortiga yashirilgan tugmalar faqat sichqonchali qurilmada yashirinadi (telefonda hover yo‘q)', () => {
  const hiddenActions = /className="[^"]*(?<![\w:-])opacity-0 [^"]*group-hover:opacity-100[^"]*"\s*>\s*(?:\{[^}]*\(\s*)?<button/;
  expect(Object.entries(sources).filter(([, code]) => hiddenActions.test(code)).map(([file]) => file)).toEqual([]);
});

it("brauzerning alert()/confirm() oynasi ishlatilmaydi: xabar — toast, savol — confirmAction", () => {
  const code = import.meta.glob(['../**/*.{ts,tsx}', '!../**/*.test.ts', '!../portal/**'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
  const native = /(?<![\w.])(?:window\.)?(?:alert|confirm)\((?!\))/;
  expect(Object.entries(code).filter(([, text]) => text.split('\n').some((line) => !/^\s*(\/\/|\*|\/\*)/.test(line) && native.test(line))).map(([file]) => file)).toEqual([]);
});

it("asosiy tugma hamma bo'limda bitta rangda (indigo-600 = #004E98)", () => {
  const code = import.meta.glob(['../**/*.tsx', '!../portal/**'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
  // Yashil — "Tayyor" holatini qo'yadigan tugma: bu bosqich holati rangi, asosiy amal emas
  const allowed = ['../components/invoice/InvoiceToolbar.tsx'];
  const other = /(?<![\w:-])bg-(?:blue|green|emerald|teal|violet|purple|sky|orange|amber|yellow)-[67]00(?![\w/])[^"'`\n]*hover:bg-/;
  expect(Object.entries(code).filter(([file, text]) => !allowed.includes(file) && other.test(text)).map(([file]) => file)).toEqual([]);
});

it('dasturda 11px dan mayda matn yo‘q', () => {
  const small = Object.entries(sources).filter(([file, text]) => !file.includes('/portal/') && /text-\[(?:\d|10)(?:\.\d+)?px\]/.test(text)).map(([file]) => file);
  expect(small).toEqual([]);
});

it("har bir modal parda ModalOverlay yoki useDialog orqali: Escape va fokus o'zi ishlaydi", () => {
  // Bular oyna emas: menyu va filtr orqasidagi parda, yuklanish holatlari
  const backdrops = ['../components/Layout.tsx', '../components/invoices/InvoicesFilterPanel.tsx', '../components/tasks/TaskProcessModal.tsx', '../pages/Exam.tsx'];
  const raw = Object.entries(sources).filter(([file, text]) => !file.includes('/portal/') && !backdrops.includes(file) && text.includes('fixed inset-0') && !text.includes('useDialog(')).map(([file]) => file);
  expect(raw).toEqual([]);
});
