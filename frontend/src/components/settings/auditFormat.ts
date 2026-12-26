/** Jurnal yozuvini o'qiladigan matnga aylantirish (GET /api/audit) */
export interface AuditRow {
  id: number;
  action: string;
  entity: string;
  entityId: number | null;
  createdAt: string;
  user: { id: number; name: string } | null;
  payload: Record<string, unknown> | null;
}

export const ENTITY_LABELS: Record<string, string> = {
  INVOICE: 'Invoys', TASK: 'Vazifa', CONTRACT: 'Shartnoma', CLIENT: 'Mijoz', DOCUMENT: 'Hujjat', TRANSACTION: 'Tranzaksiya',
  USER: 'Xodim', EMAIL: 'Xat', SYSTEM: 'Baza zaxirasi', SERVICE_AGREEMENT: 'Xizmat shartnomasi', LEAD: 'Lid', COMPANY_SETTINGS: 'Kompaniya sozlamalari',
};

const ACTION_LABELS: Record<string, string> = {
  CREATE: "Qo'shdi / bajardi", UPDATE: "O'zgartirdi", DELETE: "O'chirdi", ACCESS: "O'zgartirdi",
  DOWNLOAD: 'Ochdi / yuklab oldi', DOWNLOAD_BLOCKED: "Yuklab olish to'xtatildi (juda ko'p)", EXPORT: 'Excel hisobot oldi', SHARE_OPENED: 'Vaqtinchalik link orqali ochildi',
  EMAIL_SENT: 'Xat yubordi', EMAIL_BLOCKED: "Xat yuborish to'xtatildi (kunlik chegara)", AI_BLOCKED: "AI to'xtatildi (kunlik chegara)", BACKUP_DOWNLOAD: 'Baza nusxasini yuklab oldi', BACKUP_RESTORE: 'Bazani zaxiradan tikladi',
  LOGIN: 'Kirdi', LOGIN_DENIED: 'Kirish rad etildi', LOGOUT: 'Chiqdi', LOGOUT_ALL: 'Hamma qurilmadan chiqdi',
  SESSION_REUSED: "Eski sessiya qayta ishlatildi (o'g'irlangan bo'lishi mumkin)",
};
const ALERT_ACTIONS = new Set(['DELETE', 'BACKUP_DOWNLOAD', 'BACKUP_RESTORE', 'LOGIN_DENIED', 'SESSION_REUSED', 'DOWNLOAD_BLOCKED', 'EMAIL_BLOCKED', 'AI_BLOCKED']);

const record = (value: unknown): Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
const str = (value: unknown): string => (typeof value === 'string' || typeof value === 'number' ? String(value) : '');

/** Invoysni saqlash har doim POST — yangi yoki tahrir ekani tafsilotda yoziladi */
export const actionLabel = (row: AuditRow): string => {
  const { isNew } = record(row.payload?.detail);
  if (row.entity === 'INVOICE' && isNew === false) return ACTION_LABELS.UPDATE;
  // Oldingi (2026-12 gacha) yozuvlarda amal turi faqat so'rov usulidan bilinadi
  if (row.action === 'ACCESS' && row.payload?.method === 'DELETE') return ACTION_LABELS.DELETE;
  if (row.action === 'ACCESS' && row.payload?.method === 'POST') return ACTION_LABELS.CREATE;
  return ACTION_LABELS[row.action] ?? row.action;
};
export const isAlertRow = (row: AuditRow): boolean => ALERT_ACTIONS.has(row.action) || (row.action === 'ACCESS' && row.payload?.method === 'DELETE');
export const entityLabel = (entity: string): string => ENTITY_LABELS[entity] ?? entity;

/** Bitta amal tafsiloti: har qatori alohida ko'rsatiladi */
export const detailLines = (row: AuditRow): string[] => {
  const payload = record(row.payload);
  const detail = record(payload.detail);
  const lines: string[] = payload.detailLost ? ["Tafsilotni yozib bo'lmadi"] : [];
  if (payload.aborted) lines.push("Ulanish javob kelguncha uzilgan — bajarilgan-bajarilmagani noma'lum");
  if (detail.invoiceNumber) lines.push(`Invoys № ${str(detail.invoiceNumber)}`);
  if (detail.contractNumber) lines.push(`Shartnoma № ${str(detail.contractNumber)}`);
  if (detail.name) lines.push(str(detail.name));
  if (detail.terminationReason) lines.push(`Bekor qilish sababi: ${str(detail.terminationReason)}`);
  if (typeof detail.rows === 'number') lines.push(`${detail.rows} ta qator`);
  if (detail.subject) lines.push(`Mavzu: ${str(detail.subject)}`);
  for (const [key, label] of [['to', 'Kimga'], ['cc', 'Nusxa'], ['bcc', 'Yashirin nusxa'], ['newAddresses', 'Yangi manzil'], ['files', 'Fayllar']] as const) {
    const list = detail[key];
    if (Array.isArray(list) && list.length > 0) lines.push(`${label}: ${list.map(str).join(', ')}`);
  }
  if (Array.isArray(detail.changes)) {
    for (const change of detail.changes.map(record)) lines.push(`${str(change.fieldLabel)}: ${str(change.oldValue)} → ${str(change.newValue)}`);
  }
  const uploads = Array.isArray(payload.files) ? payload.files.map((file) => str(record(file).name)) : [];
  if (uploads.length > 0) lines.push(`Yuklangan fayllar: ${uploads.join(', ')}${payload.omittedFiles ? ` va yana ${str(payload.omittedFiles)} ta` : ''}`);
  if (Object.keys(detail).length > 0) return lines;
  const body = Object.entries(record(payload.body)).filter(([, value]) => value !== null && value !== '');
  return [...lines, ...body.map(([key, value]) => `${key}: ${(str(value) || JSON.stringify(value) || '').slice(0, 330)}`)];
};

/** "Chrome · Windows" — to'liq User-Agent o'rniga */
export const deviceName = (userAgent: unknown): string => {
  const ua = str(userAgent);
  if (!ua) return "Noma'lum qurilma";
  const pick = (options: [RegExp, string][]) => options.find(([pattern]) => pattern.test(ua))?.[1];
  const browser = pick([[/Edg\//, 'Edge'], [/OPR\//, 'Opera'], [/YaBrowser/, 'Yandex'], [/Firefox\//, 'Firefox'], [/Chrome\/|CriOS/, 'Chrome'], [/Safari\//, 'Safari']]);
  const system = pick([[/iPhone|iPad/, 'iPhone/iPad'], [/Android/, 'Android'], [/Windows/, 'Windows'], [/Mac OS X/, 'Mac'], [/Linux/, 'Linux']]);
  return [browser, system].filter(Boolean).join(' · ') || ua.slice(0, 60);
};
