/**
 * ABBYY FineReader PDF 16 ToUnicode CMap'dagi `<0000> <00XX> [<0000> …]` ko'rinishidagi
 * bfrange'ni "O'zgartirib saqlash"da rad etadi (UnicodeCMapObject.h, 28; fayl 0 bayt bo'lib
 * qolardi). Sinov: faqat boshi `<0000>` bo'lgan massiv-bfrange xato beradi; boshi `<0001>`
 * (0-glif — .notdef — yozuvsiz) yoki bfchar — yo'q. Shu testlar tuzatishni qulflaydi.
 *
 * Diqqat: bu yerda faqat o'ydirma qiymatlar — haqiqiy JSHSHIR/pasport repoga yozilmaydi.
 */
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { Contract, Invoice, InvoiceItem, Prisma, PowerOfAttorney } from '@prisma/client';
import { createPdfDocument, dropNotdefFromToUnicode } from '../utils/pdf-document';
import { generatePowerOfAttorneyPdf } from '../services/power-of-attorney-pdf';
import { generateOriginInfoPdf } from '../services/origin-info-pdf';

// --- yordamchilar -------------------------------------------------------------

/** PDF ichidagi barcha ToUnicode CMap matnlari (siqilgan ham, siqilmagan ham) */
const extractCmaps = (pdf: Buffer): string[] => {
  const latin = pdf.toString('latin1');
  const cmaps: string[] = [];
  const re = /stream\r?\n/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(latin))) {
    const start = m.index + m[0].length;
    const end = latin.indexOf('endstream', start);
    if (end < 0) break;
    const raw = pdf.subarray(start, end);
    let text: string;
    try {
      text = zlib.inflateSync(raw).toString('latin1');
    } catch {
      text = raw.toString('latin1');
    }
    if (text.startsWith('/CIDInit') && /beginbf(range|char)/.test(text)) cmaps.push(text);
  }
  return cmaps;
};

type ParsedCmap = {
  /** glif → Unicode kod nuqtalari */
  map: Map<number, number[]>;
  rangeStarts: number[];
  /** `N beginbfrange` dagi N va haqiqiy qatorlar soni */
  declaredRanges: number;
  actualRanges: number;
};

const utf16ToCodePoints = (hex: string): number[] => {
  const units = (hex.match(/[0-9a-f]{4}/gi) ?? []).map((h) => parseInt(h, 16));
  const out: number[] = [];
  for (let i = 0; i < units.length; i++) {
    const u = units[i];
    if (u >= 0xd800 && u <= 0xdbff && i + 1 < units.length) {
      out.push(((u - 0xd800) << 10) + (units[i + 1] - 0xdc00) + 0x10000);
      i++;
    } else {
      out.push(u);
    }
  }
  return out;
};

const parseCmap = (text: string): ParsedCmap => {
  const map = new Map<number, number[]>();
  const rangeStarts: number[] = [];
  let declaredRanges = 0;
  let actualRanges = 0;
  for (const block of text.matchAll(/(\d+) beginbfrange\n([\s\S]*?)endbfrange/g)) {
    declaredRanges += Number(block[1]);
    for (const line of block[2].trim().split('\n')) {
      const r = /^<([0-9a-f]{4})> <([0-9a-f]{4})> \[([^\]]*)\]$/i.exec(line.trim());
      if (!r) throw new Error(`bfrange qatori tanilmadi: ${line.slice(0, 40)}`);
      actualRanges++;
      const from = parseInt(r[1], 16);
      const to = parseInt(r[2], 16);
      rangeStarts.push(from);
      const entries = [...r[3].matchAll(/<([0-9a-f ]+)>/gi)].map((e) => utf16ToCodePoints(e[1]));
      // massiv uzunligi diapazonga to'liq mos bo'lishi shart — aks holda glif→belgi siljiydi
      expect(entries.length, `bfrange ${r[1]}-${r[2]} massivi`).toBe(to - from + 1);
      entries.forEach((cps, i) => map.set(from + i, cps));
    }
  }
  for (const block of text.matchAll(/(\d+) beginbfchar\n([\s\S]*?)endbfchar/g)) {
    const lines = block[2].trim().split('\n');
    expect(lines.length).toBe(Number(block[1]));
    for (const line of lines) {
      const c = /^<([0-9a-f]{4})>\s*<([0-9a-f ]+)>$/i.exec(line.trim());
      if (!c) throw new Error(`bfchar qatori tanilmadi: ${line}`);
      map.set(parseInt(c[1], 16), utf16ToCodePoints(c[2]));
    }
  }
  return { map, rangeStarts, declaredRanges, actualRanges };
};

/** ABBYY rad etadigan naqsh yo'qligini va xaritalash butunligini tekshiradi */
const expectFinereaderSafe = (pdf: Buffer): Set<number> => {
  const cmaps = extractCmaps(pdf);
  expect(cmaps.length).toBeGreaterThan(0);
  const mapped = new Set<number>();
  for (const text of cmaps) {
    const parsed = parseCmap(text);
    expect(parsed.rangeStarts, 'bfrange <0000> dan boshlanmasin').not.toContain(0);
    expect(parsed.map.has(0), "0-glif (.notdef) U+0000 ga bog'lanmasin").toBe(false);
    expect(parsed.declaredRanges).toBe(parsed.actualRanges);
    for (const cps of parsed.map.values()) cps.forEach((cp) => mapped.add(cp));
  }
  return mapped;
};

const UZ_LETTERS = ['Ў', 'Ғ', 'Қ', 'Ҳ'].map((c) => c.codePointAt(0) as number);

// --- dropNotdefFromToUnicode (sof matn almashtirish) --------------------------

const HEADER = '/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n';
const cmapText = (ranges: string[]) => `${HEADER}${ranges.length} beginbfrange\n${ranges.join('\n')}\nendbfrange\nendcmap\nend\nend`;

describe('dropNotdefFromToUnicode', () => {
  it("birinchi diapazondan 0-glif yozuvini olib tashlaydi, qolganini o'zgartirmaydi", () => {
    const out = dropNotdefFromToUnicode(
      cmapText(['<0000> <0003> [<0000> <041e> <0041> <0042>]', '<0100> <0101> [<0043> <0044>]']),
    );
    expect(out).toBe(cmapText(['<0001> <0003> [<041e> <0041> <0042>]', '<0100> <0101> [<0043> <0044>]']));
  });

  it("faqat 0-glifdan iborat diapazon qatorini va bo'sh blokni olib tashlaydi", () => {
    const out = dropNotdefFromToUnicode(cmapText(['<0000> <0000> [<0000>]']));
    expect(out).not.toContain('beginbfrange');
    expect(out).toContain('begincmap');
    expect(out).toContain('endcmap');
  });

  it('blok sonini haqiqiy qatorlar soniga moslaydi', () => {
    const out = dropNotdefFromToUnicode(cmapText(['<0000> <0000> [<0000>]', '<0100> <0100> [<0041>]']));
    expect(out).toContain('1 beginbfrange\n<0100> <0100> [<0041>]\nendbfrange');
  });

  it("CMap bo'lmagan matn va 0-glifsiz CMap'ga tegmaydi", () => {
    expect(dropNotdefFromToUnicode('BT /F1 12 Tf (x) Tj ET')).toBe('BT /F1 12 Tf (x) Tj ET');
    const already = cmapText(['<0001> <0002> [<0041> <0042>]']);
    expect(dropNotdefFromToUnicode(already)).toBe(already);
  });

  it("bfchar CMap'ga tegmaydi", () => {
    const bfchar = `${HEADER}2 beginbfchar\n<0000><0000>\n<0001><0041>\nendbfchar\nendcmap\nend\nend`;
    expect(dropNotdefFromToUnicode(bfchar)).toBe(bfchar);
  });
});

// --- createPdfDocument ---------------------------------------------------------

const fontPath = (name: string) => path.resolve(__dirname, '../fonts', name);

const renderWith = async (text: string): Promise<Buffer> => {
  const doc = createPdfDocument({ size: 'A4' });
  doc.registerFont('Serif', fontPath('LiberationSerif-Regular.ttf'));
  doc.font('Serif').fontSize(10).text(text);
  const chunks: Buffer[] = [];
  doc.on('data', (c: Buffer) => chunks.push(c));
  const done = new Promise<Buffer>((resolve) => doc.on('end', () => resolve(Buffer.concat(chunks))));
  doc.end();
  return done;
};

describe('createPdfDocument', () => {
  it("o'zbek harflari qidiruv/nusxalash uchun saqlanadi, 0-glif yozuvi yo'q", async () => {
    const mapped = expectFinereaderSafe(await renderWith('ҚОДИР ЎҒЛИ ҲАМИДОВ Привет Hello'));
    for (const cp of UZ_LETTERS) expect(mapped.has(cp), `U+${cp.toString(16)}`).toBe(true);
  });

  it("256 dan ortiq glifda ham (bir nechta bfrange) xaritalash butun va 0-glifsiz", async () => {
    // U+0400–U+04FF (256 ta) + lotin harflari: glif soni 256 dan oshadi
    let text = '';
    for (let cp = 0x400; cp <= 0x4ff; cp++) text += String.fromCodePoint(cp);
    text += 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    const pdf = await renderWith(text);
    const mapped = expectFinereaderSafe(pdf);
    const parsed = extractCmaps(pdf).map(parseCmap)[0];
    expect(parsed.actualRanges).toBeGreaterThan(1);
    for (const cp of UZ_LETTERS) expect(mapped.has(cp)).toBe(true);
    // glif raqamlari 1..N uzluksiz (siljish yo'q)
    const gids = [...parsed.map.keys()].sort((a, b) => a - b);
    expect(gids[0]).toBe(1);
    expect(gids[gids.length - 1]).toBe(gids.length);
  });
});

// --- haqiqiy hujjat turlari ----------------------------------------------------

describe('backend PDFKit hujjatlari', () => {
  it('ishonchnoma PDF (barcha shriftlar)', async () => {
    const record = {
      sequence: 90001,
      pinfl: '12345678901234',
      lastName: 'ҲАМИДОВ',
      firstName: 'ИВАН',
      patronymic: 'ҚОДИР ЎҒЛИ',
      passport: 'AA0000000',
    } as PowerOfAttorney;
    const pdf = await generatePowerOfAttorneyPdf({
      record,
      exporter: {
        name: 'ООО "TEST COMPANY"',
        address: 'Ферганская область, г. Фергана, ул. Мустакиллик, 1',
        inn: '300000000', bankName: 'АКБ «Тест»', bankAccount: '20208000000000000001', swift: '', mfo: '00000',
        details: '', phone: '+998 00 000 00 00', email: 'info@example.test', director: 'Иванов И. И.',
      },
      exporterInn: '300000000',
      contract: null as Contract | null,
      issueDate: new Date('2026-11-10T00:00:00Z'),
    });
    expect(extractCmaps(pdf).length).toBeGreaterThanOrEqual(2); // Regular + Bold
    const mapped = expectFinereaderSafe(pdf);
    for (const cp of UZ_LETTERS) expect(mapped.has(cp)).toBe(true);
  });

  it('kelib chiqish xati PDF', async () => {
    const dec = (v: string) => new Prisma.Decimal(v);
    const pdf = await generateOriginInfoPdf({
      invoice: { date: new Date('2026-11-10T00:00:00Z'), invoiceNumber: '9001' } as Invoice,
      items: [
        { name: 'Яблоки ҚЎҒҲ', packagesCount: dec('10'), packageType: 'Ящик', grossWeight: dec('110'), netWeight: dec('100') },
      ] as unknown as InvoiceItem[],
      contract: { sellerName: 'ООО "TEST COMPANY"', supplierDirector: 'Иванов И. И.' } as Contract,
      companySettings: null,
      branchName: null,
    });
    const mapped = expectFinereaderSafe(pdf);
    for (const cp of UZ_LETTERS) expect(mapped.has(cp)).toBe(true);
  });

  it("backend manba kodida PDFDocument to'g'ridan-to'g'ri yaratilmaydi (faqat createPdfDocument)", () => {
    const srcDir = path.resolve(__dirname, '..');
    const offenders: string[] = [];
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          if (entry.name !== '__tests__') walk(full);
        } else if (/\.ts$/.test(entry.name) && !full.endsWith(path.join('utils', 'pdf-document.ts'))) {
          if (/new\s+PDFDocument\s*\(/.test(fs.readFileSync(full, 'utf8'))) offenders.push(path.relative(srcDir, full));
        }
      }
    };
    walk(srcDir);
    expect(offenders).toEqual([]);
  });
});
