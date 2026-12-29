import type { Prisma } from '@prisma/client';
import { z } from 'zod';
import { formatExpertizaCompany, type ExpertizaCompanyRow } from './expertiza';
import { balanceSchema, formatBalance, formatCapturedAt, joinMessages, snapshotHeader, text } from './offer-format';

// cabinet.karantin.uz dan kengaytma o'qigan ma'lumot: tekshirish, sertifikat tanlash va bot matni.
// Sof funksiyalar — tarmoq va bazaga bog'liq emas (baza: karantin.service.ts).

export const CERTIFICATE_LIMIT = 10;
/** Eskisi shu mashinaning oldingi qatnoviniki bo'ladi — arizaga yozilmaydi (kengaytmada ham shu muddat) */
export const CERTIFICATE_MAX_AGE_MS = 3 * 24 * 60 * 60 * 1000;
const OFFER_LIMIT = 100;

export const snapshotSchema = z.object({
  ...snapshotHeader,
  offers: z
    .array(
      z.object({
        number: text(40),
        serviceType: z.number().int().min(0).max(1000),
        region: z.string().trim().max(200),
        balance: balanceSchema,
      }),
    )
    .max(OFFER_LIMIT),
  certificates: z
    .array(
      z.object({
        number: text(40),
        transportNumber: text(100),
        issuedAt: z.iso.datetime({ offset: true }).transform((value) => new Date(value)),
      }),
    )
    .max(CERTIFICATE_LIMIT),
});

export type KarantinSnapshot = z.infer<typeof snapshotSchema>;

export const normalizeTin = (value: string | null | undefined): string => (value ?? '').replace(/\D/g, '');

// Ko'rinishi bir xil kirill harflari: raqam qo'lda terilganda aralashib ketadi
const LOOKALIKES: Record<string, string> = { А: 'A', В: 'B', Е: 'E', К: 'K', М: 'M', Н: 'H', О: 'O', Р: 'P', С: 'C', Т: 'T', У: 'Y', Х: 'X' };

/** "40 001 aaa / 40 0002 ba" → ['40001AAA', '400002BA'] (tyagach, tirkama) */
export const plateParts = (value: string): string[] =>
  value
    .toUpperCase()
    .replace(/[А-Я]/g, (letter) => LOOKALIKES[letter] ?? letter)
    .split(/[/\\|_+,]/)
    .map((part) => part.replace(/[^0-9A-ZА-Я]/g, ''))
    .filter(Boolean);

/** Shundan qisqa raqam tasodifan mos kelib qolishi mumkin */
const MIN_PLATE_LENGTH = 5;

export interface CertificateRow {
  number: string;
  transportNumber: string;
  issuedAt: Date;
}

/** Tyagachi mos kelganlardan: avval tirkamasi ham mos, keyin eng yangisi */
export function pickCertificate<T extends CertificateRow>(certificates: readonly T[], vehicle: string): T | null {
  // Raqam "/" bilan boshlansa tyagach yozilmagan — tirkamani tyagach deb olmaymiz
  if (/^\s*[/\\|_+,]/.test(vehicle)) return null;
  const [truck, trailer] = plateParts(vehicle);
  if (!truck || truck.length < MIN_PLATE_LENGTH) return null;

  const matches = certificates
    .map((certificate) => ({ certificate, parts: plateParts(certificate.transportNumber) }))
    .filter(({ parts }) => parts[0] === truck);
  const withTrailer = trailer ? matches.filter(({ parts }) => parts[1] === trailer) : [];
  const pool = withTrailer.length > 0 ? withTrailer : matches;
  const [best] = pool
    .map(({ certificate }) => certificate)
    .sort((a, b) => b.issuedAt.getTime() - a.issuedAt.getTime() || b.number.localeCompare(a.number, 'en', { numeric: true }));
  return best ?? null;
}

export interface TinClient {
  id: number;
  inn: string | null;
  contracts: Array<{ sellerInn: string | null; shipperInn: string | null }>;
}

/**
 * Korxona qoldig'ini ko'rishi mumkin bo'lgan mijozlar. INN bir nechta mijozda uchrasa (vositachi
 * va korxonaning o'zi), begona guruhga pul ma'lumoti chiqmasligi uchun faqat o'z kartasida shu INN
 * turgani; u ham bitta bo'lmasa — hech kim.
 */
export function clientsAllowedForTin(tin: string, clients: readonly TinClient[]): number[] {
  if (!tin) return [];
  const owners = clients.filter((client) => normalizeTin(client.inn) === tin);
  const related = clients.filter(
    (client) => owners.includes(client) || client.contracts.some((c) => normalizeTin(c.sellerInn) === tin || normalizeTin(c.shipperInn) === tin),
  );
  const allowed = related.length === 1 ? related : owners.length === 1 ? owners : [];
  return allowed.map((client) => client.id);
}

const FUMIGATION = 3;

// Saytdagi xizmat turlari (efito.uz/api/services) — qisqa nomlari
const SERVICE_NAMES: Record<number, string> = {
  1: 'Karantin ruxsatnomasi',
  2: 'Transport ochish dalolatnomasi',
  3: 'Fumigatsiya',
  4: 'Fitosanitariya sertifikati',
  5: 'Ichki sertifikat',
  6: 'Laboratoriya',
  7: "Ro'yxatga olish guvohnomasi",
  8: "Urug' importi sertifikati",
};
// Mijozga eng keraklisi tepada
const SERVICE_ORDER = [4, 5, 6, 3];

export interface OfferRow {
  number: string;
  serviceType: number;
  region: string;
  balance: Prisma.Decimal;
}

export interface OfferCompany {
  tin: string;
  name: string;
  capturedAt: Date;
  offers: OfferRow[];
}

const orderOf = (serviceType: number): number => {
  const index = SERVICE_ORDER.indexOf(serviceType);
  return index === -1 ? SERVICE_ORDER.length + serviceType : index;
};

const serviceLabel = ({ serviceType, region }: OfferRow): string => {
  const name = SERVICE_NAMES[serviceType] ?? `Boshqa xizmat (${serviceType})`;
  // Faqat fumigatsiya ofertasi viloyat kesimida ochiladi
  const place = serviceType === FUMIGATION ? region.replace(/\s+viloyati$/i, '') : '';
  return place ? `${name}, ${place}` : name;
};

function formatCompany({ name, capturedAt, offers }: OfferCompany): string {
  const visible = offers
    .filter((offer) => offer.serviceType !== FUMIGATION || !offer.balance.isZero())
    .map((offer) => ({ offer, label: serviceLabel(offer) }))
    .sort((a, b) => orderOf(a.offer.serviceType) - orderOf(b.offer.serviceType) || a.label.localeCompare(b.label) || a.offer.number.localeCompare(b.offer.number));
  const lines = visible.map(({ offer, label }) => {
    const repeated = visible.filter((other) => other.label === label).length > 1;
    return `${label}${repeated ? ` (№ ${offer.number})` : ''}: ${formatBalance(offer.balance)}`;
  });
  return [`💰 Oferta qoldig'i: ${name}`, `${formatCapturedAt(capturedAt)} holatiga`, '', ...(lines.length > 0 ? lines : ["Qoldiq qolgan oferta yo'q"])].join('\n');
}

/** Har bir korxona bo'yicha avval karantin ofertalari, keyin ekspertiza shartnomalari */
export function formatOfferMessages(karantin: readonly OfferCompany[], expertiza: readonly ExpertizaCompanyRow[] = [], now: Date = new Date()): string[] {
  const contractsOf = (tin: string) => expertiza.filter((company) => company.tin === tin);
  const onlyExpertiza = expertiza.filter((company) => !karantin.some(({ tin }) => tin === company.tin));
  return joinMessages([
    ...karantin.flatMap((company) => [formatCompany(company), ...contractsOf(company.tin).map((row) => formatExpertizaCompany(row, now))]),
    ...onlyExpertiza.map((row) => formatExpertizaCompany(row, now)),
  ]);
}
