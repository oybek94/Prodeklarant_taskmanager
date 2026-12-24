import http from 'http';
import https from 'https';
import { z } from 'zod';
import { listedContractSchema, rawContractSchema, rawJournalEntrySchema, type ListedContract, type RawContract, type RawJournalEntry } from './econtract-debt';
import { tashkentDateKey } from '../utils/tashkent-time';

// contract.customs.uz "API integratsiya" (E-Contract external API) mijozi. Faqat o'qiydi.
// `contract/list` parametrlarni GET so'rovining TANASIDA kutadi; fetch bunga yo'l qo'ymaydi, shuning uchun https.request.

export type EcontractErrorCode = 'AUTH' | 'UNAVAILABLE';

/** Xabarda login, parol yoki token bo'lmaydi — logga yozish xavfsiz */
export class EcontractError extends Error {
  constructor(readonly code: EcontractErrorCode, message: string, readonly rateLimited = false) {
    super(message);
    this.name = 'EcontractError';
  }
}

const DEFAULT_URL = 'https://contract.customs.uz/api/external/';
const TIMEOUT_MS = 30_000;
const MAX_RESPONSE_BYTES = 30 * 1024 * 1024;
const MAX_PARALLEL = 3;
const PAGE_SIZE = 100;
const MAX_PAGES = 50;
const FIRST_DATE = '2000-01-01';
const YEAR_MS = 366 * 24 * 60 * 60 * 1000;

let active = 0;
const waiting: Array<() => void> = [];

/** Barcha mijozlar uchun umumiy chegara: davlat serverini ortiqcha yuklamaymiz */
async function withSlot<T>(work: () => Promise<T>): Promise<T> {
  if (active >= MAX_PARALLEL) await new Promise<void>((resolve) => waiting.push(resolve));
  else active += 1;
  try {
    return await work();
  } finally {
    const next = waiting.shift();
    if (next) next();
    else active -= 1;
  }
}

/**
 * E-Contract `contract/*` so'rovlariga bitta IP'dan daqiqasiga 15 tagina ruxsat beradi (2026-12-24 o'lchandi) —
 * bu BARCHA mijozlarga umumiy. X-RateLimit sarlavhasidagi 240 boshqa, umumiy chegara.
 * Fonda yig'ish 12/daqiqa bilan yuradi, qolgan 3 tasi sahifadagi tezkor so'rovlar uchun. (Testda kichraytiriladi)
 */
export const econtractPacing = { intervalMs: 5_000, defaultPauseMs: 60_000, maxRateRetries: 5 };

let nextBulkStart = 0;
let pausedUntil = 0;

const sleepUntil = (time: number) => new Promise<void>((resolve) => setTimeout(resolve, Math.max(0, time - Date.now())));

async function waitBulkTurn(): Promise<void> {
  const start = Math.max(Date.now(), nextBulkStart, pausedUntil);
  nextBulkStart = start + econtractPacing.intervalMs;
  await sleepUntil(start);
  // Navbat kutilayotganda chegara urilgan bo'lishi mumkin
  if (pausedUntil > Date.now()) return waitBulkTurn();
}

export interface CallOptions {
  /** Fonda yig'ish: sekinlatiladi va chegara urilsa kutib qayta uriniladi. Tezkor so'rov esa darhol xato qaytaradi. */
  bulk?: boolean;
}

async function call(method: 'GET' | 'POST', path: string, payload: { token?: string; body?: unknown }, { bulk = false }: CallOptions): Promise<RawResponse> {
  for (let retry = 0; ; retry++) {
    // Kirish so'rovi qattiq chegaraga kirmaydi
    if (bulk && path !== 'auth') await waitBulkTurn();
    const response = await withSlot(() => send(method, path, payload));
    if (response.status !== 429) return response;
    pausedUntil = Math.max(pausedUntil, Date.now() + (response.retryAfterMs ?? econtractPacing.defaultPauseMs));
    if (!bulk || retry >= econtractPacing.maxRateRetries) throw new EcontractError('UNAVAILABLE', "E-Contract: so'rovlar chegarasi (HTTP 429)", true);
  }
}

interface RawResponse {
  status: number;
  /** Retry-After sarlavhasi (bo'lsa) */
  retryAfterMs: number | null;
  json: unknown;
}

function send(method: 'GET' | 'POST', path: string, options: { token?: string; body?: unknown }): Promise<RawResponse> {
  const url = new URL(path, process.env.ECONTRACT_API_URL || DEFAULT_URL);
  const payload = options.body === undefined ? null : Buffer.from(JSON.stringify(options.body), 'utf8');
  return new Promise((resolve, reject) => {
    const fail = (reason: string) => reject(new EcontractError('UNAVAILABLE', `E-Contract ${url.pathname}: ${reason}`));
    const req = (url.protocol === 'http:' ? http : https).request(
      url,
      {
        method,
        // Umumiy muddat: javob sekin tomchilab kelsa ham so'rov cheksiz osilib qolmasin
        signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          ...(payload ? { 'Content-Length': payload.length } : {}),
          ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
        },
      },
      (res) => {
        const chunks: Buffer[] = [];
        let size = 0;
        res.on('data', (chunk: Buffer) => {
          size += chunk.length;
          if (size > MAX_RESPONSE_BYTES) {
            fail('javob juda katta');
            req.destroy();
            return;
          }
          chunks.push(chunk);
        });
        res.on('error', (e) => fail(e.name));
        res.on('end', () => {
          try {
            const retryAfter = Number(res.headers['retry-after']);
            resolve({ status: res.statusCode ?? 0, retryAfterMs: retryAfter > 0 ? Math.min(retryAfter, 120) * 1000 : null, json: JSON.parse(Buffer.concat(chunks).toString('utf8')) });
          } catch {
            fail(`JSON emas (HTTP ${res.statusCode ?? 0})`);
          }
        });
      }
    );
    req.on('error', (e) => fail(e.name));
    if (payload) req.write(payload);
    req.end();
  });
}

const authOkSchema = z.object({ 'access-token': z.string().min(1) });
const authDeniedSchema = z.object({ error: z.literal('access_denied') });

interface Credentials {
  username: string;
  password: string;
}

async function requestToken(credentials: Credentials, options: CallOptions): Promise<string> {
  const ip = process.env.ECONTRACT_CLIENT_IP?.trim();
  if (!ip) throw new EcontractError('UNAVAILABLE', 'ECONTRACT_CLIENT_IP sozlanmagan');
  const { status, json } = await call('POST', 'auth', { body: { username: credentials.username, password: credentials.password, ip } }, options);
  const ok = authOkSchema.safeParse(json);
  if (status === 200 && ok.success) return ok.data['access-token'];
  // Noto'g'ri login, parol yoki IP uchun bir xil javob keladi
  if (status === 401 || status === 403 || authDeniedSchema.safeParse(json).success) throw new EcontractError('AUTH', 'E-Contract kirishni rad etdi');
  throw new EcontractError('UNAVAILABLE', `E-Contract auth: HTTP ${status}`);
}

/**
 * E-Contract bir login uchun faqat oxirgi tokenni tan oladi: ikkinchi kirish birinchisini 401 qilib qo'yadi.
 * Shuning uchun token login bo'yicha umumiy, 401 kelsa bir marta yangilanadi va hamma shundan foydalanadi.
 */
export interface EcontractSession extends Credentials {
  token: string;
  renewing: Promise<void> | null;
}

const MAX_SESSIONS = 500;
const MAX_RENEWS = 2;
const sessions = new Map<string, EcontractSession>();

/** fresh — kiritilgan parolni tekshirish uchun albatta qayta kiriladi */
export async function openSession(credentials: Credentials, options: CallOptions & { fresh?: boolean } = {}): Promise<EcontractSession> {
  const known = sessions.get(credentials.username);
  const usable = known && known.password === credentials.password ? known : null;
  if (usable && !options.fresh) return usable;
  const token = await requestToken(credentials, options);
  if (usable) {
    usable.token = token;
    return usable;
  }
  const session: EcontractSession = { ...credentials, token, renewing: null };
  if (sessions.size >= MAX_SESSIONS) sessions.clear();
  sessions.set(credentials.username, session);
  return session;
}

async function renewSession(session: EcontractSession, rejectedToken: string, options: CallOptions): Promise<void> {
  // Boshqa so'rov allaqachon yangilagan bo'lsa qayta kirilmaydi
  if (session.token !== rejectedToken) return;
  session.renewing ??= requestToken(session, options)
    .then((token) => {
      session.token = token;
    })
    .finally(() => {
      session.renewing = null;
    });
  await session.renewing;
}

async function read<T>(session: EcontractSession, path: string, schema: z.ZodType<T>, options: CallOptions, body?: unknown): Promise<T> {
  const attempt = async (): Promise<T> => {
    let token = session.token;
    let response = await call('GET', path, { token, body }, options);
    for (let renews = 0; response.status === 401 && renews < MAX_RENEWS; renews++) {
      await renewSession(session, token, options);
      token = session.token;
      response = await call('GET', path, { token, body }, options);
    }
    const { status, json } = response;
    // Parol to'g'ri (aks holda yangilashda AUTH chiqardi) — demak, sessiyani kimdir band qilib turibdi
    if (status === 401) throw new EcontractError('UNAVAILABLE', 'E-Contract sessiyasi qayta-qayta uzildi');
    const endpoint = path.split('?')[0];
    if (status !== 200) throw new EcontractError('UNAVAILABLE', `E-Contract ${endpoint}: HTTP ${status}`);
    const parsed = schema.safeParse(json);
    if (!parsed.success) throw new EcontractError('UNAVAILABLE', `E-Contract ${endpoint}: kutilmagan javob (${parsed.error.issues[0]?.path.join('.') ?? ''})`);
    return parsed.data;
  };
  try {
    return await attempt();
  } catch (e) {
    // Tarmoqdagi bir martalik uzilish butun hisobotni yiqitmasin
    if (e instanceof EcontractError && e.code === 'UNAVAILABLE' && !e.rateLimited) return attempt();
    throw e;
  }
}

const listSchema = z.object({ resultCode: z.literal(0), contractList: z.array(listedContractSchema) });
const contractSchema = z.object({ resultCode: z.literal(0), contract: rawContractSchema });
const journalSchema = z.object({ resultCode: z.literal(0), journal: z.array(rawJournalEntrySchema) });

const listPage = (session: EcontractSession, page: number, limit: number, options: CallOptions) =>
  read(session, 'contract/list', listSchema, options, { docDateFrom: FIRST_DATE, docDateTo: tashkentDateKey(new Date(Date.now() + YEAR_MS)), limit, page });

export async function listContracts(session: EcontractSession, options: CallOptions = {}): Promise<ListedContract[]> {
  const found = new Map<string, ListedContract>();
  for (let page = 1; page <= MAX_PAGES; page++) {
    const { contractList } = await listPage(session, page, PAGE_SIZE, options);
    contractList.forEach((c) => found.set(c.idn, c));
    if (contractList.length < PAGE_SIZE) return [...found.values()];
  }
  throw new EcontractError('UNAVAILABLE', 'E-Contract contract/list: sahifalar juda ko\'p');
}

export async function getFirstContract(session: EcontractSession): Promise<RawContract | null> {
  const { contractList } = await listPage(session, 1, 1, {});
  return contractList[0] ? getContract(session, contractList[0].idn) : null;
}

export async function getContract(session: EcontractSession, idn: string, options: CallOptions = {}): Promise<RawContract> {
  return (await read(session, `contract/get?idn=${encodeURIComponent(idn)}`, contractSchema, options)).contract;
}

export async function getJournal(session: EcontractSession, idn: string): Promise<RawJournalEntry[]> {
  return (await read(session, `contract/journal?idn=${encodeURIComponent(idn)}`, journalSchema, {})).journal;
}
