/**
 * Inglizcha invoys PDF'i ruscha PDF bilan AYNAN bir xil komponentlardan
 * chiziladi — farq faqat matnda. Bu testning asosiy maqsadi: MATN KALITLARI
 * mos kelishini tekshirish.
 *
 * Xavf shunda: tarjima uchun matnlar `pdfTranslatableTexts.ts` da yig'iladi,
 * chizishda esa komponentlar `i18n.t(key, ...)` bilan so'raydi. Ikki joydagi
 * kalit mos kelmasa hech qanday xato chiqmaydi — komponent JIMGINA ruscha
 * matnga qaytadi va inglizcha invoysda ruscha rekvizit chiqib qoladi (chet el
 * bojxonasida bu hujjat xatosi). Shuning uchun test teskari tomondan
 * tekshiradi: tarjima so'ralgan HAR BIR ruscha matn chizilgan hujjatda
 * QOLMASLIGI kerak.
 */
import { describe, it, expect, vi } from 'vitest';
import React from 'react';
import { Font, pdf } from '@react-pdf/renderer';
import { InvoicePDFDocument, type InvoicePDFDocumentProps } from './InvoicePDFDocument';
import { buildPdfTranslatableTexts } from './pdfTranslatableTexts';
import { createPdfI18n, PDF_LABELS } from './pdfI18n';
import { goodsInfoRows, type FieldLayout, type FieldPlacement } from '../fieldLayout';
import { buildEffectiveColumnLabels } from './pdfColumnLabels';
import { DEFAULT_ORIGIN_RU, fixedTranslation } from './pdfFixedTranslations';
import { DEFAULT_COLUMN_LABELS, UNIT_OPTIONS } from '../types';
import { getTotalColumnLabel } from '../invoiceViewModel';
import type { PdfLayoutNode } from './pdfLayout';
import type { ViewTab } from '../types';

// `fonts.ts` shriftlarni brauzer URL'i (`/fonts/*.ttf`) bilan ro'yxatdan
// o'tkazadi — Node'da ular topilmaydi (qarang: renderAgreementPdf.test.ts).
vi.mock('../../pdf/fonts', () => ({ PDF_FONT_STACK: ['Roboto', 'NotoSans'] }));

const font = (name: string): string => {
  const decoded = decodeURIComponent(new URL(`../../../../public/fonts/${name}`, import.meta.url).pathname);
  return /^\/[A-Za-z]:/.test(decoded) ? decoded.slice(1) : decoded;
};

Font.register({
  family: 'Roboto',
  fonts: [
    { src: font('Roboto-Regular.ttf'), fontWeight: 400 },
    { src: font('Roboto-Medium.ttf'), fontWeight: 500 },
    { src: font('Roboto-Bold.ttf'), fontWeight: 700 },
  ],
});
Font.register({ family: 'NotoSans', fonts: [{ src: font('NotoSans-Regular.ttf'), fontWeight: 400 }] });

// --- Fixture ---

const contract = {
  contractNumber: '77',
  contractDate: '2026-01-15T00:00:00.000Z',
  contractCurrency: 'USD',
  sellerName: 'ООО «Фрукт Водий»',
  sellerLegalAddress: 'Фергана, улица Мустакиллик 12',
  sellerInn: '301234567',
  sellerBankName: 'Ипотека Банк, Фергана',
  sellerBankAddress: 'Фергана, проспект Дустлик 4',
  sellerBankAccount: '20208000000000000001',
  sellerBankSwift: 'IPJSUZ22',
  sellerCorrespondentBank: 'Банк-корреспондент Райффайзен',
  sellerCorrespondentBankAccount: '30111840000000000002',
  buyerName: 'АО «Северный Торговый Дом»',
  buyerAddress: 'Москва, Ленинградское шоссе 25',
  buyerInn: '7701234567',
  buyerBankName: 'Сбербанк России',
  buyerBankAddress: 'Москва, улица Вавилова 19',
  buyerBankAccount: '40702810000000000003',
  buyerDirector: 'Смирнов Олег Петрович',
  consigneeDirector: 'Фёдорова Анна Игоревна',
  shipperName: 'ООО «Логистик Партнёр»',
  shipperAddress: 'Ташкент, улица Амира Темура 8',
  consigneeName: 'ЗАО «Овощебаза Пятая»',
  consigneeAddress: 'Казань, улица Гвардейская 33',
  supplierDirector: 'Каримов Азиз Рустамович',
  goodsReleasedBy: 'Юсупова Дилноза Акмаловна',
};

const items = [
  {
    id: 1,
    tnvedCode: '0806101000',
    name: 'Виноград свежий столовый',
    unit: 'кор.',
    packageType: 'Картонная коробка',
    quantity: 1200,
    packagesCount: 1200,
    grossWeight: 20400,
    netWeight: 19200,
    unitPrice: 9.5,
    totalPrice: 11400,
    customFields: { custom_sort: 'Первый сорт' },
  },
  {
    id: 2,
    tnvedCode: '0809300000',
    name: 'Персики свежие',
    unit: 'кор.',
    packageType: 'Картонная коробка',
    quantity: 800,
    packagesCount: 800,
    grossWeight: 9600,
    netWeight: 8800,
    unitPrice: 7.25,
    totalPrice: 5800,
    customFields: { custom_sort: 'Первый сорт' },
  },
];

const form = {
  invoiceNumber: 'DZA-451',
  date: '2026-02-03T00:00:00.000Z',
  deliveryTerms: 'СРТ Москва',
  vehicleNumber: '40232BAA',
  customsAddress: 'Фергана таможенный пост',
  shipmentPlace: 'Олтиарикский район',
  destination: 'Москва, Россия',
  origin: '',
  manufacturer: 'Фермерское хозяйство Бахор',
  orderNumber: 'ORD-9912',
  temperature: 'от +2 до +6 градусов',
  harvestYear: 'урожай 2026 года',
  notes: 'Товар отгружается в рефрижераторе с непрерывным контролем температуры.',
};

const customFields = [{ id: 'cf1', label: 'Сорт винограда', value: 'Хусайне белый' }];
const specCustomFields = [{ id: 'sf1', label: 'Условия хранения', value: 'В сухом прохладном месте' }];
const packingCustomFields = [{ id: 'pf1', label: 'Маркировка мест', value: 'Наклейка на каждой коробке' }];

const columnLabels: Record<string, string> = {
  index: '№',
  tnved: 'ТН ВЭД',
  name: 'Наименование',
  package: 'Упаковка',
  packagesCount: 'Кол-во уп.',
  unit: 'Ед.',
  quantity: 'Паллеты',
  gross: 'Брутто',
  net: 'Нетто',
  unitPrice: 'Цена',
  total: 'Сумма с НДС',
  custom_sort: 'Категория товара',
};

const orderedVisibleColumns = [
  'index', 'tnved', 'name', 'unit', 'package', 'quantity', 'packagesCount', 'gross', 'net', 'unitPrice', 'total', 'custom_sort',
];

const totalColumnLabel = 'Сумма, USD';

/** Barcha qo'shimcha maydonlar ko'rinadi — qamrov eng keng bo'lishi uchun */
const isAdditionalInfoVisible = () => true;

const baseProps = (viewTab: ViewTab): Omit<InvoicePDFDocumentProps, 'lang' | 'translations'> => ({
  viewTab: viewTab as InvoicePDFDocumentProps['viewTab'],
  form,
  invoice: { invoiceNumber: form.invoiceNumber },
  selectedContract: contract,
  contracts: [contract],
  task: { client: { name: 'Клиент из карточки', inn: '301234567' } },
  isSellerShipper: false,
  isBuyerConsignee: false,
  isAdditionalInfoVisible,
  customFields,
  specCustomFields,
  packingCustomFields,
  fieldLayout: undefined,
  items,
  orderedVisibleColumns,
  columnLabels,
  totalColumnLabel,
  invoiceCurrency: 'USD',
  pdfIncludeSeal: false,
  scaleOverride: 1,
});

/** Hujjat qaysi props bilan chizilsa, tarjima ham aynan shulardan so'raladi */
const textsFor = (props: ReturnType<typeof baseProps>) => buildPdfTranslatableTexts(props);
const texts = (viewTab: ViewTab) => textsFor(baseProps(viewTab));

// --- Chizish ---

interface TextLine { string?: string }
interface TextNode extends PdfLayoutNode { lines?: TextLine[] }

const collectText = (node: PdfLayoutNode | undefined, out: string[] = []): string[] => {
  if (!node) return out;
  if (node.type === 'TEXT') {
    (node as TextNode).lines?.forEach((line) => { if (line.string) out.push(line.string); });
  }
  node.children?.forEach((child) => collectText(child, out));
  return out;
};

/**
 * Hujjatni chizib, undagi BARCHA matnni bitta satr sifatida qaytaradi.
 *
 * Layout matnni ustun kengligiga qarab qatorlarga bo'ladi ("Виноград свежий " +
 * "столовый"), shuning uchun bo'shliqlar yagona ko'rinishga keltiriladi — aks
 * holda uzun matn qidiruvda topilmay, tekshiruv YOLG'ON o'tib ketardi.
 */
const renderLines = async (props: InvoicePDFDocumentProps): Promise<string[]> => {
  let layout: PdfLayoutNode | undefined;
  await pdf(
    React.createElement(InvoicePDFDocument, {
      ...props,
      onRender: (info) => { layout = info._INTERNAL__LAYOUT__DATA_; },
    }),
  ).toBlob();
  return collectText(layout).map((line) => line.trim());
};

const renderText = async (props: InvoicePDFDocumentProps): Promise<string> =>
  collapse((await renderLines(props)).join(' '));

/** Bo'shliqlarni (shu jumladan uzilmas bo'shliqni) yagona ko'rinishga keltiradi */
const collapse = (text: string): string => text.replace(/\s+/gu, ' ').trim();

/**
 * Har bir kalit uchun soxta tarjima. Kalitning O'ZIDA ruscha matn bo'lishi
 * mumkin (`pkg_Картонная коробка`), shuning uchun tarjima matniga faqat lotin
 * belgilari kiritiladi — aks holda "ruscha matn qolmadi" tekshiruvi soxta
 * tarjimaning o'zidan xato topib qolardi.
 */
const fakeTranslations = (requested: Record<string, string>): Record<string, string> =>
  Object.fromEntries(
    Object.keys(requested).map((key, i) => [key, `EN${i}-${key.replace(/[^A-Za-z0-9_]/g, '')}`]),
  );

describe("Tovar haqidagi ma'lumotlar jadval ostida", () => {
  const goods = {
    form: { ...form, harvestYear: '2026' },
    customFields: [{ id: 'a', label: 'Калибр', value: '65-100мм' }, { id: 'b', label: 'Квант', value: '4.98' }, { id: 'c', label: 'Сорт', value: '' }],
  };

  it("Урожай va xodim maydonlari «Сумма прописью» dan keyin, tepada takrorlanmaydi", async () => {
    for (const viewTab of ['invoice', 'spec', 'packing'] as const) {
      const lines = await renderLines({ ...baseProps(viewTab), ...goods, fieldLayout: { order: ['custom_b', 'temperature', 'harvestYear'], placement: {}, visible: {} } });
      const at = (text: string) => lines.indexOf(text);
      expect(at('Квант')).toBeGreaterThan(lines.findIndex((line) => line.startsWith(viewTab === 'packing' ? 'Всего' : 'Сумма прописью')));
      // Xodim qo'ygan tartib saqlanadi; bo'sh maydon katak olmaydi
      expect(lines.slice(at('Квант'), at('Квант') + 6)).toEqual(['Квант', '4.98', 'Урожай', '2026', 'Калибр', '65-100мм']);
      expect(lines).not.toContain('Сорт');
      expect(lines.filter((line) => /Квант|Урожай|Калибр/.test(line))).toHaveLength(3);
      expect(lines.some((line) => line.startsWith('Температура'))).toBe(true);
    }
  }, 60_000);

  it("yashirilgan maydon chiqmaydi", async () => {
    const drawn = await renderText({ ...baseProps('invoice'), ...goods, isAdditionalInfoVisible: (key) => key !== 'custom_a' && key !== 'harvestYear' });
    expect(drawn).toContain('Квант');
    expect(drawn).not.toMatch(/Калибр|Урожай/);
  }, 60_000);

  it("kataklar qatorlarga teng bo'linadi, uzun qiymat yonma-yon turadi va kengroq katak oladi", () => {
    const sizes = (values: string[]) => goodsInfoRows(values.map((value) => ({ value }))).map((row) => row.length);
    expect([0, 1, 3, 4, 5, 6, 9, 10].map((n) => sizes(Array(n).fill('1')))).toEqual([[], [1], [3], [4], [3, 2], [3, 3], [3, 3, 3], [4, 3, 3]]);
    const spans = (values: string[], max?: number) => goodsInfoRows(values.map((value) => ({ value })), max).map((row) => row.map((c) => c.span));
    // Foydalanuvchi holati: 41 belgili to'lov sharti Урожай yonida turishi kerak
    expect(spans(['2026 год', 'платеж осуществляется в российских рублях'])).toEqual([[1, 2]]);
    // Tartib saqlanadi: uzuni oxiriga surilmaydi
    expect(spans(['1', 'x'.repeat(41), '2'])).toEqual([[1, 2, 1]]);
    expect(spans(['x'.repeat(41), '1', '2', '3'])).toEqual([[2, 1], [1, 1]]);
    // Juda uzunining yoniga hech narsa sig'maydi; telefonda (2 tadan) 41 belgining o'zi butun qator
    expect(spans(['1', 'x'.repeat(121), '2'])).toEqual([[1], [4], [1]]);
    expect(spans(['1', 'x'.repeat(41), '2'], 2)).toEqual([[1], [2], [1]]);
    // Telefonda qatorda 2 tadan
    expect(goodsInfoRows(Array(5).fill({ value: '1' }), 2).map((row) => row.length)).toEqual([2, 2, 1]);
    // «Butun qator» o'z o'rnida turadi, ikki yonidagilar alohida taqsimlanadi
    const cell = (value: string, placement: FieldPlacement = 'cell') => ({ value, placement });
    expect(goodsInfoRows([cell('1'), cell('2'), cell('keng', 'row'), cell('3')]).map((row) => row.map((c) => c.value))).toEqual([['1', '2'], ['keng'], ['3']]);
  });

  it("xodim belgilagan joy: tepadagi maydon katakka, katak ro'yxatga; ruschada ham, inglizchada ham", async () => {
    const fieldLayout: FieldLayout = {
      order: ['harvestYear', 'deliveryTerms', 'custom:квант', 'vehicleNumber', 'packing:маркировка мест'],
      placement: { harvestYear: 'top', deliveryTerms: 'row', vehicleNumber: 'cell', 'packing:маркировка мест': 'cell' },
      visible: {},
    };
    const props = { ...baseProps('packing'), ...goods, fieldLayout };
    const ru = await renderLines(props);
    const total = ru.findIndex((line) => line.startsWith('Всего'));
    // Tepadagi ro'yxat: nomi va qiymati alohida ustunda
    expect(ru.indexOf('Урожай')).toBeGreaterThan(ru.indexOf('Дополнительная информация'));
    expect(ru.indexOf('Урожай')).toBeLessThan(total);
    expect(ru[ru.indexOf('Урожай') + 1]).toBe('2026');
    const start = ru.indexOf('Условия поставки');
    expect(start).toBeGreaterThan(total);
    // Uzun qiymat katakda ikki qatorga bo'linishi mumkin
    expect(collapse(ru.slice(start).join(' '))).toContain(
      'Условия поставки СРТ Москва Квант 4.98 Номер автотранспорта 40232BAA Маркировка мест Наклейка на каждой коробке Калибр 65-100мм'
    );
    expect(ru.filter((line) => /Условия поставки|Номер автотранспорта|Маркировка/.test(line))).toHaveLength(3);

    const en = await renderText({ ...props, lang: 'en', translations: fakeTranslations(textsFor(props)) });
    expect(en).toContain('Harvest 2026');
    expect(en).toContain('Delivery Terms');
    expect(en).toMatch(/Vehicle No 40232BAA/);
    expect(en).not.toMatch(/[А-Яа-яЁё]/);
  }, 60_000);
});

describe('Invoys PDF — til', () => {
  it('ruscha hujjat ruscha yorliqlar bilan chiziladi', async () => {
    const drawn = await renderText(baseProps('invoice'));

    expect(drawn).toContain('Инвойс №:');
    expect(drawn).toContain('Продавец');
    expect(drawn).toContain('Покупатель');
    expect(drawn).toContain('Дополнительная информация');
    expect(drawn).toContain('Всего:');
    expect(drawn).toContain('Сумма прописью');
    expect(drawn).toContain('Примечания:');
    expect(drawn).toContain('Директор:');
    // Tarjima berilmagani uchun asl matnlar chiziladi
    expect(drawn).toContain(collapse(contract.sellerName));
    expect(drawn).toContain(collapse(items[0].name));
  }, 60_000);

  it('inglizcha hujjat inglizcha yorliqlar bilan chiziladi', async () => {
    const drawn = await renderText({
      ...baseProps('invoice'),
      lang: 'en',
      translations: fakeTranslations(texts('invoice')),
    });

    expect(drawn).toContain('Invoice No:');
    expect(drawn).toContain('Contract No:');
    expect(drawn).toContain('Seller');
    expect(drawn).toContain('Buyer');
    expect(drawn).toContain('Shipper/Manufacturer');
    expect(drawn).toContain('Consignee');
    expect(drawn).toContain('TIN:');
    expect(drawn).toContain('Additional Information');
    expect(drawn).toContain('Total:');
    expect(drawn).toContain('Amount in words');
    expect(drawn).toContain('Notes:');
    expect(drawn).toContain('Director:');
    expect(drawn).toContain('Goods Released By:');

    // Ruscha yorliqlardan asar qolmasligi kerak
    expect(drawn).not.toContain('Инвойс');
    expect(drawn).not.toContain('Продавец');
    expect(drawn).not.toContain('Покупатель');
    expect(drawn).not.toContain('Всего:');
    expect(drawn).not.toContain('Примечания');
  }, 60_000);

  it('tarjima so\'ralgan har bir ruscha matn inglizcha hujjatda qolmaydi', async () => {
    for (const viewTab of ['invoice', 'spec', 'packing'] as const) {
      const requested = texts(viewTab);
      const drawn = await renderText({
        ...baseProps(viewTab),
        lang: 'en',
        translations: fakeTranslations(requested),
      });

      const leaked = Object.entries(requested)
        .filter(([, source]) => drawn.includes(collapse(source)))
        .map(([key, source]) => `${viewTab}: ${key} = "${source}"`);

      expect(leaked).toEqual([]);

      // Yuqoridagi tekshiruv faqat SO'RALGAN matnlarni ko'radi. Umuman
      // so'ralmay qolgan maydon (yangi maydon qo'shilib, `pdfTranslatableTexts`
      // ga kiritilmasa) esa hujjatda kirill matni bo'lib qolaveradi — shuni
      // ushlash uchun butun hujjat bo'yicha tekshiramiz.
      const cyrillic = drawn.match(/[Ѐ-ӿ][Ѐ-ӿ\s.,«»"'()-]*/gu) || [];
      expect({ viewTab, cyrillic }).toEqual({ viewTab, cyrillic: [] });
    }
  }, 180_000);

  it("so'ralgan har bir matn hujjatda chiziladi — keraksiz matn AI'ga yuborilmaydi", async () => {
    const bankless = { ...contract, sellerDetails: 'Счёт продавца 2020', buyerBankName: '', buyerBankAddress: 'Москва, Вавилова 19' };
    const cases: Partial<ReturnType<typeof baseProps>>[] = [
      {},
      { isSellerShipper: true, isBuyerConsignee: true, selectedContract: bankless, orderedVisibleColumns: ['index', 'name', 'total'] },
      { selectedContract: null },
    ];
    for (const viewTab of ['invoice', 'spec', 'packing'] as const) {
      for (const [index, override] of cases.entries()) {
        const props = { ...baseProps(viewTab), ...override };
        const requested = textsFor(props);
        const translations = fakeTranslations(requested);
        // Uzun so'z tor ustunda bo'linib chiziladi, shuning uchun bo'shliqsiz solishtiriladi
        const drawn = (await renderText({ ...props, lang: 'en', translations })).replace(/[\s-]/g, '');
        const unused = Object.keys(requested).filter((key) => !drawn.includes(translations[key].replace(/[\s-]/g, '')));
        expect({ viewTab, index, unused }).toEqual({ viewTab, index, unused: [] });
      }
    }
  }, 180_000);

  it('tarjimasi yo\'q matn ruscha holicha chiziladi (hujjat baribir yaratiladi)', async () => {
    const drawn = await renderText({ ...baseProps('invoice'), lang: 'en', translations: {} });

    expect(drawn).toContain('Invoice No:');
    expect(drawn).toContain(collapse(contract.sellerName));
    expect(drawn).toContain(collapse(items[0].name));
  }, 60_000);
});

/**
 * Rekvizitlar shartnomadan ERKIN MATN sifatida ko'chiriladi — qator ko'chirishi
 * ma'noli (bank, hisob raqami, SWIFT alohida qatorlarda turadi). Ruscha PDF
 * matnga tegmaydi, shuning uchun inglizcha PDF ham AYNAN o'sha joylashuvni
 * saqlashi kerak.
 */
describe('Invoys PDF — rekvizitlar joylashuvi', () => {
  const detailsRu = [
    'Банк: Ипотека Банк',
    'Счёт: 20208000000000000001',
    'SWIFT: IPJSUZ22',
  ].join('\n');

  const detailsEn = [
    'Bank: Ipoteka Bank',
    'Account: 20208000000000000001',
    'SWIFT: IPJSUZ22',
  ].join('\n');

  it('tarjimadagi qator ko\'chirishi saqlanadi', () => {
    const { t } = createPdfI18n('en', { sellerDetails: detailsEn });

    expect(t('sellerDetails', detailsRu)).toBe(detailsEn);
  });

  it('ko\'p qatorli rekvizit PDF\'da alohida qatorlarda chiziladi', async () => {
    const withDetails = { ...contract, sellerDetails: detailsRu };
    const lines = await renderLines({
      ...baseProps('invoice'),
      selectedContract: withDetails,
      contracts: [withDetails],
      lang: 'en',
      translations: { ...fakeTranslations(texts('invoice')), sellerDetails: detailsEn },
    });

    for (const expected of detailsEn.split('\n')) {
      expect(lines).toContain(expected);
    }
  }, 60_000);
});

describe('Invoys PDF — yozuv qoidalari', () => {
  const banks = { ...contract, sellerBankName: 'АКБ «Намуна Банк», Ферганский филиал', sellerBankSwift: 'NMNAUZ22' };

  it("SWIFT kodi va lotincha nom qator oxirida bo'linmaydi", async () => {
    const props = { ...baseProps('invoice'), selectedContract: banks, contracts: [banks] };
    expect(await renderText(props)).toContain('SWIFT: NMNAUZ22');

    const translations = { ...fakeTranslations(textsFor(props)), sellerBankName: 'JSCB «Namuna Bank», Fergana Branch',
      sellerAddress: 'Republic of Uzbekistan, Fergana Region, Altyaryk District, Namunaviy Street, Building 15' };
    const en = await renderText({ ...props, lang: 'en', translations });
    expect(en).toContain('SWIFT: NMNAUZ22');
    expect(en).toContain('Namunaviy Street');
  }, 60_000);

  it("barcha matn bo'linmaydigan `PdfText` orqali chiziladi", () => {
    const sources = import.meta.glob<string>('./*.tsx', { query: '?raw', import: 'default', eager: true });
    const direct = Object.entries(sources)
      .filter(([file, code]) => file !== './PdfText.tsx' && /import \{[^}]*\bText\b[^}]*\} from '@react-pdf\/renderer'/.test(code))
      .map(([file]) => file);
    expect(Object.keys(sources).length).toBeGreaterThan(8);
    expect(direct).toEqual([]);
  });

  it("ruscha hujjatda o'zbekcha yozuv yo'q", async () => {
    const latin = Object.values(PDF_LABELS.ru).filter((label) => typeof label === 'string' && /[A-Za-z]/.test(label));
    expect(latin.filter((label) => !['E-mail', PDF_LABELS.ru.gln].includes(label as string))).toEqual([]);

    const drawn = await renderText({ ...baseProps('invoice'), selectedContract: banks, contracts: [banks] });
    expect(drawn).toContain('Банковские реквизиты:');
    expect(drawn).toContain('Расчётный счёт: 20208000000000000001');
  }, 60_000);

  it('sonlar hujjat tilida yoziladi', async () => {
    const ru = await renderText(baseProps('invoice'));
    for (const text of ['20 400', '9,50', '11 400,00', '$ 17 200,00']) expect(ru).toContain(text);

    const en = await renderText({ ...baseProps('invoice'), lang: 'en', translations: fakeTranslations(texts('invoice')) });
    for (const text of ['20,400', '9.50', '11,400.00', '$ 17,200.00', '30,000']) expect(en).toContain(text);
    expect(en).not.toMatch(/\d,\d{2}\b(?!\d)/);
  }, 60_000);

  it("valyuta belgisi katta yig'indidan ajralib alohida qatorga tushmaydi", async () => {
    const big = items.map((item) => ({ ...item, grossWeight: 660_000, netWeight: 600_000, totalPrice: 1_250_000 }));
    const props = { ...baseProps('invoice'), items: big };
    const translations = fakeTranslations(textsFor(props));
    for (const lang of ['ru', 'en'] as const) {
      const lines = (await renderLines({ ...props, lang, translations })).map(collapse);
      expect(lines).toContain(lang === 'en' ? '$ 2,500,000.00' : '$ 2 500 000,00');
    }
  }, 60_000);
});

describe('Invoys PDF — tayyor tarjimalar', () => {
  it("standart ustun, birlik va kelib chiqish matni AI'ga yuborilmaydi", () => {
    const labels = UNIT_OPTIONS.flatMap((unit) => Object.entries(buildEffectiveColumnLabels([{ unit }], DEFAULT_COLUMN_LABELS, ''))
      .filter(([key]) => key !== 'actions' && key !== 'total').map(([, label]) => label));
    const totals = ['USD', 'RUB', 'EUR', 'UZS', ''].map((currency) => getTotalColumnLabel(currency, DEFAULT_COLUMN_LABELS.total));
    const uzs = buildEffectiveColumnLabels([], DEFAULT_COLUMN_LABELS, '', 'UZS').unitPrice;
    const headers = [...new Set([...labels, ...totals, uzs])];
    const english = [
      ...headers.map((text) => [text, fixedTranslation('col_x', text)]),
      ...[...UNIT_OPTIONS, DEFAULT_ORIGIN_RU].map((text) => [text, fixedTranslation('item_unit_0', text)]),
    ];

    expect(english.filter(([, en]) => en === undefined || /[\u0400-\u04FF]/.test(en))).toEqual([]);
    // Uzun sarlavha jadvalda tovar nomidan joy oladi
    expect(headers.filter((text) => fixedTranslation('col_x', text)!.length > 15)).toEqual([]);

    const requested = Object.values(texts('invoice'));
    expect(requested).toContain('Категория товара');
    expect(requested).not.toContain('Наименование');
    expect(requested).not.toContain(DEFAULT_ORIGIN_RU);
  });

  it("foydalanuvchi o'zgartirgan nom tayyor tarjima bilan almashtirilmaydi", () => {
    const { t } = createPdfI18n('en', { col_name: 'Goods (Uzbek origin)' });
    expect(t('col_name', 'Товар узбекского происхождения')).toBe('Goods (Uzbek origin)');
    expect(t('col_name', 'Наименование')).toBe('Description');
    // Bir xil ruscha matn: sarlavhada va katakda
    expect([t('col_shtCount', 'шт'), t('item_unit_0', 'шт')]).toEqual(['Pcs', 'pcs']);
  });
});
