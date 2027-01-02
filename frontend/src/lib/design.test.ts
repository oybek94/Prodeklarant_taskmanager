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

it("invoys va jarayon oynalari bitta ramkada (Modal), yopish belgisi hamma joyda bir xil", () => {
  const windows = Object.entries(sources).filter(([file]) => /\/components\/(invoice|invoices|tasks)\//.test(file));
  // Bular ramkali oyna emas: qisqa savol, yuklanish va Jarayonlar kartochkasi
  const own = ['TareWarningModal', 'LeaveInvoiceGuard', 'TaskProcessModal', 'TaskDetailPanel'];
  expect(windows.filter(([file, code]) => code.includes('<ModalOverlay') && !own.some((name) => file.includes(name))).map(([file]) => file)).toEqual([]);
  expect(windows.filter(([, code]) => /^\s*[×✕]\s*$|>[×✕]</m.test(code)).map(([file]) => file)).toEqual([]);
});

it("eslatma paneli o'qiladi va ochiq oynalarning ustiga chiqmaydi", () => {
  const invoiceCss = readFileSync(resolve(process.cwd(), 'src/components/invoice/invoice.css'), 'utf8');
  const panel = invoiceCss.slice(invoiceCss.indexOf('.contract-requirements-note {'), invoiceCss.indexOf('/* ── Dark mode'));
  const rule = (selector: string) => new RegExp(`\\.${selector} \\{([^}]*)\\}`).exec(panel)![1];
  expect(Number(/z-index: (\d+)/.exec(rule('contract-requirements-note'))![1])).toBeLessThan(50);
  expect([...panel.matchAll(/font-size: ([\d.]+)px/g)].map((m) => Number(m[1])).filter((size) => size < 11)).toEqual([]);
  const color = (selector: string) => /(?:^|[^-])color: (#[0-9a-f]{6})/i.exec(rule(selector))![1];
  for (const selector of ['requirements-action-btn', 'requirements-section-label', 'requirements-hint', 'requirements-line', 'requirements-title', 'requirements-btn-ghost']) {
    expect(contrast(color(selector), '#fdedb8'), selector).toBeGreaterThanOrEqual(4.5);
    expect(rule(selector), selector).not.toContain('opacity');
  }
  const primary = invoiceCss.slice(invoiceCss.indexOf('.requirements-btn-primary {'));
  expect(contrast(/background: (#[0-9a-f]{6})/i.exec(primary)![1], '#FFFFFF')).toBeGreaterThanOrEqual(4.5);
});

it("dashboard: faollik xaritasining qo'shni pog'onalari ajraladi, kechki salomlashuvdagi matn o'qiladi", () => {
  const heat = [...css.matchAll(/--heat-\d: (#[0-9A-F]{6})/g)].map((m) => m[1]);
  expect(heat).toHaveLength(10);
  for (const scale of [heat.slice(0, 5), heat.slice(5)]) {
    for (let i = 1; i < 5; i++) expect(contrast(scale[i], scale[i - 1]), `${scale[i - 1]} → ${scale[i]}`).toBeGreaterThanOrEqual(1.35);
  }
  const header = sources['../components/dashboard/DashboardHeader.tsx'];
  const evening = header.slice(header.indexOf('  kech: {'), header.indexOf('  tun: {'));
  const [, end] = /linear-gradient\([^#]*#[0-9A-F]{6} 0%, (#[0-9A-F]{6})/.exec(evening)!;
  const sub = /sub: '(#[0-9A-F]{6})'/.exec(evening)![1];
  // Plitka foni: 12% oq qatlam
  const chip = '#' + [1, 3, 5].map((i) => Math.round(parseInt(end.slice(i, i + 2), 16) * 0.88 + 255 * 0.12).toString(16).padStart(2, '0')).join('');
  expect(contrast(sub, chip)).toBeGreaterThanOrEqual(4.5);
});

it('dashboard kartalari bitta ramkada: burchak va sarlavha har xil emas', () => {
  const cards = Object.entries(sources).filter(([file]) => /\/components\/dashboard\/Dashboard(?!Card)/.test(file));
  expect(cards.length).toBeGreaterThan(10);
  expect(cards.filter(([, code]) => /rounded-\[(?:18|20|28)px\]|font-black[^"'`]*text-xl|h-\[540px\]|tracking-widest/.test(code)).map(([file]) => file)).toEqual([]);
  const own = ['DashboardHeader', 'DashboardLeaderboard']; // ataylab o'z ko'rinishida: sahifaning ikki ajralib turadigan joyi
  expect(cards.filter(([file, code]) => !own.some((name) => file.includes(name)) && !code.includes('<DashboardCard')).map(([file]) => file)).toEqual([]);
});

it('dasturda 11px dan mayda matn yo‘q', () => {
  const small = Object.entries(sources).filter(([file, text]) => !file.includes('/portal/') && /text-\[(?:\d|10)(?:\.\d+)?px\]/.test(text)).map(([file]) => file);
  expect(small).toEqual([]);
});

it("har bir modal parda ModalOverlay yoki useDialog orqali: Escape va fokus o'zi ishlaydi", () => {
  // Bular oyna emas: menyu orqasidagi parda, yuklanish holatlari
  const backdrops = ['../components/Layout.tsx', '../components/tasks/TaskProcessModal.tsx', '../pages/Exam.tsx'];
  const raw = Object.entries(sources).filter(([file, text]) => !file.includes('/portal/') && !backdrops.includes(file) && text.includes('fixed inset-0') && !text.includes('useDialog(')).map(([file]) => file);
  expect(raw).toEqual([]);
});

it("mijoz oynalarida oq fondagi qat'iy to'q matn qorong'i rejimda ham o'qiladi (u yerda .bg-white qorayadi)", () => {
  const clients = Object.entries(sources).filter(([file]) => file.includes('/components/clients/'));
  expect(clients.length).toBeGreaterThan(15);
  const fixed = /(["'`])(?=[^"'`]*(?<![\w:-])bg-white(?![\w/-]))(?=[^"'`]*(?<![\w:-])text-\[#[0-9A-Fa-f]{6}\])(?![^"'`]*dark:text-)[^"'`]*\1/;
  expect(clients.filter(([, code]) => fixed.test(code)).map(([file]) => file)).toEqual([]);
});

it("invoyslar ro'yxati va yaratish oynasida och yozuv o'qiladi (4.5:1), shaffoflik bilan xiralashtirilmaydi", () => {
  const files = Object.entries(sources).filter(([file]) => file.includes('/components/invoices/'));
  expect(files.length).toBeGreaterThan(8);
  const pale = files.flatMap(([file, code]) => [...code.matchAll(/(?<![\w:-])(?:placeholder:)?text-\[(#[0-9A-Fa-f]{6})\]/g)].filter(([, color]) => contrast(color, '#F0F2F5') < 4.5).map(([cls]) => `${file}: ${cls}`));
  expect(pale).toEqual([]);
  // .dark .bg-white ni !important qoraytiradi: tanlangan tugma foni bilan qo'shilib ketardi
  expect(files.flatMap(([file, code]) => [...code.matchAll(/'bg-white dark:bg-slate-[67]00 [^']*shadow-\[/g)].map(() => file))).toEqual([]);
  const dark = /\.dark textarea::placeholder \{\s*color: (#[0-9a-f]{6})/i.exec(css)?.[1];
  expect(contrast(dark ?? '#888888', '#2a2a2a')).toBeGreaterThanOrEqual(4.5);
  expect(files.filter(([, code]) => /<span className="[^"]*(?<![\w:-])opacity-\d/.test(code)).map(([file]) => file)).toEqual([]);
});
