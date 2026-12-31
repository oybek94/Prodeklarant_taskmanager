import { beforeEach, describe, expect, it, vi } from 'vitest';

interface Medal { userId: number; medalType: string; period: string; cashBonus: number; xpBonus: number }
interface Notif { id: number; userId: number; title: string; message: string; metadata?: Record<string, unknown> }
interface Stage { assignedToId: number; taskId: number; completedAt: Date }
interface MedalWhere { userId?: number; medalType?: string; period?: string; cashBonus?: number; OR?: MedalWhere[] }

const db = vi.hoisted(() => ({
  users: [] as { id: number; name: string; role: string; active: boolean; xp: number }[],
  medals: [] as Medal[],
  notifications: [] as Notif[],
  stages: [] as Stage[],
  errors: [] as { workerId: number; createdById: number; adminRating: number | null }[],
  conflicts: 0,
}));
const ranking = vi.hoisted(() => vi.fn());

vi.mock('../services/dashboard-stats.service', () => ({ calculateWorkerRanking: ranking }));
vi.mock('../services/socketEmitter', () => ({ socketEmitter: { toUser: vi.fn(), broadcast: vi.fn() } }));
vi.mock('../prisma', () => {
  const fits = (medal: Medal, { OR, ...rest }: MedalWhere): boolean =>
    Object.entries(rest).every(([key, value]) => medal[key as keyof Medal] === value) && (!OR || OR.some((w) => fits(medal, w)));
  const inRange = (stage: Stage, range?: { gte: Date; lte: Date }) =>
    !range || (stage.completedAt >= range.gte && stage.completedAt <= range.lte);
  const prisma = {
    user: {
      findMany: async ({ where }: { where: { role?: string | { not?: string }; active?: boolean } }) => db.users.filter((u) =>
        (where.active === undefined || u.active === where.active)
        && (typeof where.role === 'string' ? u.role === where.role : !where.role?.not || u.role !== where.role.not)),
      findUnique: async ({ where }: { where: { id: number } }) => db.users.find((u) => u.id === where.id) ?? null,
      update: async () => ({}),
    },
    taskStage: {
      findMany: async ({ where }: { where: { completedAt: { gte: Date; lte: Date }; assignedToId: { in: number[] } } }) =>
        db.stages.filter((stage) => inRange(stage, where.completedAt) && where.assignedToId.in.includes(stage.assignedToId)),
    },
    taskError: {
      // SQL kabi: baholanmagan (null) qator faqat aniq so'ralsa tushadi
      groupBy: async ({ where }: { where: { OR?: ({ adminRating: null } | { adminRating: { gt: number } })[] } }) => {
        const counts = new Map<number, number>();
        const wanted = db.errors.filter((e) => !where.OR || where.OR.some(({ adminRating: want }) =>
          (want === null ? e.adminRating === null : e.adminRating !== null && e.adminRating > want.gt)));
        for (const e of wanted) counts.set(e.workerId, (counts.get(e.workerId) ?? 0) + 1);
        return [...counts].map(([workerId, id]) => ({ workerId, _count: { id } }));
      },
      findMany: async ({ where }: { where: { adminRating?: { gt: number } } }) =>
        db.errors.filter((e) => !where.adminRating || (e.adminRating !== null && e.adminRating > where.adminRating.gt)),
    },
    userMedal: {
      findFirst: async ({ where }: { where: MedalWhere }) => db.medals.find((medal) => fits(medal, where)) ?? null,
      findMany: async ({ where }: { where: MedalWhere }) => db.medals.filter((medal) => fits(medal, where)),
      create: async ({ data }: { data: Medal }) => { db.medals.push(data); return data; },
    },
    notification: {
      create: async ({ data }: { data: Omit<Notif, 'id'> }) => { const row = { id: db.notifications.length + 1, ...data }; db.notifications.push(row); return row; },
    },
    // kpiLog ataylab yo'q: medal puli fura xarajatiga yozilmasligi kerak, yozilsa test yiqiladi
    $transaction: async (run: (tx: unknown) => Promise<unknown>) => {
      if (db.conflicts > 0) { db.conflicts -= 1; throw Object.assign(new Error('conflict'), { code: 'P2034' }); }
      return run(prisma);
    },
  };
  return { prisma };
});

import { MedalService } from '../services/medalService';

const uzt = (iso: string) => new Date(`${iso}+05:00`);
const NEW_YEAR = uzt('2027-01-01T00:20:00');
const work = (userId: number, count: number, day: string) => {
  for (let i = 0; i < count; i++) db.stages.push({ assignedToId: userId, taskId: userId * 1000 + i, completedAt: uzt(`${day}T12:00:00`) });
};
/** `finder` topgan, admin baholagan (null: hali baholanmagan) xatolar */
const found = (finder: number, worker: number, count: number, adminRating: number | null = 10) => {
  for (let i = 0; i < count; i++) db.errors.push({ workerId: worker, createdById: finder, adminRating });
};
const given = (medalType: string) => db.medals.filter((m) => m.medalType === medalType);

beforeEach(() => {
  db.users = [
    { id: 1, name: 'Direktor', role: 'ADMIN', active: true, xp: 0 },
    { id: 2, name: 'Ali', role: 'MANAGER', active: true, xp: 900 },
    { id: 3, name: 'Vali', role: 'MANAGER', active: true, xp: 10 },
  ];
  db.medals = []; db.notifications = []; db.stages = []; db.errors = []; db.conflicts = 0;
  ranking.mockReset().mockResolvedValue([]);
});

describe('Yil yulduzi', () => {
  it("mavsum reytingi birinchisiga beriladi, user.xp ustuniga qaralmaydi", async () => {
    ranking.mockResolvedValue([
      { userId: 3, name: 'Vali', completedStages: 2500, invoiceCount: 0, errorCount: 0 },
      { userId: 2, name: 'Ali', completedStages: 1200, invoiceCount: 0, errorCount: 0 },
    ]);
    await MedalService.runRound('YEARLY', NEW_YEAR);
    expect(given('YEAR_STAR')).toEqual([{ userId: 3, medalType: 'YEAR_STAR', period: '2026', cashBonus: 10000000, xpBonus: 1000 }]);
    expect(ranking).toHaveBeenCalledWith(uzt('2026-05-01T00:00:00'), uzt('2026-12-31T23:59:59.999'), {}, true);
    // Yil yulduzi sahifasi yilni shu yerdan oladi
    expect(db.notifications.find((n) => n.userId === 3 && n.metadata?.isMedalAnimation)?.metadata).toMatchObject({ medalType: 'YEAR_STAR', period: '2026', cashBonus: 10000000, xpBonus: 1000 });
  });

  it("hech kim XP yig'magan bo'lsa berilmaydi", async () => {
    ranking.mockResolvedValue([{ userId: 3, name: 'Vali', completedStages: 0, invoiceCount: 0, errorCount: 0 }]);
    await MedalService.runRound('YEARLY', NEW_YEAR);
    expect(db.medals).toEqual([]);
  });
});

describe('oylik sifat mukofoti', () => {
  it("kamida 100 vazifa va 0 xato: alohida medal, summasi 1 mln, xabari saqlanadi va e'londa chiqadi", async () => {
    work(2, 100, '2026-12-10');
    work(3, 40, '2026-12-10');
    await MedalService.runRound('MONTHLY', NEW_YEAR);
    expect(given('GROWTH_CHAMPION')).toEqual([{ userId: 2, medalType: 'GROWTH_CHAMPION', period: '2026-12', cashBonus: 1000000, xpBonus: 100 }]);
    const personal = db.notifications.find((n) => n.userId === 2 && n.metadata?.isMedalAnimation);
    expect(personal?.message).toContain('Ace');
    expect(personal?.metadata).toMatchObject({ medalType: 'GROWTH_CHAMPION', cashBonus: 1000000 });
    expect(db.notifications.find((n) => n.userId === 3)?.message).toContain('Ali');
    expect(db.notifications.find((n) => n.userId === 3)?.message).toContain('100 ta furada');
  });

  it("99 vazifa yoki bitta xato bo'lsa berilmaydi", async () => {
    work(2, 99, '2026-12-10');
    work(3, 120, '2026-12-10');
    found(2, 3, 1);
    await MedalService.runRound('MONTHLY', NEW_YEAR);
    expect(given('GROWTH_CHAMPION')).toEqual([]);
  });

  it("shart bajargan har bir xodimga beriladi", async () => {
    work(2, 100, '2026-12-10');
    work(3, 110, '2026-12-10');
    await MedalService.runRound('MONTHLY', NEW_YEAR);
    expect(given('GROWTH_CHAMPION').map((m) => m.userId).sort()).toEqual([2, 3]);
  });

  it("1 mln olgan odamga shu oy uchun yana 500 ming qo'shilmaydi", async () => {
    work(2, 150, '2026-12-10');
    await MedalService.runRound('MONTHLY', NEW_YEAR);
    // Keyin xato yozilib, hisob qayta yurgizilsa ham
    found(3, 2, 1);
    await MedalService.runRound('MONTHLY', NEW_YEAR);
    expect(db.medals.map((m) => m.medalType)).toEqual(['GROWTH_CHAMPION']);
  });

  it("oy tugamasdan K/D olib, keyin 100-furasini yopganga faqat farqi qo'shiladi: jami 1 mln", async () => {
    work(2, 99, '2026-12-10');
    await MedalService.runRound('MONTHLY', NEW_YEAR); // direktor 31-dekabr kunduzi boshlagan
    expect(given('GOLDEN_KD')).toHaveLength(1);
    db.stages.push({ assignedToId: 2, taskId: 9999, completedAt: uzt('2026-12-31T20:00:00') });
    for (let i = 0; i < 2; i += 1) await MedalService.runRound('MONTHLY', NEW_YEAR); // 1-yanvardagi cron va qayta yurgizish
    expect(db.medals.map(({ medalType, cashBonus, xpBonus }) => [medalType, cashBonus, xpBonus])).toEqual([['GOLDEN_KD', 500000, 100], ['GROWTH_CHAMPION', 500000, 0]]);
  });

  it("eski nom bilan berilgan 1 mln shu oy uchun qayta berilmaydi", async () => {
    db.medals = [{ userId: 2, medalType: 'GOLDEN_KD', period: '2026-12', cashBonus: 1000000, xpBonus: 100 }];
    work(2, 150, '2026-12-10');
    await MedalService.runRound('MONTHLY', NEW_YEAR);
    expect(db.medals).toHaveLength(1);
  });

  it('100 vazifaga yetmaganlar orasida K/D birinchisi Top Fragger bo\'ladi', async () => {
    work(2, 50, '2026-12-10');
    work(3, 40, '2026-12-10');
    await MedalService.runRound('MONTHLY', NEW_YEAR);
    expect(given('GOLDEN_KD')).toEqual([{ userId: 2, medalType: 'GOLDEN_KD', period: '2026-12', cashBonus: 500000, xpBonus: 100 }]);
  });
});

describe('eng kam ish: haftada 10, oyda 35', () => {
  const FEBRUARY = uzt('2027-02-01T00:10:00');

  it("haftada 9 ta ish bilan hech qanday medal yo'q, 10 ta bilan bor", async () => {
    work(2, 9, '2026-12-23');
    found(2, 3, 3);
    await MedalService.runRound('WEEKLY', uzt('2026-12-28T00:05:00'));
    expect(db.medals).toEqual([]);
    work(3, 10, '2026-12-23');
    await MedalService.runRound('WEEKLY', uzt('2026-12-28T00:05:00'));
    expect(given('FAST_WORKER').map((m) => m.userId)).toEqual([3]);
  });

  it("ish alohida vazifalar bilan sanaladi: bitta vazifadagi 12 bosqich 1 ta ish", async () => {
    for (let i = 0; i < 12; i++) db.stages.push({ assignedToId: 2, taskId: 7, completedAt: uzt('2026-12-23T12:00:00') });
    await MedalService.runRound('WEEKLY', uzt('2026-12-28T00:05:00'));
    expect(db.medals).toEqual([]);
  });

  it("oyda 34 ta ish yetmaydi, tungi medalga ham; navbat shart bajarganga o'tadi", async () => {
    for (let i = 0; i < 34; i++) db.stages.push({ assignedToId: 2, taskId: i, completedAt: uzt('2027-01-10T23:00:00') });
    work(3, 35, '2027-01-10');
    db.stages.push({ assignedToId: 3, taskId: 3000, completedAt: uzt('2027-01-11T05:59:00') });
    found(2, 3, 2);
    await MedalService.runRound('MONTHLY', FEBRUARY);
    expect(db.medals.map((m) => [m.medalType, m.userId])).toEqual([['GOLDEN_KD', 3], ['NIGHT_OWL', 3]]);
  });
});

describe('teng natija', () => {
  const MONDAY = uzt('2026-12-28T00:05:00');
  /** `stages` ta bosqich `tasks` ta furada; oxirgisi `last` da yopilgan */
  const close = (userId: number, stages: number, tasks: number, last: string) => {
    for (let i = 0; i < stages; i++) db.stages.push({ assignedToId: userId, taskId: userId * 1000 + (i % tasks), completedAt: uzt(i === stages - 1 ? last : '2026-12-21T09:00:00') });
  };
  const weekly = async () => { await MedalService.runRound('WEEKLY', MONDAY); return db.medals.map((m) => [m.medalType, m.userId]); };

  it("bosqichlar teng bo'lsa ko'proq fura qilganga beriladi", async () => {
    close(2, 31, 12, '2026-12-22T10:00:00');
    close(3, 31, 16, '2026-12-25T10:00:00');
    expect(await weekly()).toEqual([['FAST_WORKER', 3], ['SHIELD', 3]]);
  });

  it("furalar ham teng bo'lsa kamroq xato qilganga beriladi", async () => {
    close(2, 31, 12, '2026-12-22T10:00:00');
    close(3, 31, 12, '2026-12-25T10:00:00');
    found(3, 2, 1);
    expect(await weekly()).toEqual([['FAST_WORKER', 3], ['SHIELD', 3]]);
  });

  it("hammasi teng bo'lsa natijaga oldin yetganga beriladi", async () => {
    close(2, 31, 12, '2026-12-25T10:00:00');
    close(3, 31, 12, '2026-12-22T10:00:00');
    expect(await weekly()).toEqual([['FAST_WORKER', 3], ['SHIELD', 3]]);
  });

  it("natija teng bo'lmasa fura soni hal qilmaydi", async () => {
    close(2, 32, 12, '2026-12-25T10:00:00');
    close(3, 31, 16, '2026-12-22T10:00:00');
    expect(await weekly()).toEqual([['FAST_WORKER', 2], ['SHIELD', 2]]);
  });

  it("topilgan xatolar soni teng bo'lsa ham shu qoida", async () => {
    close(2, 30, 12, '2026-12-22T10:00:00');
    close(3, 20, 16, '2026-12-22T10:00:00');
    found(2, 3, 2);
    found(3, 2, 2);
    await weekly();
    expect(given('EAGLE_EYE').map((m) => m.userId)).toEqual([3]);
  });
});

describe('xato topish medallari', () => {
  const MONDAY = uzt('2026-12-28T00:05:00');
  beforeEach(() => { work(2, 20, '2026-12-23'); work(3, 15, '2026-12-23'); });

  it("tekshirilmagan va 0 ball qo'yilgan xato sanalmaydi", async () => {
    found(2, 3, 5, null);
    found(2, 3, 5, 0);
    found(3, 2, 2, 10);
    await MedalService.runRound('WEEKLY', MONDAY);
    expect(given('EAGLE_EYE').map((m) => m.userId)).toEqual([3]);
  });

  it("haftada bitta tasdiqlangan xato yetmaydi", async () => {
    found(3, 2, 1);
    await MedalService.runRound('WEEKLY', MONDAY);
    expect(given('EAGLE_EYE')).toEqual([]);
  });

  it("o'z xatosini topgani sanalmaydi", async () => {
    found(3, 3, 4);
    await MedalService.runRound('WEEKLY', MONDAY);
    expect(given('EAGLE_EYE')).toEqual([]);
  });
});

describe("0 ball qo'yilgan xato", () => {
  it("K/D va xatosiz medalga xalaqit bermaydi, hali baholanmagani esa beradi", async () => {
    work(2, 20, '2026-12-23');
    work(3, 15, '2026-12-23');
    found(3, 2, 1, 0);
    await MedalService.runRound('WEEKLY', uzt('2026-12-28T00:05:00'));
    expect(given('SHIELD').map((m) => m.userId)).toEqual([2]);

    db.medals = [];
    found(3, 2, 1, null);
    await MedalService.runRound('WEEKLY', uzt('2026-12-28T00:05:00'));
    expect(given('SHIELD').map((m) => m.userId)).toEqual([3]);
  });

  it("oylik K/D da ham sanalmaydi", async () => {
    work(2, 60, '2026-12-10');
    work(3, 40, '2026-12-10');
    found(3, 2, 3, 0);
    await MedalService.runRound('MONTHLY', NEW_YEAR);
    expect(given('GOLDEN_KD').map((m) => m.userId)).toEqual([2]);
  });
});

describe('arxivdagi xodim', () => {
  it("birinchi bo'lsa ham medal ishlayotgan keyingi odamga o'tadi", async () => {
    db.users[1].active = false; // Ali
    work(2, 50, '2026-12-23');
    work(3, 12, '2026-12-23');
    found(2, 3, 3);
    await MedalService.runRound('WEEKLY', uzt('2026-12-28T00:05:00'));
    expect(db.medals.map((m) => [m.medalType, m.userId])).toEqual([['FAST_WORKER', 3]]);
  });

  it("qo'lda ham berilmaydi", async () => {
    db.users[1].active = false;
    const nomination = { userId: 2, medalType: 'NIGHT_OWL' as const, period: '2026-12', cashBonus: 200000, xpBonus: 40, reason: '' };
    expect(await MedalService.awardMedals([nomination])).toEqual([]);
    expect(db.medals).toEqual([]);
  });
});

describe("bir davrga bitta g'olib", () => {
  const WEDNESDAY = uzt('2026-12-30T12:00:00');

  it('hafta tugamagan bo\'lsa joriy emas, tugagan hafta uchun beriladi', async () => {
    work(2, 12, '2026-12-23');
    work(3, 50, '2026-12-29');
    await MedalService.runRound('WEEKLY', WEDNESDAY);
    expect(given('FAST_WORKER')).toEqual([{ userId: 2, medalType: 'FAST_WORKER', period: '2026-W52', cashBonus: 100000, xpBonus: 20 }]);
  });

  it("yetakchi almashsa ham shu davr medali ikkinchi odamga berilmaydi", async () => {
    work(2, 12, '2026-12-23');
    await MedalService.runRound('WEEKLY', WEDNESDAY);
    work(3, 50, '2026-12-23');
    await MedalService.runRound('WEEKLY', WEDNESDAY);
    expect(given('FAST_WORKER').map((m) => m.userId)).toEqual([2]);
  });

  it("bazadagi to'qnashuvda medal yo'qolmaydi, qayta uriniladi", async () => {
    work(2, 12, '2026-12-23');
    found(1, 2, 1); // Faqat FAST_WORKER qoladi
    db.conflicts = 1;
    await MedalService.runRound('WEEKLY', WEDNESDAY);
    expect(db.medals.map((m) => m.medalType)).toEqual(['FAST_WORKER']);
  });
});
