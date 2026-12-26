import { Response, NextFunction } from 'express';
import { AUTH_ENTITY, recordAudit, requestOrigin } from '../services/audit.service';
import { AuthRequest, STAFF_ROLES } from './auth';

const REDACTED = '[REDACTED]';
// password, passwordHash, token, refreshToken, clientSecret, apiKey, haydovchi pasporti va JSHSHIR i, ...
const SENSITIVE_KEY = /password|token|secret|api_?key|passport|pinfl|jshshir/i;
// Katta so'rovlar (fayl, uzun matn) bazani va kunlik zaxirani shishirmasin
const MAX_BODY_LENGTH = 4000;

/**
 * Audit yozuviga tushadigan so'rov tanasidan maxfiy maydonlarni olib tashlaydi.
 * `/api/users` da xodim paroli ochiq matnda AuditLog'ga (undan zaxira fayliga)
 * yozilayotgani topilgan — parol hech qachon bazaga ochiq holda tushmasligi kerak.
 */
export function redactSensitive(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(redactSensitive);
  if (typeof value !== 'object' || value === null) return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, inner]) => [key, SENSITIVE_KEY.test(key) ? REDACTED : redactSensitive(inner)])
  );
}

const compactBody = (body: unknown): unknown => {
  const redacted = redactSensitive(body);
  const length = JSON.stringify(redacted ?? null).length;
  if (length <= MAX_BODY_LENGTH) return redacted;
  return { truncated: true, length, fields: typeof body === 'object' && body !== null ? Object.keys(body).slice(0, 100) : [] };
};

// Jurnal uchun ahamiyatsiz yoki o'zi alohida yoziladigan yo'llar
const SKIPPED_SECTIONS = new Set(['notifications']);
const ENTITY_BY_SECTION: Record<string, string> = {
  tasks: 'TASK', transactions: 'TRANSACTION', users: 'USER', invoices: 'INVOICE', contracts: 'CONTRACT',
  clients: 'CLIENT', documents: 'DOCUMENT', 'send-task-email': 'EMAIL', 'service-agreements': 'SERVICE_AGREEMENT', leads: 'LEAD',
};
const ACTION_BY_PATH: Record<string, string> = {
  '/api/system/backup': 'BACKUP_DOWNLOAD',
  '/api/system/restore': 'BACKUP_RESTORE',
  '/api/send-task-email': 'EMAIL_SENT',
  '/api/auth/logout-all': 'LOGOUT_ALL',
};
const ACTION_BY_METHOD: Record<string, string> = { POST: 'CREATE', PUT: 'UPDATE', PATCH: 'UPDATE', DELETE: 'DELETE' };

const toEntityId = (value: unknown): number | null => (/^[1-9]\d{0,8}$/.test(String(value ?? '')) ? Number(value) : null);

/**
 * So'rov tanasi o'rniga jurnalga yoziladigan aniq tafsilot (o'chirilgan hujjat nomi, invoysdagi
 * o'zgarishlar, xat qabul qiluvchilari ...). Route javob qaytarishidan oldin chaqiradi.
 */
export const setAuditDetail = (res: Response, detail: Record<string, unknown>): void => {
  res.locals.auditDetail = detail;
};

/**
 * `/api` ostidagi har bir muvaffaqiyatli o'zgartiruvchi so'rovni (POST/PUT/PATCH/DELETE) yozadi.
 * Sukut bo'yicha HAMMASI yoziladi — yangi endpoint qo'shilsa alohida ulash shart emas.
 * GET yozilmaydi: behuda yuk va cheksiz o'sish (111k+ qator) sababi edi.
 */
export const auditApi = (req: AuthRequest, res: Response, next: NextFunction): void => {
  const user = req.user;
  const path = req.originalUrl.split('?')[0].replace(/\/+$/, '').toLowerCase();
  const section = path.split('/')[2] ?? '';
  const isStaff = !!user && (STAFF_ROLES as readonly string[]).includes(user.role);
  if (!isStaff || !(req.method in ACTION_BY_METHOD) || SKIPPED_SECTIONS.has(section)) return next();

  let responseId: unknown;
  const originalJson = res.json;
  res.json = function (body: unknown) {
    responseId = (body as { id?: unknown } | null | undefined)?.id;
    return originalJson.call(this, body);
  };

  // 'finish' emas 'close': yuklab olish oxirigacha yetmay uzilsa ham (baza nusxasi) iz qoladi
  res.once('close', () => {
    if (!res.headersSent || res.statusCode >= 400) return;
    const detail = res.locals.auditDetail as Record<string, unknown> | undefined;
    const pathId = path.split('/').slice(3).map(toEntityId).find((id) => id !== null);
    void recordAudit({
      userId: user.id,
      action: ACTION_BY_PATH[path] ?? ACTION_BY_METHOD[req.method],
      entity: section === 'auth' ? AUTH_ENTITY : ENTITY_BY_SECTION[section] ?? section.toUpperCase().replace(/-/g, '_'),
      entityId: pathId ?? toEntityId(responseId),
      payload: {
        method: req.method,
        path,
        ...requestOrigin(req),
        ...(detail ? { detail: redactSensitive(detail) } : { body: compactBody(req.body), query: redactSensitive(req.query) }),
      },
    });
  });
  next();
};
