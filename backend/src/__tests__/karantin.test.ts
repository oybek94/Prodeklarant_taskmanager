import { describe, expect, it } from 'vitest';
import { Prisma } from '@prisma/client';
import {
  clientsAllowedForTin,
  formatOfferMessages,
  normalizeTin,
  pickCertificate,
  plateParts,
  snapshotSchema,
  type OfferCompany,
} from '../services/karantin';

const cert = (number: string, transportNumber: string, issuedAt: string) => ({ number, transportNumber, issuedAt: new Date(issuedAt) });

const snapshot = {
  tin: '123456789',
  companyName: '"TEST" MCHJ',
  capturedAt: '2026-12-29T11:20:00.000Z',
  offers: [{ number: '20260400001', serviceType: 4, region: 'Agentlik', balance: '600.00' }],
  certificates: [{ number: '26120000001', transportNumber: '40001AAA/400002BA', issuedAt: '2026-12-28T20:17:40+05:00' }],
};

describe('snapshotSchema', () => {
  it("to'g'ri ma'lumot o'tadi, manfiy qoldiq ham", () => {
    const parsed = snapshotSchema.parse({ ...snapshot, offers: [{ ...snapshot.offers[0], balance: '-3580.00' }] });
    expect(parsed.offers[0].balance).toBe('-3580.00');
    expect(parsed.certificates[0].issuedAt.toISOString()).toBe('2026-12-28T15:17:40.000Z');
  });

  it("INN, summa yoki sertifikat soni noto'g'ri bo'lsa rad etiladi", () => {
    const bad = [
      { ...snapshot, tin: '12345' },
      { ...snapshot, offers: [{ ...snapshot.offers[0], balance: '1e9' }] },
      { ...snapshot, offers: [{ ...snapshot.offers[0], balance: '99999999999.00' }] },
      { ...snapshot, certificates: Array.from({ length: 11 }, (_, i) => ({ ...snapshot.certificates[0], number: String(26120000000 + i) })) },
    ];
    for (const value of bad) expect(snapshotSchema.safeParse(value).success).toBe(false);
  });
});

describe('mashina raqami', () => {
  it("bo'sh joy, kichik harf va kirill harflar farq qilmaydi", () => {
    expect(plateParts('40 001 aaa / 40 0002 ba')).toEqual(['40001AAA', '400002BA']);
    expect(plateParts('40001ААА/400002ВА')).toEqual(['40001AAA', '400002BA']); // kirillcha А va В
    expect(plateParts('')).toEqual([]);
  });

  const certs = [
    cert('26120000003', '40001AAA/400009BA', '2026-12-28T10:00:00Z'),
    cert('26120000002', '40001AAA/400002BA', '2026-12-20T10:00:00Z'),
    cert('26120000001', '40001AAA/400002BA', '2026-12-10T10:00:00Z'),
    cert('26120000004', '50001BBB/500002CA', '2026-12-29T10:00:00Z'),
  ];

  it('tirkamasi ham mos kelgani ustun, ular ichida eng yangisi', () => {
    expect(pickCertificate(certs, '40001AAA/400002BA')?.number).toBe('26120000002');
  });

  it("tirkama yozilmagan yoki boshqa bo'lsa tyagach bo'yicha eng yangisi", () => {
    expect(pickCertificate(certs, '40001AAA')?.number).toBe('26120000003');
    expect(pickCertificate(certs, '40001AAA/777777BA')?.number).toBe('26120000003');
  });

  it("bir kunda ikkita bo'lsa raqami kattasi", () => {
    const same = [cert('26120000001', '40001AAA', '2026-12-28T10:00:00Z'), cert('26120000002', '40001AAA', '2026-12-28T10:00:00Z')];
    expect(pickCertificate(same, '40001AAA')?.number).toBe('26120000002');
  });

  it("begona, bo'sh yoki juda qisqa raqamga sertifikat berilmaydi", () => {
    for (const vehicle of ['40001AAB', '', '/', '400', '/400002BA']) expect(pickCertificate(certs, vehicle)).toBeNull();
  });
});

describe('qoldiqni qaysi mijoz koradi', () => {
  const client = (id: number, inn: string | null, contracts: Array<{ sellerInn: string | null; shipperInn: string | null }> = []) => ({ id, inn, contracts });
  const seller = (sellerInn: string) => ({ sellerInn, shipperInn: null });

  it("kartadagi yoki shartnomadagi INN bo'yicha topiladi", () => {
    expect(clientsAllowedForTin('123456789', [client(1, '123 456 789'), client(2, '999999999')])).toEqual([1]);
    expect(clientsAllowedForTin('123456789', [client(1, null, [seller('123456789')])])).toEqual([1]);
    expect(clientsAllowedForTin('123456789', [client(1, null, [{ sellerInn: null, shipperInn: '123456789' }])])).toEqual([1]);
  });

  it("ikki mijozda uchrasa faqat o'z kartasida turganiga", () => {
    expect(clientsAllowedForTin('123456789', [client(1, null, [seller('123456789')]), client(2, '123456789')])).toEqual([2]);
  });

  it("egasi noaniq bo'lsa hech kimga", () => {
    expect(clientsAllowedForTin('123456789', [client(1, null, [seller('123456789')]), client(2, null, [seller('123456789')])])).toEqual([]);
    expect(clientsAllowedForTin('123456789', [client(1, '123456789'), client(2, '123456789')])).toEqual([]);
    expect(clientsAllowedForTin('123456789', [client(1, '')])).toEqual([]);
  });

  it('INN dan faqat raqamlar olinadi', () => {
    expect(normalizeTin(' 123-456 789 ')).toBe('123456789');
    expect(normalizeTin(null)).toBe('');
  });
});

describe('bot xabari', () => {
  const offer = (serviceType: number, region: string, balance: string, number = `N${serviceType}${region}`) => ({ number, serviceType, region, balance: new Prisma.Decimal(balance) });
  const company = (offers: OfferCompany['offers'], name = '"TEST" MCHJ'): OfferCompany => ({ tin: '123456789', name, capturedAt: new Date('2026-12-29T11:20:00Z'), offers });

  it("tartib, summa ko'rinishi, manfiy belgisi va Toshkent vaqti", () => {
    const [text] = formatOfferMessages([
      company([
        offer(3, 'Namangan viloyati', '2664640', '2026033'),
        offer(3, 'Farg`ona viloyati', '-3580', '2026032'),
        offer(3, 'Surxandaryo viloyati', '0'),
        offer(6, 'Agentlik', '1471841.27', '2026061'),
        offer(5, 'Agentlik', '0', '2026051'),
        offer(4, 'Agentlik', '600', '2026041'),
      ]),
    ]);
    expect(text).toBe(
      [
        "💰 Oferta qoldig'i: \"TEST\" MCHJ",
        '29.12.2026 16:20 holatiga',
        '',
        "Fitosanitariya sertifikati (№ 2026041): 600 so'm",
        "Ichki sertifikat (№ 2026051): 0 so'm",
        "Laboratoriya (№ 2026061): 1 471 841 so'm",
        "Fumigatsiya, Farg`ona (№ 2026032): −3 580 so'm ⚠️",
        "Fumigatsiya, Namangan (№ 2026033): 2 664 640 so'm",
      ].join('\n'),
    );
  });

  it("bir xizmatga ikkita oferta bo'lsa ikkalasi ham chiqadi", () => {
    const [text] = formatOfferMessages([company([offer(4, 'Agentlik', '100', '2026041'), offer(4, 'Agentlik', '200', '2027041')])]);
    expect(text).toContain("Fitosanitariya sertifikati (№ 2026041): 100 so'm");
    expect(text).toContain("Fitosanitariya sertifikati (№ 2027041): 200 so'm");
  });

  it("notanish xizmat turi va bo'sh ro'yxat xato bermaydi", () => {
    expect(formatOfferMessages([company([offer(99, 'X', '5', '2026099')])])[0]).toContain("Boshqa xizmat (99) (№ 2026099): 5 so'm");
    expect(formatOfferMessages([company([])])[0]).toContain("Qoldiq qolgan oferta yo'q");
  });

  it("korxona ko'p bo'lsa Telegram chegarasidan oshmaydigan bo'laklarga bo'linadi", () => {
    const many = Array.from({ length: 60 }, (_, i) => company([offer(4, 'A', '600'), offer(5, 'A', '700'), offer(6, 'A', '800')], `Korxona ${i}`));
    const messages = formatOfferMessages(many);
    expect(messages.length).toBeGreaterThan(1);
    expect(messages.every((m) => m.length <= 4096)).toBe(true);
    expect(messages.join('\n').match(/Korxona \d+/g)).toHaveLength(60);
  });
});
