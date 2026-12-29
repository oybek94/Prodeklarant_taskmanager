import { describe, expect, it } from 'vitest';
import { Prisma } from '@prisma/client';
import { branchLabel, expertizaSnapshotSchema, formatExpertizaCompany, type ContractRow } from '../services/expertiza';
import { formatOfferMessages, type OfferCompany } from '../services/karantin';

const NOW = new Date('2026-12-29T12:00:00Z');
const contract = (number: string, branch: string, balance: string | null, endDate = '2029-05-20'): ContractRow => ({
  number, branch, endDate: new Date(endDate), balance: balance === null ? null : new Prisma.Decimal(balance),
});
const company = (contracts: ContractRow[], tin = '123456789', name = '"TEST" MCHJ') => ({ tin, name, capturedAt: new Date('2026-12-29T11:20:00Z'), contracts });

describe('expertizaSnapshotSchema', () => {
  const row = { siteId: 11, number: '25/1 TO', branch: '"Test" filiali', endDate: '2029-05-20', balance: '-3580.00' };
  const snapshot = { tin: '123456789', companyName: '"TEST" MCHJ', capturedAt: '2026-12-29T11:20:00.000Z', contracts: [row] };

  it("to'g'ri ma'lumot o'tadi, balans va tugash sanasi bo'lmasligi mumkin", () => {
    expect(expertizaSnapshotSchema.parse(snapshot).contracts[0]).toMatchObject({ balance: '-3580.00', endDate: new Date('2029-05-20T00:00:00Z') });
    expect(expertizaSnapshotSchema.parse({ ...snapshot, contracts: [{ ...row, endDate: null, balance: null }] }).contracts[0]).toMatchObject({ balance: null, endDate: null });
  });

  it("INN, summa, sana yoki id noto'g'ri bo'lsa rad etiladi", () => {
    const bad = [{ tin: '12345' }, ...[{ balance: '1e9' }, { balance: '99999999999.00' }, { endDate: '20.05.2029' }, { siteId: 0 }].map((part) => ({ contracts: [{ ...row, ...part }] }))];
    for (const part of bad) expect(expertizaSnapshotSchema.safeParse({ ...snapshot, ...part }).success).toBe(false);
  });
});

describe('bot xabari', () => {
  it("filial nomi qisqaradi, manfiy balans, o'qilmagan balans va tugagan shartnoma belgilanadi", () => {
    const text = formatExpertizaCompany(
      company([
        contract('25/1 TO', '"Viloyatekspertiza" MCHJ SHXJ  "Tuman" filiali', '-123456'),
        contract('14-2026-1', '"Boshqaekspertiza" MChJ SHXJ', '1234567.99'),
        contract('11-2026-2', '"Uchinchi" MCHJ', null),
        contract('10-2025-3', '"Uchinchi" MCHJ', '0', '2026-12-28'),
        contract('10-2025-4', '"Uchinchi" MCHJ', '5', '2026-12-29'),
      ]),
      NOW,
    );
    expect(text).toBe(
      [
        '🏛 Ekspertiza shartnoma balansi: "TEST" MCHJ',
        '29.12.2026 16:20 holatiga',
        '',
        "Boshqaekspertiza (№ 14-2026-1): 1 234 567 so'm",
        "Uchinchi (№ 10-2025-3): 0 so'm, muddati tugagan",
        "Uchinchi (№ 10-2025-4): 5 so'm",
        "Uchinchi (№ 11-2026-2): balans o'qilmadi",
        "Viloyatekspertiza, Tuman (№ 25/1 TO): −123 456 so'm ⚠️",
      ].join('\n'),
    );
  });

  it("shartnoma yo'q, filial nomi noma'lum yoki qo'shtirnoqsiz bo'lsa", () => {
    expect(formatExpertizaCompany(company([]), NOW)).toContain("Amaldagi shartnoma yo'q");
    expect(formatExpertizaCompany(company([contract('7', '', '5')]), NOW)).toContain("\n№ 7: 5 so'm");
    expect(branchLabel(' Toshkent filiali ')).toBe('Toshkent filiali');
    expect(branchLabel('“Birinchi” AJ «Ikkinchi» filiali')).toBe('Birinchi, Ikkinchi');
  });

  it('har korxonada avval karantin, keyin ekspertiza; faqat ekspertizasi bori oxirida', () => {
    const karantin = (tin: string, name: string): OfferCompany => ({ tin, name, capturedAt: NOW, offers: [] });
    const [text] = formatOfferMessages([karantin('1', 'A'), karantin('2', 'B')], [company([], '3', 'C'), company([], '1', 'A')], NOW);
    expect(text.match(/^(💰|🏛).*: (\w)$/gmu)).toEqual(["💰 Oferta qoldig'i: A", '🏛 Ekspertiza shartnoma balansi: A', "💰 Oferta qoldig'i: B", '🏛 Ekspertiza shartnoma balansi: C']);
  });
});
