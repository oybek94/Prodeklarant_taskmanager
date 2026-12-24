import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import http from 'http';
import type { AddressInfo } from 'net';

interface Row { id: number; clientId: number; companyName: string; companyInn: string | null; username: string; passwordEnc: string; snapshot: unknown; snapshotAt: Date | null; lastError: string | null; lastAttemptAt: Date | null }
const db = vi.hoisted(() => ({ rows: [] as unknown[] }));
const rows = () => db.rows as Row[];
const match = (r: Row, w: Record<string, unknown>) => Object.entries(w).every(([k, v]) => r[k as keyof Row] === v);

vi.mock('../prisma', () => ({
  prisma: {
    client: { findUnique: async ({ where }: { where: { id: number } }) => ({ name: 'Mijoz', econtractAccounts: rows().filter((r) => r.clientId === where.id).map((r) => ({ ...r })) }) },
    clientEcontractAccount: {
      findFirst: async ({ where }: { where: Record<string, unknown> }) => rows().find((r) => match(r, where)) ?? null,
      create: async ({ data }: { data: Row }) => { const r = { ...data, id: rows().length + 1, snapshot: null }; rows().push(r); return r; },
      update: async ({ where, data }: { where: { id: number }; data: Partial<Row> }) => Object.assign(rows().find((r) => r.id === where.id)!, data, { snapshot: null }),
      updateMany: async ({ where, data }: { where: Record<string, unknown>; data: Partial<Row> }) => { const hit = rows().filter((r) => match(r, where)); hit.forEach((r) => Object.assign(r, data)); return { count: hit.length }; },
    },
  },
}));

import { econtractPacing } from '../services/econtract-api';
import { getContractDetail, getDebitorView, isRefreshDue, saveAccount } from '../services/econtract.service';
import { encryptSecret } from '../utils/secret-box';

const contract = (idn: string, debt: string, oldIdn: string | null = null) => ({ idn, oldIdn, docNo: `N${idn}`, docDate: '2026-01-02', contractorForName: 'Buyer', contractorUzName: 'TEST MCHJ', contractorUzInn: '300', currCode1: '840', currCode2: null, receivableTotal1: debt, receivableOverdue1: '0', receivableTotal2: 0, receivableOverdue2: 0 });

describe('econtract.service (soxta E-Contract serveri)', () => {
  let server: http.Server;
  let contracts: Record<string, ReturnType<typeof contract>>;
  let broken: Set<string>;
  let logins: number;
  let onGet: (() => void) | null;
  let limited: number;

  beforeAll(async () => {
    server = http.createServer((req, res) => {
      let body = '';
      req.on('data', (c: Buffer) => { body += c.toString(); });
      req.on('end', () => {
        const url = new URL(req.url!, 'http://x');
        const send = (status: number, json: unknown) => { res.statusCode = status; res.end(JSON.stringify(json)); };
        const idn = url.searchParams.get('idn') ?? '';
        if (url.pathname.endsWith('/auth')) {
          logins += 1;
          const b = JSON.parse(body) as { username: string; password: string; ip: string };
          return b.password === 'good' && b.ip === '10.0.0.1' ? send(200, { 'access-token': 'tok' }) : send(400, { error: 'access_denied' });
        }
        if (req.headers.authorization !== 'Bearer tok') return send(401, { message: 'Unauthorized' });
        if (url.pathname.endsWith('/list')) {
          // Server so'ralgan limitdan kam (2 tadan) beradi: ro'yxat baribir to'liq yig'ilishi kerak
          const { page } = JSON.parse(body) as { page: number };
          return send(200, { resultCode: 0, contractList: Object.keys(contracts).slice((page - 1) * 2, page * 2).map((i) => ({ idn: i })) });
        }
        if (url.pathname.endsWith('/get') && limited > 0) { limited -= 1; return send(429, { message: 'Too Many Attempts.' }); }
        if (broken.has(idn)) return send(500, { message: 'x' });
        if (url.pathname.endsWith('/get')) { onGet?.(); return send(200, { resultCode: 0, contract: contracts[idn] }); }
        return send(200, { resultCode: 0, journal: [{ operDate: '2026-02-01', operName: 'x', shipmentSum1: '30', paymentSum1: '10', shipmentSum2: null, paymentSum2: null }] });
      });
    });
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    process.env.ECONTRACT_API_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/external/`;
    process.env.ECONTRACT_CLIENT_IP = '10.0.0.1';
    Object.assign(econtractPacing, { intervalMs: 1, defaultPauseMs: 60 });
    process.env.ECONTRACT_ENC_KEY = 'ab'.repeat(32);
  });
  afterAll(async () => {
    delete process.env.ECONTRACT_API_URL;
    await new Promise((r) => server.close(r));
  });
  beforeEach(() => {
    db.rows = [];
    broken = new Set();
    logins = 0;
    onGet = null;
    limited = 0;
    contracts = { '1': contract('1', '-10'), '2': contract('2', '-10', '1'), '3': contract('3', '-5') };
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  const add = (over: Partial<Row> = {}) => rows().push({ id: rows().length + 1, clientId: 1, companyName: 'A', companyInn: null, username: 'u', passwordEnc: encryptSecret('good'), snapshot: null, snapshotAt: null, lastError: null, lastAttemptAt: null, ...over });
  const settled = async () => { await vi.waitFor(async () => { expect((await getDebitorView(1, false))!.refreshing).toBe(false); }); return (await getDebitorView(1, false))!; };

  it("fonda yig'adi: birinchi javob darhol, keyin to'liq natija (sahifalar va takror shartnoma hisobga olingan)", async () => {
    add();
    const first = await getDebitorView(1, false);
    expect(first).toMatchObject({ refreshing: true, complete: false });
    expect(first!.accounts[0].contracts).toBeNull();
    const view = await settled();
    expect(view).toMatchObject({ complete: true, totals: [{ currency: 'USD', total: '15.00', overdue: '0.00' }] });
    expect(JSON.stringify(view)).not.toMatch(/passwordEnc|v1:|good/);
  });

  it("bitta shartnoma o'qilmasa oxirgi to'liq natija saqlanib, to'liq emasligi aytiladi", async () => {
    add();
    await settled();
    broken.add('3');
    rows()[0].lastAttemptAt = new Date(0);
    await getDebitorView(1, false);
    const view = await settled();
    expect(view.complete).toBe(false);
    expect(view.accounts[0].error).toBe('UNAVAILABLE');
    expect(view.totals[0].total).toBe('15.00');
  });

  it("so'rovlar chegarasi (429) urilsa kutib davom etadi va natija to'liq bo'ladi", async () => {
    add();
    limited = 4;
    const view = await settled();
    expect(view).toMatchObject({ complete: true });
    expect(view.totals[0].total).toBe('15.00');
  });

  it("yig'ish vaqtida nechta shartnoma olingani ko'rinadi", async () => {
    add();
    let seen: unknown = null;
    onGet = () => { void getDebitorView(1, false).then((v) => { seen ??= v!.accounts[0].progress; }); };
    const view = await settled();
    expect(seen).toMatchObject({ total: 3 });
    expect(view.accounts[0].progress).toBeNull();
  });

  it("parol xato: bir marta uriniladi, keyingi ochilishda qayta kirilmaydi; boshqa korxona ko'rinadi", async () => {
    add({ passwordEnc: encryptSecret('bad') });
    add({ username: 'u2' });
    const view = await settled();
    expect(view.accounts.map((a) => a.error)).toEqual(['AUTH', null]);
    expect(view.totals[0].total).toBe('15.00');
    const before = logins;
    await getDebitorView(1, false);
    await getDebitorView(1, true);
    expect(logins).toBe(before);
  });

  it("yig'ish paytida kirish almashsa eski natija yozilmaydi", async () => {
    add();
    onGet = () => { rows()[0].passwordEnc = 'v1:yangi'; };
    await getDebitorView(1, false);
    await new Promise((r) => setTimeout(r, 200));
    expect(rows()[0].snapshot).toBeNull();
  });

  it('isRefreshDue: odatda 10 daqiqa, majburiy 1 daqiqa', () => {
    const now = Date.now();
    expect(isRefreshDue(null, false, now)).toBe(true);
    expect(isRefreshDue(new Date(now - 9 * 60_000), false, now)).toBe(false);
    expect(isRefreshDue(new Date(now - 11 * 60_000), false, now)).toBe(true);
    expect(isRefreshDue(new Date(now - 30_000), true, now)).toBe(false);
    expect(isRefreshDue(new Date(now - 61_000), true, now)).toBe(true);
  });

  it('saveAccount: xato parol saqlanmaydi, nom va STIR API dan olinadi, parol shifrlanadi', async () => {
    expect(await saveAccount(1, null, { username: 'u', password: 'bad' })).toMatchObject({ ok: false, status: 400 });
    expect(rows()).toHaveLength(0);
    const saved = await saveAccount(1, null, { username: 'u', password: 'good' });
    expect(saved).toMatchObject({ ok: true, account: { companyName: 'TEST MCHJ', companyInn: '300' } });
    expect(rows()[0].passwordEnc).not.toContain('good');
    // Tahrirda parol bo'sh: eskisi ishlaydi; boshqa mijozdan tahrirlab bo'lmaydi
    expect(await saveAccount(1, 1, { username: 'u', companyName: 'Boshqa nom' })).toMatchObject({ ok: true, account: { companyName: 'Boshqa nom' } });
    expect(await saveAccount(2, 1, { username: 'u' })).toMatchObject({ ok: false, status: 404 });
    contracts = {};
    expect(await saveAccount(1, null, { username: 'u3', password: 'good' })).toMatchObject({ ok: false, status: 400 });
  });

  it("tafsilot faqat o'z mijozi va o'z shartnomasi uchun", async () => {
    add();
    await settled();
    expect(await getContractDetail(1, 1, '3')).toMatchObject({ ok: true, detail: { totals: [{ currency: 'USD', shipped: '30.00', paid: '10.00' }] } });
    expect(await getContractDetail(2, 1, '3')).toMatchObject({ ok: false, status: 404 });
    expect(await getContractDetail(1, 1, '1')).toMatchObject({ ok: false, status: 404 });
    expect(await getContractDetail(1, 1, 'begona')).toMatchObject({ ok: false, status: 404 });
  });
});
