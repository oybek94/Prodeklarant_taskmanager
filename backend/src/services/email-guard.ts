import type { Response } from 'express';
import type { AuthRequest } from '../middleware/auth';
import { prisma } from '../prisma';
import { recordAudit, requestOrigin } from './audit.service';
import { BackupService } from './backup.service';

/**
 * Tashqi manzilga yuborish ataylab ochiq (egasi qarori), shuning uchun taqiq o'rniga: kunlik chegara
 * va mijozga notanish manzil haqida admin guruhiga xabar. Eng band kunda bitta xodim 11 ta,
 * butun jamoa 16 ta xat yuborgan (2026).
 */
export const EMAIL_LIMITS = { perDay: 40, addressesPerEmail: 20 } as const;

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const MAX_ADDRESS_LENGTH = 254;
/** Telegram bitta xabarda 4096 belgidan ortig'ini rad etadi */
const MAX_ALERT_LENGTH = 3500;
const MAX_LISTED = 25;
/** Kompaniyaning o'z arxiv qutisi: xat oynasi uni nusxaga o'zi qo'yadi (useTaskActions.ts) */
const OWN_ADDRESSES = ['arxiv.prodeklarant@mail.ru'];
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const normalizeEmails = (list: string[]): string[] => [
  ...new Set(list.map((email) => email.trim().toLowerCase()).filter((email) => email.length <= MAX_ADDRESS_LENGTH && EMAIL_REGEX.test(email))),
];
const splitEmails = (value: string | null | undefined): string[] => normalizeEmails((value ?? '').split(/[,;\s]+/));

interface Usage { sentAt: number[]; blockedAt: number }
const usageByUser = new Map<number, Usage>();
export const resetEmailUsage = (): void => usageByUser.clear();

export const alertText = (title: string, req: AuthRequest | undefined, lines: string[]): string =>
  [
    title,
    `👤 ${(req?.user?.name ?? '-').slice(0, 100)} (id: ${req?.user?.id ?? '-'})`,
    `🌐 IP: ${req?.ip ?? '-'}`,
    `📅 ${new Date().toLocaleString('uz-UZ', { timeZone: 'Asia/Tashkent' })}`,
    ...lines,
    '',
    "Kutilmagan bo'lsa, xodimdan so'rang va kerak bo'lsa uning hisobini o'chiring.",
  ].join('\n').slice(0, MAX_ALERT_LENGTH);

/** Har biri qisqartiriladi, ortig'i soni bilan aytiladi: uzun yoki ko'p manzil haqiqiysini xabardan siqib chiqarmasin */
const addressLines = (addresses: string[]): string[] => [
  `📧 Yangi manzillar: ${addresses.length} ta`,
  ...addresses.slice(0, MAX_LISTED).map((address) => (address.length > 90 ? `• ${address.slice(0, 30)}…${address.slice(-55)}` : `• ${address}`)),
  ...(addresses.length > MAX_LISTED ? [`❗ va yana ${addresses.length - MAX_LISTED} ta (ro'yxatga sig'madi)`] : []),
];

/**
 * Xat yuborilishidan OLDIN joy band qiladi (parallel so'rovlar chegaradan o'tib ketmasin).
 * Chegaradan oshsa 429 qaytaradi va null beradi; xat ketmay qolsa qaytgan funksiya joyni bo'shatadi.
 */
export function reserveEmail(req: AuthRequest, res: Response): (() => void) | null {
  const userId = req.user?.id;
  if (!userId) {
    res.status(401).json({ success: false, error: 'Unauthorized' });
    return null;
  }
  const now = Date.now();
  const usage = usageByUser.get(userId) ?? { sentAt: [], blockedAt: 0 };
  usageByUser.set(userId, usage);
  usage.sentAt = usage.sentAt.filter((at) => now - at < DAY_MS);

  if (usage.sentAt.length >= EMAIL_LIMITS.perDay) {
    if (now - usage.blockedAt > HOUR_MS) {
      usage.blockedAt = now;
      void recordAudit({ userId, action: 'EMAIL_BLOCKED', entity: 'EMAIL', payload: { ...requestOrigin(req), detail: { count: usage.sentAt.length } } });
      void BackupService.sendAlert(alertText("⛔ XAT YUBORISH TO'XTATILDI (kunlik chegara)", req, [`✉️ So'nggi 24 soatda: ${usage.sentAt.length} ta xat`]));
    }
    res.status(429).json({ success: false, error: `Bir kunda ${EMAIL_LIMITS.perDay} tadan ko'p xat yuborib bo'lmaydi. Adminga murojaat qiling.` });
    return null;
  }
  usage.sentAt.push(now);
  return () => {
    const index = usage.sentAt.indexOf(now);
    if (index !== -1) usage.sentAt.splice(index, 1);
  };
}

/**
 * Shu mijozga notanish manzillar: kartasida ham, shartnomalarida ham yo'q va unga avval xat ketmagan.
 * Boshqa mijozning manzili ham notanish — hujjat adashib boshqa korxonaga ketishi mumkin.
 */
export async function findNewAddresses(clientId: number, addresses: string[]): Promise<string[]> {
  if (addresses.length === 0) return [];
  const [client, contracts, sent] = await Promise.all([
    prisma.client.findUnique({ where: { id: clientId }, select: { email: true } }),
    prisma.contract.findMany({ where: { clientId }, select: { emails: true } }),
    prisma.auditLog.findMany({
      where: { action: 'EMAIL_SENT', payload: { path: ['detail', 'clientId'], equals: clientId } },
      select: { payload: true },
    }),
  ]);
  const known = new Set([...OWN_ADDRESSES, ...splitEmails(client?.email), ...contracts.flatMap(({ emails }) => splitEmails(emails))]);
  for (const { payload } of sent) {
    const detail = (payload as { detail?: Record<string, unknown> } | null)?.detail ?? {};
    for (const list of [detail.to, detail.cc, detail.bcc]) {
      if (Array.isArray(list)) list.forEach((address) => known.add(String(address)));
    }
  }
  return addresses.filter((address) => !known.has(address));
}

export function alertNewRecipients(
  req: AuthRequest,
  { clientName, taskTitle, addresses, fileCount }: { clientName: string; taskTitle: string; addresses: string[]; fileCount: number },
): void {
  if (addresses.length === 0) return;
  void BackupService.sendAlert(alertText('✉️ YANGI MANZILGA XAT YUBORILDI', req, [
    `🏢 Mijoz: ${clientName.slice(0, 200)}`,
    `📋 Vazifa: ${taskTitle.slice(0, 200)}`,
    `📎 Hujjatlar: ${fileCount} ta`,
    ...addressLines(addresses),
  ]));
}

/**
 * Manzilni avval mijoz kartasi yoki shartnomasiga yozib, keyin "tanish" manzil sifatida ishlatish
 * ham xabarsiz qolmasin. Saqlashdan OLDIN chaqiriladi, qaytgan funksiya — saqlangandan keyin.
 */
export async function watchSavedAddresses(
  req: AuthRequest,
  target: number | { newClientName: string },
  emails: string | null | undefined,
): Promise<() => void> {
  try {
    const addresses = splitEmails(emails);
    const isNewClient = typeof target === 'object';
    const added = isNewClient ? addresses : await findNewAddresses(target, addresses);
    if (added.length === 0) return () => undefined;
    const client = isNewClient ? { name: target.newClientName } : await prisma.client.findUnique({ where: { id: target }, select: { name: true } });
    return () => void BackupService.sendAlert(alertText("✏️ MIJOZGA YANGI POCHTA MANZILI QO'SHILDI", req, [
      `🏢 Mijoz: ${(client?.name ?? '-').slice(0, 200)}`,
      ...addressLines(added),
    ]));
  } catch (error) {
    // Xabar nosozligi shartnoma saqlanishini to'xtatmasin
    console.error('[email-guard]', error instanceof Error ? error.message : error);
    return () => undefined;
  }
}

/** Hujjatli vazifani boshqa mijozga o'tkazib, hujjatni o'sha mijozning "tanish" manziliga yuborish izsiz qolmasin */
export async function alertTaskClientChange(req: AuthRequest, taskId: number, taskTitle: string, clientIds: { from: number; to: number }): Promise<void> {
  try {
    const [documents, clients] = await Promise.all([
      prisma.taskDocument.count({ where: { taskId } }),
      prisma.client.findMany({ where: { id: { in: [clientIds.from, clientIds.to] } }, select: { id: true, name: true } }),
    ]);
    if (documents === 0) return;
    const nameOf = (id: number): string => (clients.find((client) => client.id === id)?.name ?? '-').slice(0, 200);
    await BackupService.sendAlert(alertText("🔁 HUJJATLI VAZIFA BOSHQA MIJOZGA O'TKAZILDI", req, [
      `📋 Vazifa: ${taskTitle.slice(0, 200)}`,
      `🏢 ${nameOf(clientIds.from)} → ${nameOf(clientIds.to)}`,
      `📎 Hujjatlar: ${documents} ta`,
    ]));
  } catch (error) {
    console.error('[email-guard]', error instanceof Error ? error.message : error);
  }
}
