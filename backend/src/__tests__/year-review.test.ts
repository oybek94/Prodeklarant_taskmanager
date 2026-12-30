import type { AddressInfo } from 'net';
import type { Server } from 'http';
import { Prisma } from '@prisma/client';
import express from 'express';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({
  me: { id: 1, role: 'ADMIN' },
  db: {
    user: { findUnique: vi.fn(), findMany: vi.fn() },
    yearReview: { findUnique: vi.fn(), findMany: vi.fn(), upsert: vi.fn() },
    yearReviewOpening: { findUnique: vi.fn(), create: vi.fn() },
    taskStage: { findMany: vi.fn(), groupBy: vi.fn() },
    leadActivity: { findMany: vi.fn(), groupBy: vi.fn() },
    lead: { count: vi.fn() },
    task: { count: vi.fn() },
    taskError: { findMany: vi.fn(), count: vi.fn() },
    userMedal: { findMany: vi.fn(), findFirst: vi.fn() },
  },
  runRound: vi.fn(),
  notify: vi.fn(),
  broadcast: vi.fn(),
}));
vi.mock('../services/medalService', () => ({ MedalService: { runRound: m.runRound } }));
vi.mock('../services/notificationService', () => ({ notify: m.notify }));
vi.mock('../services/socketEmitter', () => ({ socketEmitter: { broadcast: m.broadcast } }));
vi.mock('../prisma', () => ({ prisma: m.db }));
vi.mock('../middleware/auth', () => ({
  requireAuth: (...roles: string[]) => (req: express.Request & { user?: object }, res: express.Response, next: () => void) => {
    if (roles.length > 0 && !roles.includes(m.me.role)) { res.status(403).json({ error: 'Forbidden' }); return; }
    req.user = m.me;
    next();
  },
  requireSelfOrAdmin: () => (req: express.Request, res: express.Response, next: () => void) => {
    if (m.me.role === 'ADMIN' || Number(req.params.id) === m.me.id) next(); else res.status(403).json({ error: "Ruxsat yo'q" });
  },
}));

import yearReview from '../routes/year-review';
import { getGoalProgress, getYearReview, longestFlawless, suggestGoal } from '../services/year-review';
import { startYearReview } from '../services/year-review-start';
import { lastFinishedPeriod } from '../utils/medal-period';
import { reviewYear, yearRange } from '../utils/review-year';

const at = (iso: string) => new Date(iso);
const AFTER = at('2027-01-01T06:00:00Z');
const ali = { id: 7, name: 'Ali', role: 'DEKLARANT' as const };
const seller = { id: 8, name: 'Nodira', role: 'SELLER' as const };
const stage = (taskId: number, iso: string) => ({ taskId, completedAt: at(iso) });
/** `count` ta har xil fura, bitta kunda */
const day = (iso: string, count: number, from: number) => Array.from({ length: count }, (_, i) => stage(from + i, iso));

beforeEach(() => {
  m.me = { id: 1, role: 'ADMIN' };
  for (const table of Object.values(m.db)) for (const [name, fn] of Object.entries(table)) fn.mockReset().mockResolvedValue(name === 'count' ? 0 : name === 'findUnique' || name === 'findFirst' ? null : []);
});

describe('qaysi yil', () => {
  it('dekabrda shu yil, yanvardan tugagan yil (Toshkent vaqti)', () => {
    expect(reviewYear(at('2026-12-30T09:00:00Z'))).toBe(2026);
    expect(reviewYear(at('2026-12-31T19:30:00Z'))).toBe(2026); // Toshkentda 1-yanvar 00:30
    expect(reviewYear(at('2027-06-01T00:00:00Z'))).toBe(2026);
    expect(reviewYear(at('2027-12-05T00:00:00Z'))).toBe(2027);
  });
  it("yil chegarasi: Toshkentda 1-yanvar bo'lgan yozuv keyingi yilniki", () => {
    const { gte, lte } = yearRange(2026);
    expect(gte).toEqual(at('2025-12-31T19:00:00Z'));
    expect(lte < at('2026-12-31T19:00:00Z')).toBe(true);
  });
});

describe('xatosiz davr', () => {
  const [first, last] = [at('2026-03-01T06:00:00Z'), at('2026-03-31T06:00:00Z')];
  it("xato bo'lmasa birinchi ish kunidan oxirigacha, ikkala kun ham kiradi", () => expect(longestFlawless(first, last, [])).toBe(31));
  it('ikki xato orasidagi kunlar, xato kunlarining o‘zi kirmaydi', () =>
    expect(longestFlawless(first, last, [at('2026-03-05T06:00:00Z'), at('2026-03-20T06:00:00Z'), at('2026-03-20T09:00:00Z')])).toBe(14));
  it("birinchi ishdan oldingi xato hisobni buzmaydi", () => expect(longestFlawless(first, last, [at('2026-02-01T06:00:00Z')])).toBe(31));
});

describe('maqsad taklifi', () => {
  it("to'liq yil: natija + 10%, 10 ga yaxlit", () => expect(suggestGoal(412, at('2026-01-01T06:00:00Z'), at('2026-12-31T06:00:00Z'))).toBe(450));
  it("yil o'rtasida kelgan xodimda to'liq yilga hisoblanadi", () => expect(suggestGoal(100, at('2026-07-03T06:00:00Z'), at('2026-12-31T06:00:00Z'))).toBe(220));
  it("yaqinda kelgan xodimning sur'ati shishib ketmaydi", () => expect(suggestGoal(15, at('2026-12-20T06:00:00Z'), at('2026-12-31T06:00:00Z'))).toBe(70));
});

describe('istoriya raqamlari', () => {
  it('fura ikki kunda yopilsa ham jamida bir marta, har oyda ham bir martadan sanaladi', async () => {
    m.db.taskStage.findMany.mockResolvedValue([...day('2026-09-10T06:00:00Z', 9, 1), ...day('2026-10-14T06:00:00Z', 12, 20), stage(1, '2026-09-10T08:00:00Z'), stage(1, '2026-10-02T06:00:00Z')]);
    m.db.task.count.mockResolvedValue(3900);
    m.db.taskError.findMany.mockResolvedValue([{ date: at('2026-10-01T00:00:00Z') }]);
    m.db.taskError.count.mockResolvedValue(3);
    m.db.yearReview.findUnique.mockResolvedValue({ thanks: 'Rahmat!', goal: null });
    const review = await getYearReview(ali, 2026, AFTER);
    expect(review).toMatchObject({
      unit: 'FURA', thanks: 'Rahmat!', since: at('2026-09-10T06:00:00Z'), total: 21, details: 23, team: 3900,
      bestMonth: { month: 9, count: 13 }, bestDay: { date: '2026-10-14', count: 12 }, flawlessDays: 91, foundErrors: 3, wonClients: null,
    });
    expect(review.months).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 9, 13, 0, 0]);
  });

  it("kam ishlagan xodimga raqam ko'rsatilmaydi, rahmat va jamoa qoladi", async () => {
    m.db.taskStage.findMany.mockResolvedValue(day('2026-12-20T06:00:00Z', 9, 1));
    m.db.taskError.count.mockResolvedValue(8);
    m.db.task.count.mockResolvedValue(3900);
    m.db.yearReview.findUnique.mockResolvedValue({ thanks: 'Xush kelibsiz', goal: 100 });
    expect(await getYearReview(ali, 2026, AFTER)).toMatchObject({ thanks: 'Xush kelibsiz', goal: 100, team: 3900, total: null, months: null, bestDay: null, flawlessDays: null, foundErrors: null, suggestedGoal: null });
  });

  it("kuchsiz ko'rsatkich chiqmaydi: bitta oy, kuniga 2 fura, 6 xatosiz kun, 2 topilgan xato", async () => {
    m.db.taskStage.findMany.mockResolvedValue(Array.from({ length: 12 }, (_, i) => stage(i, `2026-12-${String(20 + Math.floor(i / 2)).padStart(2, '0')}T06:00:00Z`)));
    m.db.taskError.findMany.mockResolvedValue([{ date: at('2026-12-26T06:00:00Z') }]);
    m.db.taskError.count.mockResolvedValue(2);
    expect(await getYearReview(ali, 2026, AFTER)).toMatchObject({ total: 12, bestMonth: null, bestDay: null, flawlessDays: null, foundErrors: null });
  });

  it("1-yanvar kechasi berilgan yil medali ham kiradi, keyingi haftaniki kirmaydi, bir xili jamlanadi", async () => {
    const medal = (medalType: string, period: string, awarded: string, xpBonus: number) => ({ medalType, period, awardedAt: at(awarded), xpBonus });
    m.db.userMedal.findMany.mockResolvedValue([
      medal('YEAR_STAR', '2026', '2026-12-31T19:20:00Z', 1000), medal('SHIELD', '2027-W1', '2027-01-10T19:05:00Z', 10),
      medal('SHIELD', '2026-W45', '2026-11-08T19:05:00Z', 10), medal('SHIELD', '2026-W41', '2026-10-11T19:05:00Z', 10),
    ]);
    expect((await getYearReview(ali, 2026, at('2027-01-20T00:00:00Z'))).medals).toEqual([{ type: 'YEAR_STAR', count: 1, period: '2026' }, { type: 'SHIELD', count: 2, period: '2026-W45' }]);
  });

  it("sotuvchida qo'ng'iroqlar sanaladi, maqsadi mijozlar soniga qarab", async () => {
    m.db.leadActivity.findMany.mockResolvedValue(Array.from({ length: 40 }, (_, i) => ({ id: i, leadId: i % 25, createdAt: at(`2026-${i < 15 ? '01' : '11'}-05T06:00:00Z`) })));
    m.db.lead.count.mockResolvedValue(10);
    const review = await getYearReview(seller, 2026, AFTER);
    expect(review).toMatchObject({ unit: 'CALL', total: 40, details: 25, wonClients: 10, bestMonth: { month: 10, count: 25 }, flawlessDays: null, suggestedGoal: 12 });
    expect(m.db.taskStage.findMany).not.toHaveBeenCalled();
  });
});

describe('maqsad yo‘li', () => {
  it('2027-yilda 2026-yil yakunida qo‘yilgan maqsad, 2027-yil ishi bilan', async () => {
    m.db.yearReview.findUnique.mockResolvedValue({ goal: 450 });
    m.db.task.count.mockResolvedValue(120);
    expect(await getGoalProgress(ali, at('2027-04-10T00:00:00Z'))).toEqual({ year: 2027, unit: 'FURA', goal: 450, done: 120 });
    expect(m.db.yearReview.findUnique).toHaveBeenCalledWith({ where: { userId_year: { userId: 7, year: 2026 } } });
  });
  it("qo'yilmagan bo'lsa null", async () => expect(await getGoalProgress(ali, AFTER)).toBeNull());
});

describe('API', () => {
  let server: Server;
  let base: string;
  beforeAll(async () => {
    const app = express();
    app.use(express.json());
    app.use('/r', yearReview);
    server = app.listen(0);
    await new Promise<void>((resolve) => server.once('listening', () => resolve()));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/r`;
  });
  afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: at('2026-12-31T10:00:00Z') });
    m.db.user.findUnique.mockResolvedValue(ali);
    m.db.yearReview.upsert.mockImplementation(async ({ update }: { update: object }) => ({ thanks: null, goal: null, ...update }));
  });
  afterEach(() => { vi.useRealTimers(); });

  const call = async (method: string, path: string, body?: unknown) => {
    const response = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: response.status, body: (await response.json()) as Record<string, unknown> };
  };
  const OPENED = { year: 2026, openedAt: '2026-12-31T12:04:00.000Z' };
  const open = () => m.db.yearReviewOpening.findUnique.mockResolvedValue(OPENED);

  it("ochilmaguncha xodim ko'ra olmaydi, direktor ko'radi", async () => {
    expect((await call('GET', '/7')).status).toBe(200);
    m.me = { id: 7, role: 'DEKLARANT' };
    expect(await call('GET', '/7')).toEqual({ status: 403, body: { error: '2026-yil yakuni hali ochilmagan. Ochilganda sizga xabar keladi' } });
    expect((await call('GET', '/status')).body).toEqual({ year: 2026, open: false });
    vi.setSystemTime(at('2027-01-02T06:00:00Z')); // yangi yil kelishi o'zi ochmaydi
    expect((await call('GET', '/7')).status).toBe(403);
    open();
    expect((await call('GET', '/status')).body).toEqual({ year: 2026, open: true });
    expect((await call('GET', '/7')).body).toMatchObject({ year: 2026, name: 'Ali' });
    expect((await call('GET', '/8')).status).toBe(403);
  });

  it("ro'yxat faqat direktorga: fura juftliklardan, qo'ng'iroq o'z sonidan", async () => {
    m.db.user.findMany.mockResolvedValue([ali, seller]);
    m.db.taskStage.groupBy.mockResolvedValue([{ assignedToId: 7, taskId: 1 }, { assignedToId: 7, taskId: 2 }]);
    m.db.leadActivity.groupBy.mockResolvedValue([{ userId: 8, _count: { id: 640 } }]);
    m.db.yearReview.findMany.mockResolvedValue([{ userId: 7, thanks: 'Rahmat', goal: null }]);
    expect((await call('GET', '/')).body).toEqual({
      year: 2026, canStart: true, openedAt: null, star: null,
      workers: [{ ...ali, unit: 'FURA', total: 2, thanks: 'Rahmat', goal: null }, { ...seller, unit: 'CALL', total: 640, thanks: null, goal: null }],
    });
    expect(m.db.user.findMany.mock.calls[0][0].where).toEqual({ active: true, role: { not: 'ADMIN' } });
    m.me = { id: 7, role: 'MANAGER' };
    expect((await call('GET', '/')).status).toBe(403);
  });

  it("rahmatni faqat direktor yozadi; bo'shi o'chiradi, 500 belgidan uzuni qaytadi", async () => {
    expect((await call('PUT', '/7/thanks', { thanks: '  Rahmat!  ' })).body.thanks).toBe('Rahmat!');
    expect((await call('PUT', '/7/thanks', { thanks: '   ' })).body.thanks).toBeNull();
    expect((await call('PUT', '/7/thanks', { thanks: 'a'.repeat(501) })).status).toBe(400);
    m.me = { id: 7, role: 'DEKLARANT' };
    expect((await call('PUT', '/7/thanks', { thanks: 'Menga' })).status).toBe(403);
    expect(m.db.yearReview.upsert).toHaveBeenCalledTimes(2);
  });

  it("maqsadni faqat o'zi, ochilgach va to'g'ri son bilan qo'yadi", async () => {
    open();
    expect((await call('PUT', '/7/goal', { goal: 450 })).status).toBe(403); // direktor o'rniga qo'ymaydi
    m.me = { id: 7, role: 'DEKLARANT' };
    for (const goal of [0, 1.5, 10_000, '450']) expect((await call('PUT', '/7/goal', { goal })).status).toBe(400);
    expect((await call('PUT', '/7/goal', { goal: 450 })).body.goal).toBe(450);
    m.db.yearReviewOpening.findUnique.mockResolvedValue(null);
    expect((await call('PUT', '/7/goal', { goal: 450 })).status).toBe(403);
    expect(m.db.yearReview.upsert).toHaveBeenCalledTimes(1);
  });

  describe('boshlash tugmasi', () => {
    const taken = () => m.db.yearReviewOpening.create.mockRejectedValue(new Prisma.PrismaClientKnownRequestError('band', { code: 'P2002', clientVersion: '5' }));
    beforeEach(() => {
      m.runRound.mockReset().mockResolvedValue([]);
      m.notify.mockReset().mockResolvedValue(true);
      m.broadcast.mockReset();
      m.db.user.findMany.mockResolvedValue([{ id: 7 }, { id: 8 }]);
      m.db.yearReviewOpening.create.mockImplementation(async () => { open(); return OPENED; });
      m.db.userMedal.findFirst.mockResolvedValue({ user: { name: 'Ali' } });
    });

    it("avval dekabr, 4-chorak va yil medallari, keyin istoriya va xabar", async () => {
      expect(await call('POST', '/start')).toEqual({ status: 201, body: { openedAt: OPENED.openedAt, star: 'Ali' } });
      expect(m.runRound.mock.calls.map(([round, now]) => [round, lastFinishedPeriod(round, now).key])).toEqual([['MONTHLY', '2026-12'], ['QUARTERLY', '2026-Q4'], ['YEARLY', '2026']]);
      expect(m.runRound.mock.invocationCallOrder[2]).toBeLessThan(m.db.yearReviewOpening.create.mock.invocationCallOrder[0]);
      expect(m.db.yearReviewOpening.create).toHaveBeenCalledWith({ data: { year: 2026 } });
      expect(m.db.user.findMany).toHaveBeenCalledWith({ where: { active: true, role: { not: 'ADMIN' } }, select: { id: true } });
      expect(m.notify).toHaveBeenCalledWith(expect.objectContaining({ userIds: [7, 8], title: '2026-yilingiz tayyor', actionUrl: '/yilim' }));
      expect(m.broadcast).toHaveBeenCalledWith('year-review:opened', { year: 2026 });
    });

    it('yanvarda bosilsa ham tugagan yil uchun', async () => {
      vi.setSystemTime(at('2027-01-05T06:00:00Z'));
      expect((await call('POST', '/start')).status).toBe(201);
      expect(m.runRound.mock.calls.map(([round, now]) => lastFinishedPeriod(round, now).key)).toEqual(['2026-12', '2026-Q4', '2026']);
    });

    it("faqat direktor, 25-dekabrdan, bir marta", async () => {
      m.me = { id: 7, role: 'MANAGER' };
      expect((await call('POST', '/start')).status).toBe(403);
      m.me = { id: 1, role: 'ADMIN' };
      vi.setSystemTime(at('2026-12-24T18:59:00Z'));
      expect((await call('POST', '/start')).status).toBe(400);
      vi.setSystemTime(at('2026-12-24T19:00:00Z'));
      open();
      expect(await call('POST', '/start')).toEqual({ status: 400, body: { error: '2026-yil yakuni allaqachon boshlangan' } });
      expect(m.runRound).not.toHaveBeenCalled();
    });

    it("medal berishda xato chiqsa istoriya ochilmaydi, qayta bossa bo'ladi", async () => {
      m.runRound.mockRejectedValueOnce(new Error('baza band'));
      await expect(startYearReview(2026)).rejects.toThrow('baza band');
      expect(m.db.yearReviewOpening.create).not.toHaveBeenCalled();
      expect(m.notify).not.toHaveBeenCalled();
      await startYearReview(2026);
      expect(m.notify).toHaveBeenCalledTimes(1);
    });

    it('ikki marta bosilsa xabar bir marta ketadi', async () => {
      taken();
      await startYearReview(2026);
      expect(m.notify).not.toHaveBeenCalled();
      expect(m.broadcast).not.toHaveBeenCalled();
    });
  });
});
