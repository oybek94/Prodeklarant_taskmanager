import { readFileSync } from 'fs';
import path from 'path';
import vm from 'vm';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { snapshotSchema } from '../services/karantin';

// Kengaytma fayllari yig'ilmaydi va import qilinmaydi — haqiqiy fayl soxta brauzer muhitida ishga tushiriladi
const source = (name: string) => readFileSync(path.join(__dirname, '../../../singlewindow-extension', name), 'utf8');

type Entry = { snapshot: { tin: string; capturedAt: string; offers: unknown[]; certificates: Array<{ number: string }> }; sent: boolean };
const KEY = 'karantinSnapshot:123456789';
const LIST = 'https://efito.uz/applicant/local-fss/list/';
const OFFERS = 'https://efito.uz/applicant/invoice/list/';

/** Sayt ko'rinishidagi vaqt: Toshkent bo'yicha, mintaqasiz */
const siteTime = (hoursAgo: number) => new Date(Date.now() + (5 - hoursAgo) * 3600_000).toISOString().replace('Z', '000');

const application = (n: number, approved = true, hoursAgo = 20) => ({
  local_fss_number: approved ? String(26120000000 + n) : '',
  transport_number: `4000${n}AAA/40000${n}BA`,
  added_at: siteTime(hoursAgo),
  status_steps: [{ added_at: siteTime(hoursAgo) }, { added_at: siteTime(hoursAgo - 2) }],
  applicant_phone: '900000000',
  applicant_responsible_name: 'Shaxsiy',
});
const offer = (balance: unknown) => ({ number: '20260400001', service_type: 4, balance, region_name: { uz: 'Agentlik', ru: '-' }, customer_name: 'X' });

describe('manifest.json', () => {
  it("eslab qolingan ma'lumot faqat ish saytiga beriladi", () => {
    const manifest = JSON.parse(source('manifest.json')) as { content_scripts: Array<{ matches: string[]; js: string[] }> };
    const matchesOf = (file: string) => manifest.content_scripts.filter((s) => s.js.includes(file)).flatMap((s) => s.matches);
    expect(matchesOf('prodeklarant-sync.js')).toEqual(['https://app.prodeklarant.uz/*']);
    expect(matchesOf('karantin-sync.js')).toEqual(['*://cabinet.karantin.uz/*']);
  });
});

describe('karantin-sync.js', () => {
  let stored: Record<string, Entry>;
  let user: string | null;
  let responses: Record<string, unknown>;
  let requests: Array<{ url: string; auth: string }>;
  let ticks: Array<() => void>;

  const settle = () => new Promise((resolve) => setTimeout(resolve, 20));
  const start = async () => {
    vm.runInNewContext(source('karantin-sync.js'), {
      console: { warn: vi.fn() },
      Date, JSON, Promise,
      setInterval: (fn: () => void) => ticks.push(fn),
      clearInterval: vi.fn(),
      document: { addEventListener: vi.fn(), removeEventListener: vi.fn() },
      localStorage: { getItem: () => user },
      fetch: async (url: string, init: { headers: { Authorization: string } }) => {
        requests.push({ url, auth: init.headers.Authorization });
        return url in responses ? { ok: true, status: 200, json: async () => responses[url] } : { ok: false, status: 401 };
      },
      chrome: {
        runtime: { id: 'ext' },
        storage: { local: { get: async (key: string) => ({ [key]: stored[key] }), set: async (values: Record<string, Entry>) => { Object.assign(stored, JSON.parse(JSON.stringify(values))); } } },
      },
    });
    await settle();
  };

  beforeEach(() => {
    stored = {};
    requests = [];
    ticks = [];
    user = JSON.stringify({ token: 'SIR', pin_or_tin: '123456789', name: 'TEST MCHJ' });
    responses = { [OFFERS]: [offer(600), offer(-3580.5)], [LIST]: { next: null, results: [application(1), application(2, false)] } };
  });

  it("natija server sxemasiga mos, token va shaxsiy ma'lumot yozilmaydi", async () => {
    await start();
    const { snapshot, sent } = stored[KEY];
    expect(sent).toBe(false);
    const parsed = snapshotSchema.parse(snapshot);
    expect(parsed.offers.map((o) => o.balance)).toEqual(['600.00', '-3580.50']);
    // Rad etilgan ariza tushmaydi, sana — tasdiqlangan payt (Toshkent)
    expect(parsed.certificates).toHaveLength(1);
    expect(parsed.certificates[0]).toMatchObject({ number: '26120000001', transportNumber: '40001AAA/400001BA' });
    expect(Math.abs(Date.now() - 18 * 3600_000 - parsed.certificates[0].issuedAt.getTime())).toBeLessThan(5000);
    expect(JSON.stringify(stored)).not.toMatch(/SIR|900000000|Shaxsiy/);
  });

  it("10 ta yig'ilmasa keyingi sahifa o'qiladi, ortiqchasi olinmaydi", async () => {
    const next = `${LIST}?limit=10&offset=10`;
    responses[LIST] = { next, results: [1, 2, 3, 4, 5, 6].map((n) => application(n, n !== 3)) };
    responses[next] = { next: `${LIST}?limit=10&offset=20`, results: [11, 12, 13, 14, 15, 16, 17, 18].map((n) => application(n)) };
    await start();
    expect(stored[KEY].snapshot.certificates).toHaveLength(10);
    expect(requests.filter((r) => r.url.startsWith(LIST))).toHaveLength(2);
  });

  it("3 kundan eskisi olinmaydi va eski sahifalar so'ralmaydi", async () => {
    responses[LIST] = { next: `${LIST}?limit=10&offset=10`, results: [application(1, true, 5), application(2, true, 73), application(3, true, 75), application(4, true, 200)] };
    await start();
    // 2-ariza 73 soat oldin berilgan, lekin 71 soat oldin tasdiqlangan — tasdiqlangan payt hisoblanadi
    expect(stored[KEY].snapshot.certificates.map((c) => c.number)).toEqual(['26120000001', '26120000002']);
    expect(requests.filter((r) => r.url.startsWith(LIST))).toHaveLength(1);
  });

  it('keyingi sahifa begona manzilda boʻlsa token yuborilmaydi', async () => {
    responses[LIST] = { next: 'https://efito.uz.example.com/list', results: [application(1)] };
    await start();
    expect(requests.every((r) => r.url.startsWith('https://efito.uz/'))).toBe(true);
    expect(stored[KEY].snapshot.certificates).toHaveLength(1);
  });

  it("sayt xato qaytarsa avvalgi ma'lumot o'chmaydi, kirilmagan bo'lsa so'rov ketmaydi", async () => {
    const old: Entry = { snapshot: { tin: '123456789', capturedAt: '2026-12-01T00:00:00.000Z', offers: [], certificates: [] }, sent: true };
    stored[KEY] = old;
    delete responses[OFFERS];
    await start();
    expect(stored[KEY]).toEqual(old);
    requests = [];
    user = null;
    await start();
    expect(requests).toEqual([]);
  });

  it("o'zgarmagan ma'lumot qayta yuborilmaydi, qoldiq o'zgarsa yuboriladi", async () => {
    await start();
    stored[KEY].sent = true;
    await start();
    expect(stored[KEY].sent).toBe(true);
    responses[OFFERS] = [offer(500)];
    await start();
    expect(stored[KEY].sent).toBe(false);
  });

  it("sahifa yangilanmasdan boshqa korxona bilan kirilsa darhol o'qiladi", async () => {
    await start();
    user = JSON.stringify({ token: 'SIR2', pin_or_tin: '987654321', name: 'BOSHQA MCHJ' });
    ticks[0]();
    await settle();
    expect(stored['karantinSnapshot:987654321'].snapshot.tin).toBe('987654321');
    expect(stored[KEY].snapshot.tin).toBe('123456789');
  });
});

describe('content.js: Singlewindow ichki sertifikat maydoni', () => {
  const context = vm.createContext({
    console: { warn: vi.fn(), log: vi.fn() },
    location: { hostname: 'singlewindow.uz' },
    document: { addEventListener: vi.fn(), querySelector: () => null },
    chrome: { runtime: { onMessage: { addListener: vi.fn() } } },
    window: {},
    setTimeout,
  });
  vm.runInContext(source('content.js'), context);
  const fields = (data: Record<string, unknown>) => {
    const warnings: string[] = [];
    const result = (context.localCertificateFields as (d: unknown, w: string[]) => { number: string; date: string; note: string })(data, warnings);
    return { ...result, warnings };
  };
  const localDate = (daysAgo: number) => {
    const d = new Date();
    d.setDate(d.getDate() - daysAgo);
    return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
  };

  it('mos sertifikat raqami va sanasi yoziladi', () => {
    const date = localDate(1);
    const result = fields({ LOCAL_FSS: { number: '26120000001', date }, vehicleNumber: '40001AAA' });
    expect(result).toMatchObject({ number: '26120000001', date, warnings: [] });
    expect(result.note).toContain('26120000001');
  });

  it("topilmasa «Нет» va bugungi sana, xodim ogohlantiriladi", () => {
    const today = localDate(0);
    for (const data of [{ LOCAL_FSS: null, vehicleNumber: '40001AAA/1' }, { LOCAL_FSS: null }, { LOCAL_FSS_FAILED: true }, {}]) {
      const result = fields(data);
      expect(result).toMatchObject({ number: 'Нет', date: today });
      expect(result.warnings).toHaveLength(1);
      expect(result.warnings[0]).toContain('«Нет» yozildi');
    }
  });
});
