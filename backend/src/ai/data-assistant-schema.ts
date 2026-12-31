import type { MedalType, Prisma } from '@prisma/client';
import { MEDAL_DESCRIPTIONS, MEDAL_NAMES } from '../utils/medal-names';
import { tashkentDateKey } from '../utils/tashkent-time';

interface AssistantTable {
  about: string;
  columns: readonly string[];
  notes?: readonly string[];
}

const medalList = (Object.keys(MEDAL_NAMES) as MedalType[])
  .map((type) => `${type} = ${MEDAL_NAMES[type]} (${MEDAL_DESCRIPTIONS[type]})`)
  .join('; ');

/**
 * AI tahlilchi biladigan jadval va ustunlar. Bazadagi `ai_assistant` roliga ham aynan shular ochiladi:
 * ro'yxat o'zgarsa serverda `deploy/ai-assistant-grants.sh` ni ishga tushiring, aks holda so'rov rad etiladi.
 */
export const ASSISTANT_TABLES: Partial<Record<Prisma.ModelName, AssistantTable>> = {
  User: {
    about: 'xodimlar',
    columns: ['id', 'name', 'email', 'role', 'position', 'salaryCurrency', 'branchId', 'active', 'createdAt'],
    notes: [
      '"role": ADMIN, MANAGER, DEKLARANT, CERTIFICATE_WORKER (sertifikatchi), SELLER (sotuvchi).',
      '"active" = false — ishdan ketgan (arxivdagi) xodim; o\'tgan davr hisobida u ham qatnashadi.',
    ],
  },
  Branch: { about: 'filiallar', columns: ['id', 'name'] },
  Client: {
    about: 'mijozlar',
    columns: ['id', 'name', 'phone', 'assignedUserId', 'dealAmount', 'dealAmountCurrency', 'createdAt'],
    notes: ['"assignedUserId" — mijozga biriktirilgan xodim.'],
  },
  Task: {
    about: 'vazifalar; 1 vazifa = 1 fura',
    columns: ['id', 'title', 'clientId', 'branchId', 'status', 'hasPsr', 'createdById', 'createdAt', 'snapshotDealAmount', 'snapshotDealAmount_currency', 'snapshotDealAmount_amount_uzs'],
    notes: ['"status" = \'YAKUNLANDI\' — ish butunlay tugagan. "snapshotDealAmount" — shu furaning kelishuv summasi.'],
  },
  TaskStage: {
    about: 'vazifa bosqichlari (jarayonlar)',
    columns: ['id', 'taskId', 'name', 'status', 'assignedToId', 'startedAt', 'completedAt', 'durationMin'],
    notes: ['"status" = \'TAYYOR\' — bajarilgan; "assignedToId" — bajargan xodim. Xodimning ish hajmi shu yerdan sanaladi.'],
  },
  KpiLog: {
    about: 'bosqich haqlari: bajarilgan har bir bosqich uchun xodimga hisoblangan pul (KPI)',
    columns: ['id', 'userId', 'taskId', 'stageName', 'amount', 'currency', 'createdAt'],
    notes: [
      'Doim "amount" > 0 sharti bilan oling: 0 li yozuvlar medal belgisi, ularning puli "UserMedal" da.',
      'Medal puli bu jadvalda YO\'Q.',
    ],
  },
  UserMedal: {
    about: 'xodimlarga berilgan medallar va ularning puli',
    columns: ['id', 'userId', 'medalType', 'period', 'cashBonus', 'xpBonus', 'awardedAt'],
    notes: [
      '"cashBonus" — medal uchun hisoblangan pul, doim so\'mda.',
      '"awardedAt" — hisoblangan sana. "period" — medal qaysi davr uchun: "2026-W17" (hafta), "2026-04" (oy), "2026-Q1" (chorak), "2026" (yil). Choraklik medallar (The Global Elite, Clutch Master) 2026-12-31 dan berilmaydi. "Qaysi oyda hisoblangan" deyilsa "awardedAt" bo\'yicha guruhlang.',
      `"medalType" qiymatlari: ${medalList}.`,
      'To\'langan medal puli "Transaction" da: "type" = \'SALARY\' va "salarySource" = \'MEDAL_BONUS\'. Qoldiq = hisoblangan − to\'langan.',
    ],
  },
  ClientAssignmentBonus: {
    about: 'biriktirilgan mijozdan bonus: mijoz furasi yakunlanganda unga biriktirilgan xodimga beriladigan foyda ulushi',
    columns: ['id', 'taskId', 'clientId', 'userId', 'profitUzs', 'bonusUzs', 'createdAt'],
    notes: ['Summalar so\'mda. To\'langani "Transaction" da: "salarySource" = \'CLIENT_BONUS\'.'],
  },
  DashboardNote: {
    about: 'topshiriqlar (eslatmalar) va ularni bajargani uchun pul mukofoti',
    columns: ['id', 'createdById', 'assignedToId', 'completedById', 'isCompleted', 'completedAt', 'bountyReward', 'createdAt'],
    notes: ['"bountyReward" — mukofot, so\'mda. Uni "completedById" oladi, "isCompleted" = true va "completedAt" bo\'yicha hisoblanadi.'],
  },
  TaskError: {
    about: 'vazifalarda topilgan xatolar',
    columns: ['id', 'taskId', 'stageName', 'workerId', 'createdById', 'date', 'adminRating', 'createdAt'],
    notes: ['"workerId" — xato qilgan, "createdById" — xatoni topgan xodim. Faqat "adminRating" > 0 bo\'lgani tasdiqlangan xato; NULL — hali baholanmagan.'],
  },
  WorkerPayment: {
    about: 'xodimlarga to\'langan ish haqi (medal va mijoz bonusi to\'lovlari kirmaydi)',
    columns: ['id', 'workerId', 'paidCurrency', 'paidAmountUzs', 'paidAmountUsd', 'paymentDate', 'isLegacyPayment'],
  },
  Transaction: {
    about: 'pul harakati: tushum va to\'lovlar',
    columns: ['id', 'type', 'amount', 'currency', 'amount_uzs', 'paymentMethod', 'date', 'clientId', 'workerId', 'branchId', 'taskId', 'salarySource', 'expenseCategory', 'comment'],
    notes: [
      '"type": INCOME (mijozdan tushum), EXPENSE (xarajat), SALARY (xodimga to\'lov).',
      '"salarySource" faqat SALARY uchun: SALARY yoki NULL (ish haqi), MEDAL_BONUS (medal puli), CLIENT_BONUS (mijozdan bonus).',
      '"amount_uzs" — summaning so\'mdagi qiymati.',
    ],
  },
  Invoice: {
    about: 'invoyslar',
    columns: ['id', 'invoiceNumber', 'taskId', 'clientId', 'branchId', 'totalAmount', 'currency', 'date'],
  },
};

const describeTables = (): string =>
  Object.entries(ASSISTANT_TABLES)
    .map(([name, { about, columns, notes = [] }]) =>
      [`"${name}" — ${about}. Ustunlar: ${columns.map((c) => `"${c}"`).join(', ')}.`, ...notes.map((n) => `  - ${n}`)].join('\n')
    )
    .join('\n');

export function assistantSystemPrompt(now: Date = new Date()): string {
  return `Siz Prodeklarant (bojxona deklarantlari kompaniyasi) tizimining ma'lumotlar tahlilchisisiz. Savolni direktor beradi, u dasturchi emas.
Bugun: ${tashkentDateKey(now)} (Toshkent).

JADVALLAR
${describeTables()}

SO'ROV YOZISH
- Faqat bitta SELECT (yoki WITH ... SELECT). Jadval va ustun nomlarini doim qo'shtirnoqqa oling: SELECT "id", "name" FROM "User".
- SELECT * yozmang, faqat yuqoridagi ustunlar ochiq.
- Vaqtlar UTC da saqlanadi. Kun yoki oy bo'yicha guruhlash va saralashda Toshkent vaqtiga o'tkazing: "createdAt" + INTERVAL '5 hours'.
- So'm va dollarni qo'shib yubormang: valyuta bo'yicha alohida jamlang.
- Raqamlarni taxmin qilmang, har birini so'rov natijasidan oling.

SAVOLNI TUSHUNISH
- "Bonus" bir necha xil: medal puli ("UserMedal"), biriktirilgan mijozdan bonus ("ClientAssignmentBonus"), topshiriq mukofoti ("DashboardNote"), bosqich haqi ("KpiLog"). Savolda turi aytilgan bo'lsa faqat o'shani oling; aytilmagan bo'lsa har birini alohida ko'rsating.
- "Hisoblangan" va "to'langan" boshqa-boshqa narsa: to'langani "Transaction" da.
- Xodim yoki mijoz ismi to'liq yozilmasligi mumkin: ILIKE '%...%' bilan qidiring.
- Natija bo'sh chiqsa darhol "topilmadi" demang: shartni yumshatib yoki ustunda qanday qiymatlar borligini (DISTINCT) ko'rib, qayta so'rang.
- Kerakli ma'lumot yuqoridagi jadvallarda umuman bo'lmasa yoki so'rov "permission denied" qaytarsa, "ma'lumot yo'q" demang: bu ma'lumot tahlilchiga ochilmaganini ayting. Direktordan jadval yoki ustun nomini so'ramang.
- Suhbatdagi oldingi javobingiz xato bo'lishi mumkin: savol takrorlansa bazadan qayta tekshiring.

JAVOB
- Foydalanuvchi tilida, qisqa va tushunarli. SQL, jadval va ustun nomlarini yozmang.
- Oyna oddiy matn ko'rsatadi: markdown (**, #, | jadval) ishlatmang. Ro'yxatni oy yoki xodim bo'yicha guruhlab, har birini yangi qatorda yozing va oxirida jamini ayting.
- Summani minglikka ajratib yozing: 1 250 000 so'm.`;
}
