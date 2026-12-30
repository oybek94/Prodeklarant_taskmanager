import vm from 'vm';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { expertizaSnapshotSchema } from '../services/expertiza';
import { newSite, openSite, settle, source, type Site } from './helpers/extension';

type Entry = { snapshot: { tin: string; capturedAt: string; contracts: Array<{ number: string; branch: string; balance: string | null }> }; sent: boolean };
const KEY = 'expertizaSnapshot:123456789';
const API = 'https://api.expertiza.uz/api/v1';
const COMPANY = `${API}/companies/me?_f=json&_l=uz`;
const BRANCHES = `${API}/directions/1/branches?_f=json&_l=uz`;
const contractsUrl = (page = 1, companyId = 5) => `${API}/contracts?filter[company_id]=${companyId}&filter[status]=success&page=${page}&_f=json&_l=uz`;
const balanceUrl = (id: number) => `${API}/contracts/uuid-${id}/balance?_f=json&_l=uz`;

const contract = (id: number, extra: Record<string, unknown> = {}) => ({
  id, uuid: `uuid-${id}`, company_id: 5, branch_id: 48, status: 'success', contract_number: `25/${id} TO`, end_date: '2029-05-20T00:00:00.000000Z',
  director: 'Shaxsiy', account_number: '20208000', organization: { name_uz: '"Bosh" AJ' }, ...extra,
});
const balance = (value: unknown) => ({ status: 'ok', data: { contract_number: 'X', balance: value } });

describe('expertiza-sync.js', () => {
  let site: Site<Entry>;
  const start = () => openSite(site, ['snapshot-sync.js', 'expertiza-sync.js']);
  const balances = () => site.storage[KEY].snapshot.contracts.map((c) => c.balance);

  beforeEach(() => {
    site = newSite();
    site.local.token = 'SIR';
    site.responses = {
      [COMPANY]: { data: { id: 5, tin: '123456789', name: '"TEST" MCHJ', director_name: 'Shaxsiy' } },
      [BRANCHES]: { data: [{ id: 48, name_uz: '"Viloyat" MCHJ "Tuman" filiali' }] },
      [contractsUrl()]: { current_page: 1, last_page: 1, data: [contract(1), contract(2, { branch_id: 99 })] },
      [balanceUrl(1)]: balance(-123456),
      [balanceUrl(2)]: balance('1234567.5'),
    };
  });

  it("hamma shartnoma balansi server sxemasiga mos o'qiladi, token va shaxsiy ma'lumot yozilmaydi", async () => {
    await start();
    expect(site.storage[KEY].sent).toBe(false);
    const parsed = expertizaSnapshotSchema.parse(site.storage[KEY].snapshot);
    expect(parsed.contracts).toEqual([
      { siteId: 1, number: '25/1 TO', branch: '"Viloyat" MCHJ "Tuman" filiali', endDate: new Date('2029-05-20T00:00:00Z'), balance: '-123456.00' },
      { siteId: 2, number: '25/2 TO', branch: '"Bosh" AJ', endDate: new Date('2029-05-20T00:00:00Z'), balance: '1234567.50' },
    ]);
    expect(JSON.stringify(site.storage)).not.toMatch(/SIR|Shaxsiy|20208000/);
    expect(site.requests.every(({ url, auth }) => url.startsWith(`${API}/`) && auth === 'Bearer SIR')).toBe(true);
  });

  it("sahifalar oxirigacha o'qiladi, begona korxona yoki tasdiqlanmagan shartnoma olinmaydi", async () => {
    site.responses[contractsUrl()] = { last_page: 2, data: [contract(1), contract(3, { company_id: 6 }), contract(4, { status: 'pending' })] };
    site.responses[contractsUrl(2)] = { last_page: 2, data: [contract(2)] };
    await start();
    expect(site.storage[KEY].snapshot.contracts.map((c) => c.number)).toEqual(['25/1 TO', '25/2 TO']);
  });

  it("sayt bitta balansni bera olmasa qayta uriniladi va faqat o'shanisi bo'sh qoladi", async () => {
    site.responses[balanceUrl(1)] = 500;
    await start();
    expect(balances()).toEqual([null, '1234567.50']);
    expect(site.requests.filter(({ url }) => url === balanceUrl(1))).toHaveLength(2);
    for (const value of [null, undefined, '', 'xato', 1e11]) {
      site.responses[balanceUrl(1)] = balance(value);
      await start();
      expect(balances()[0]).toBeNull();
    }
    site.responses[balanceUrl(1)] = balance(0);
    await start();
    expect(balances()[0]).toBe('0.00');
  });

  it("tarmoq uzilsa yoki kirish tugasa avvalgi holat saqlanadi", async () => {
    await start();
    const before = structuredClone(site.storage);
    for (const failure of ['offline', 401]) {
      site.responses[balanceUrl(2)] = failure;
      await start();
      expect(site.storage).toEqual(before);
    }
  });

  it("kirilmagan yoki korxonasi yo'q foydalanuvchida hech narsa yozilmaydi", async () => {
    site.local.token = null;
    await start();
    expect(site.requests).toEqual([]);
    site.local.token = 'SIR';
    site.responses[COMPANY] = { data: null };
    await start();
    expect(site.storage).toEqual({});
  });

  it("o'zgarmagan holat qayta yuborilmaydi, boshqa korxona bilan kirilsa darhol o'qiladi", async () => {
    await start();
    site.storage[KEY].sent = true;
    await start();
    expect(site.storage[KEY].sent).toBe(true);
    site.local.token = 'SIR2';
    site.responses[COMPANY] = { data: { id: 7, tin: '987654321', name: 'BOSHQA' } };
    site.responses[contractsUrl(1, 7)] = { last_page: 1, data: [] };
    site.ticks[site.ticks.length - 1]();
    await settle();
    expect(site.storage['expertizaSnapshot:987654321'].snapshot.contracts).toEqual([]);
  });
});

describe('prodeklarant-sync.js', () => {
  const run = async (answers: Record<string, boolean | undefined>) => {
    const storage: Record<string, { snapshot: { capturedAt: string }; sent: boolean }> = {
      'karantinSnapshot:1': { snapshot: { capturedAt: 'a' }, sent: false },
      'expertizaSnapshot:1': { snapshot: { capturedAt: 'b' }, sent: false },
      'expertizaSnapshot:2': { snapshot: { capturedAt: 'c' }, sent: true },
    };
    const posted: string[] = [];
    const handlers = new Set<(event: unknown) => void>();
    // Kutish soatga emas, javobga bog'liq: band kompyuterda ham natija bir xil
    let expire = () => {};
    const window = {
      addEventListener: (_type: string, fn: (event: unknown) => void) => handlers.add(fn),
      removeEventListener: (_type: string, fn: (event: unknown) => void) => handlers.delete(fn),
      postMessage: (message: { type: string; requestId: string }) => {
        posted.push(message.type);
        const ok = answers[message.type];
        const type = message.type.replace('SNAPSHOT', 'RESPONSE');
        setTimeout(ok === undefined ? expire : () => [...handlers].forEach((fn) => fn({ source: window, data: { type, requestId: message.requestId, ok } })), 0);
      },
    };
    vm.runInNewContext(source('prodeklarant-sync.js'), {
      console: { warn: vi.fn() }, window, Date, Math, Promise,
      // Ilova javob bermasa kutish shu zahoti tugaydi
      setTimeout: (fn: () => void) => { expire = fn; }, clearTimeout: vi.fn(), setInterval: vi.fn(), clearInterval: vi.fn(),
      location: { origin: 'https://app.prodeklarant.uz' },
      navigator: { locks: { request: async (_name: string, _options: unknown, fn: (lock: unknown) => Promise<void>) => fn({}) } },
      chrome: {
        runtime: { id: 'ext' },
        storage: {
          onChanged: { addListener: vi.fn() },
          local: { get: async (key: string | null) => structuredClone(key === null ? storage : { [key]: storage[key] }), set: async (values: typeof storage) => { Object.assign(storage, structuredClone(values)); } },
        },
      },
    });
    await settle();
    await settle();
    return { posted, sent: Object.fromEntries(Object.entries(storage).map(([key, entry]) => [key, entry.sent])) };
  };

  it("har manba o'z xabari bilan yuboriladi, yuborilgani takrorlanmaydi", async () => {
    const { posted, sent } = await run({ PRODEKLARANT_KARANTIN_SNAPSHOT: true, PRODEKLARANT_EXPERTIZA_SNAPSHOT: true });
    expect(posted).toEqual(['PRODEKLARANT_KARANTIN_SNAPSHOT', 'PRODEKLARANT_EXPERTIZA_SNAPSHOT']);
    expect(sent).toEqual({ 'karantinSnapshot:1': true, 'expertizaSnapshot:1': true, 'expertizaSnapshot:2': true });
  });

  it("biri qabul qilinmasa navbatda qoladi, ikkinchisi baribir yuboriladi", async () => {
    expect((await run({ PRODEKLARANT_KARANTIN_SNAPSHOT: false, PRODEKLARANT_EXPERTIZA_SNAPSHOT: true })).sent).toMatchObject({ 'karantinSnapshot:1': false, 'expertizaSnapshot:1': true });
    // Sahifa eski nusxada: ekspertiza xabarini tanimaydi va javob bermaydi
    expect((await run({ PRODEKLARANT_KARANTIN_SNAPSHOT: true })).sent).toMatchObject({ 'karantinSnapshot:1': true, 'expertizaSnapshot:1': false });
  });
});
