import { Prisma } from '@prisma/client';
import { prisma } from '../prisma';
import { socketEmitter } from './socketEmitter';

// NotificationType — Prisma enum bilan sinxron bo'lishi kerak
type NotificationType =
  | 'TASK_CREATED' | 'TASK_UPDATED' | 'TASK_COMPLETED' | 'TASK_DELETED'
  | 'STAGE_UPDATED' | 'PROCESS_REMINDER' | 'PROCESS_ESCALATED'
  | 'INVOICE_SAVED' | 'INVOICE_CONFLICT' | 'ERROR_ADDED' | 'SYSTEM';

// Bildirishnoma turi bo'yicha konfiguratsiya
const NOTIFICATION_CONFIG: Record<NotificationType, {
  icon: string;
  color: 'green' | 'blue' | 'yellow' | 'red' | 'purple' | 'gray';
}> = {
  TASK_CREATED:      { icon: '📋', color: 'green' },
  TASK_UPDATED:      { icon: '✏️', color: 'blue' },
  TASK_COMPLETED:    { icon: '✅', color: 'green' },
  TASK_DELETED:      { icon: '🗑️', color: 'red' },
  STAGE_UPDATED:     { icon: '🔄', color: 'blue' },
  PROCESS_REMINDER:  { icon: '⏰', color: 'yellow' },
  PROCESS_ESCALATED: { icon: '🚨', color: 'red' },
  INVOICE_SAVED:     { icon: '📄', color: 'purple' },
  INVOICE_CONFLICT:  { icon: '⚠️', color: 'yellow' },
  ERROR_ADDED:       { icon: '⚠️', color: 'red' },
  SYSTEM:            { icon: 'ℹ️', color: 'gray' },
};

export { NOTIFICATION_CONFIG };

interface NotifyParams {
  userIds: number[];
  type: NotificationType;
  title: string;
  message: string;
  actionUrl?: string;
  taskId?: number;
  metadata?: Prisma.InputJsonObject;
  excludeUserId?: number; // bu foydalanuvchiga yubormaslik
  /** Matnida "invoys" bor xabarlar odatda yuborilmaydi; xodimning o'zi yozgan savol esa yetib borishi shart */
  evenIfInvoice?: boolean;
}

/**
 * Bildirishnoma yaratish va Socket orqali push yuborish.
 * - DB ga har bir qabul qiluvchi uchun yozadi
 * - Socket.io orqali real-time push yuboradi
 * @returns yozilgan bo'lsa true (xato bo'lsa tashlamaydi, false qaytaradi)
 */
export async function notify(params: NotifyParams): Promise<boolean> {
  const { userIds, type, title, message, actionUrl, taskId, metadata, excludeUserId, evenIfInvoice } = params;

  // excludeUserId ni chiqarib tashlash
  let recipients = excludeUserId
    ? userIds.filter(id => id !== excludeUserId)
    : userIds;

  if (recipients.length === 0) return false;

  // Invoicelarga aloqador bildirishnomalarni butunlay o'chirish (Yangi invoys yaratilganda bildirishnoma yuborilmaydi)
  const isInvoiceRelated =
    type === 'INVOICE_SAVED' ||
    type === 'INVOICE_CONFLICT' ||
    title.toLowerCase().includes('invoys') ||
    title.toLowerCase().includes('invoice') ||
    message.toLowerCase().includes('invoys') ||
    message.toLowerCase().includes('invoice');

  if (isInvoiceRelated && !evenIfInvoice) return false;

  const config = NOTIFICATION_CONFIG[type];

  try {
    await prisma.notification.createMany({
      data: recipients.map((userId) => ({
        userId,
        type,
        title,
        message,
        actionUrl: actionUrl ?? null,
        taskId: taskId ?? null,
        metadata: metadata ?? Prisma.JsonNull,
      })),
    });

    // Socket.io orqali push
    for (const userId of recipients) {
      socketEmitter.toUser(userId, 'notification:new', {
        type,
        title,
        message,
        icon: config.icon,
        color: config.color,
        actionUrl,
        taskId,
      });
    }
    return true;
  } catch (err) {
    console.error('[NotificationService] Error creating notifications:', err);
    return false;
  }
}

/**
 * Filial bo'yicha barcha faol foydalanuvchilarning ID larini olish
 */
export async function getBranchUserIds(branchId: number): Promise<number[]> {
  const users = await prisma.user.findMany({
    where: { branchId, active: true },
    select: { id: true },
  });
  return users.map(u => u.id);
}

/**
 * Barcha admin foydalanuvchilarning ID larini olish
 */
export async function getAdminUserIds(): Promise<number[]> {
  const admins = await prisma.user.findMany({
    where: { role: 'ADMIN', active: true },
    select: { id: true },
  });
  return admins.map(u => u.id);
}

/**
 * Barcha faol foydalanuvchilarning ID larini olish
 */
export async function getAllActiveUserIds(): Promise<number[]> {
  const users = await prisma.user.findMany({
    where: { active: true },
    select: { id: true },
  });
  return users.map(u => u.id);
}

/**
 * Jarayon (TasksProcess) ga bog'liq o'qilmagan bildirishnomalarni o'qilgan deb belgilaydi.
 * metadata.taskProcessId raqam sifatida yoziladi; eski yozuvlar uchun matn ko'rinishi ham qamraladi
 * (avvalgi raw SQL `metadata->>'taskProcessId'` ikkalasini ham moslardi).
 */
export async function markProcessNotificationsRead(
  taskProcessId: number,
  db: Prisma.TransactionClient = prisma,
): Promise<void> {
  await db.notification.updateMany({
    where: {
      read: false,
      OR: [
        { metadata: { path: ['taskProcessId'], equals: taskProcessId } },
        { metadata: { path: ['taskProcessId'], equals: String(taskProcessId) } },
      ],
    },
    data: { read: true },
  });
}
