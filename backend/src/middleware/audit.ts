import { Response, NextFunction } from 'express';
import { AUTH_ENTITY, recordAudit, requestOrigin } from '../services/audit.service';
import { AuthRequest, STAFF_ROLES } from './auth';

const REDACTED = '[REDACTED]';
// password, passwordHash, token, refreshToken, clientSecret, apiKey, haydovchi pasporti va JSHSHIR i, ...
const SENSITIVE_KEY = /password|token|secret|api_?key|passport|pinfl|jshshir/i;
// Katta so'rovlar (fayl, uzun matn) bazani va kunlik zaxirani shishirmasin. Qisqartirish har bir maydonda
// alohida: bitta ulkan maydon qo'shib qolganlarini jurnaldan yashirib bo'lmasin.
const MAX_FIELDS = 200;
const MAX_KEY_LENGTH = 60;
const MAX_FIELD_LENGTH = 300;
const MAX_PATH_LENGTH = 500;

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

const compactField = (value: unknown): unknown => {
  const serialized = typeof value === 'string' ? value : JSON.stringify(value) ?? '';
  return serialized.length <= MAX_FIELD_LENGTH ? value : `${serialized.slice(0, MAX_FIELD_LENGTH)}… (${serialized.length} belgi)`;
};

/** Qisqargan kalitlar bir-birining ustiga yozilmasin */
const compactKey = (key: string, index: number): string => (key.length <= MAX_KEY_LENGTH ? key : `${key.slice(0, MAX_KEY_LENGTH)}…#${index}`);

/** Natija hajmi chegaralangan: ko'pi bilan MAX_FIELDS ta maydon, har biri MAX_FIELD_LENGTH belgi */
export const compactPayload = (payload: unknown): unknown => {
  const redacted = redactSensitive(payload);
  if (typeof redacted !== 'object' || redacted === null) return compactField(redacted);
  const fields = Object.entries(redacted);
  return {
    ...Object.fromEntries(fields.slice(0, MAX_FIELDS).map(([key, value], index) => [compactKey(key, index), compactField(value)])),
    ...(fields.length > MAX_FIELDS && { omittedFields: fields.length - MAX_FIELDS, omittedNames: fields.slice(MAX_FIELDS, MAX_FIELDS * 2).map(([key], index) => compactKey(key, index)) }),
  };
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

const MAX_FILES = 100;

/** Brauzer yuborgan kirill nom multer'da latin1 bo'lib keladi (ayrim route'lar uni o'zi tuzatib qo'yadi) */
const readableName = (name: string): string => {
  if (/[^\u0000-\u00ff]/.test(name)) return name;
  const decoded = Buffer.from(name, 'latin1').toString('utf8');
  return decoded.includes('\ufffd') ? name : decoded;
};

/** Yuklangan fayllar: forma matniga emas, serverga haqiqatan kelgan faylga qarab yoziladi */
const uploadedFiles = (req: AuthRequest): Record<string, unknown> => {
  const files = [...(req.file ? [req.file] : []), ...(Array.isArray(req.files) ? req.files : Object.values(req.files ?? {}).flat())];
  if (files.length === 0) return {};
  return {
    files: files.slice(0, MAX_FILES).map((file) => ({ name: compactField(readableName(file.originalname)), size: file.size })),
    ...(files.length > MAX_FILES && { omittedFiles: files.length - MAX_FILES }),
  };
};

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

  // Keraksiz maydonlar bilan to'ldirib, haqiqiysini jurnaldan siqib chiqarishga yo'l qo'yilmaydi
  const body: unknown = req.body;
  if (typeof body === 'object' && body !== null && !Array.isArray(body) && Object.keys(body).length > MAX_FIELDS) {
    res.status(400).json({ error: "So'rovda maydonlar juda ko'p" });
    return;
  }

  let responseId: unknown;
  const originalJson = res.json;
  res.json = function (body: unknown) {
    responseId = (body as { id?: unknown } | null | undefined)?.id;
    return originalJson.call(this, body);
  };

  // 'finish' emas 'close': yuklab olish oxirigacha yetmay uzilsa ham (baza nusxasi) iz qoladi
  res.once('close', () => {
    // Javobni kutmay uzilgan ulanish: amal bajarilgan bo'lishi mumkin — izsiz qolmasin
    const aborted = !res.headersSent;
    if (!aborted && res.statusCode >= 400) return;
    const detail = res.locals.auditDetail as Record<string, unknown> | undefined;
    const pathId = path.split('/').slice(3).map(toEntityId).find((id) => id !== null);
    void recordAudit({
      userId: user.id,
      action: ACTION_BY_PATH[path] ?? ACTION_BY_METHOD[req.method],
      entity: section === 'auth' ? AUTH_ENTITY : ENTITY_BY_SECTION[section] ?? section.toUpperCase().replace(/-/g, '_'),
      entityId: pathId ?? toEntityId(responseId),
      payload: {
        method: req.method,
        path: path.slice(0, MAX_PATH_LENGTH),
        ...requestOrigin(req),
        ...uploadedFiles(req),
        ...(aborted && { aborted }),
        ...(detail ? { detail: redactSensitive(detail) } : { body: compactPayload(req.body), query: compactPayload(req.query) }),
      },
    });
  });
  next();
};
