import { prisma } from '../prisma';
import { tashkentDateKey } from '../utils/tashkent-time';
import { CERTIFICATE_MAX_AGE_MS, clientsAllowedForTin, formatOfferMessages, normalizeTin, pickCertificate, type KarantinSnapshot } from './karantin';

/**
 * Korxonaning oxirgi holatini to'liq almashtiradi. Saqlangani yangiroq yoki shu paytniki bo'lsa
 * (ikki kompyuter, kechikib kelgan so'rov) yozilmaydi — false qaytadi.
 */
export async function saveSnapshot(input: KarantinSnapshot, userId: number, now: Date = new Date()): Promise<boolean> {
  // Kompyuter soati oldinda bo'lsa, kelajakdagi vaqt keyingi yangilanishlarni to'sib qo'yardi
  const capturedAt = input.capturedAt > now ? now : input.capturedAt;
  return prisma.$transaction(async (tx) => {
    const current = await tx.karantinCompany.findUnique({ where: { tin: input.tin }, select: { capturedAt: true } });
    if (current && current.capturedAt >= capturedAt) return false;

    const data = { name: input.companyName, capturedAt, capturedById: userId };
    const { id: companyId } = await tx.karantinCompany.upsert({
      where: { tin: input.tin },
      create: { tin: input.tin, ...data },
      update: data,
      select: { id: true },
    });
    await tx.karantinOffer.deleteMany({ where: { companyId } });
    await tx.karantinOffer.createMany({ data: input.offers.map((offer) => ({ companyId, ...offer })), skipDuplicates: true });
    await tx.karantinCertificate.deleteMany({ where: { companyId } });
    await tx.karantinCertificate.createMany({ data: input.certificates.map((certificate) => ({ companyId, ...certificate })), skipDuplicates: true });
    return true;
  });
}

/** Invoysdagi eksportyor va mashinaga mos, oxirgi 3 kunda olingan ichki sertifikat; sana — tasdiqlangan kun (Toshkent) */
export async function findCertificate(inn: string, vehicle: string, now: Date = new Date()): Promise<{ number: string; date: string } | null> {
  const tin = normalizeTin(inn);
  if (!tin) return null;
  const certificates = await prisma.karantinCertificate.findMany({
    // Saytga bir necha kun kirilmagan bo'lsa, saqlangani ham eskirgan bo'ladi
    where: { company: { tin }, issuedAt: { gte: new Date(now.getTime() - CERTIFICATE_MAX_AGE_MS) } },
    select: { number: true, transportNumber: true, issuedAt: true },
  });
  const best = pickCertificate(certificates, vehicle);
  return best && { number: best.number, date: tashkentDateKey(best.issuedAt) };
}

/** Guruhga yuboriladigan karantin va ekspertiza qoldiqlari; ko'rsatadigan korxona bo'lmasa bo'sh */
export async function getOfferMessages(clientId: number): Promise<string[]> {
  const [karantin, expertiza, clients] = await Promise.all([
    prisma.karantinCompany.findMany({
      select: { tin: true, name: true, capturedAt: true, offers: { select: { number: true, serviceType: true, region: true, balance: true } } },
      orderBy: { name: 'asc' },
    }),
    prisma.expertizaCompany.findMany({
      select: { tin: true, name: true, capturedAt: true, contracts: { select: { number: true, branch: true, endDate: true, balance: true } } },
      orderBy: { name: 'asc' },
    }),
    prisma.client.findMany({ select: { id: true, inn: true, contracts: { select: { sellerInn: true, shipperInn: true } } } }),
  ]);
  const visible = ({ tin }: { tin: string }) => clientsAllowedForTin(tin, clients).includes(clientId);
  return formatOfferMessages(karantin.filter(visible), expertiza.filter(visible));
}
