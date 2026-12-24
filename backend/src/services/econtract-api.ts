import http from 'http';
import https from 'https';
import { z } from 'zod';
import { rawContractSchema, rawJournalEntrySchema, type RawContract, type RawJournalEntry } from './econtract-debt';
import { tashkentDateKey } from '../utils/tashkent-time';

// contract.customs.uz "API integratsiya" (E-Contract external API) mijozi. Faqat o'qiydi.
// `contract/list` parametrlarni GET so'rovining TANASIDA kutadi; fetch bunga yo'l qo'ymaydi, shuning uchun https.request.

export type EcontractErrorCode = 'AUTH' | 'UNAVAILABLE';

/** Xabarda login, parol yoki token bo'lmaydi — logga yozish xavfsiz */
export class EcontractError extends Error {
  constructor(readonly code: EcontractErrorCode, message: string) {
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

interface RawResponse {
  status: number;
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
            resolve({ status: res.statusCode ?? 0, json: JSON.parse(Buffer.concat(chunks).toString('utf8')) });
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

export async function loginEcontract(credentials: { username: string; password: string }): Promise<string> {
  const ip = process.env.ECONTRACT_CLIENT_IP?.trim();
  if (!ip) throw new EcontractError('UNAVAILABLE', 'ECONTRACT_CLIENT_IP sozlanmagan');
  const { status, json } = await withSlot(() => send('POST', 'auth', { body: { ...credentials, ip } }));
  const ok = authOkSchema.safeParse(json);
  if (status === 200 && ok.success) return ok.data['access-token'];
  // Noto'g'ri login, parol yoki IP uchun bir xil javob keladi
  if (status === 401 || status === 403 || authDeniedSchema.safeParse(json).success) throw new EcontractError('AUTH', 'E-Contract kirishni rad etdi');
  throw new EcontractError('UNAVAILABLE', `E-Contract auth: HTTP ${status}`);
}

async function read<T>(token: string, path: string, schema: z.ZodType<T>, body?: unknown): Promise<T> {
  const attempt = async (): Promise<T> => {
    const { status, json } = await withSlot(() => send('GET', path, { token, body }));
    if (status === 401) throw new EcontractError('AUTH', 'E-Contract sessiyasi rad etildi');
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
    if (e instanceof EcontractError && e.code === 'UNAVAILABLE') return attempt();
    throw e;
  }
}

const listSchema = z.object({ resultCode: z.literal(0), contractList: z.array(z.object({ idn: z.string().min(1) })) });
const contractSchema = z.object({ resultCode: z.literal(0), contract: rawContractSchema });
const journalSchema = z.object({ resultCode: z.literal(0), journal: z.array(rawJournalEntrySchema) });

const listPage = (token: string, page: number, limit: number) =>
  read(token, 'contract/list', listSchema, { docDateFrom: FIRST_DATE, docDateTo: tashkentDateKey(new Date(Date.now() + YEAR_MS)), limit, page });

export async function listContractIdns(token: string): Promise<string[]> {
  const idns = new Set<string>();
  for (let page = 1; page <= MAX_PAGES; page++) {
    const { contractList } = await listPage(token, page, PAGE_SIZE);
    const before = idns.size;
    contractList.forEach((c) => idns.add(c.idn));
    // Server limitni kichikroq qilib qo'ysa ham ro'yxat kesilmasin: faqat bo'sh yoki takror sahifada to'xtaymiz
    if (contractList.length === 0 || idns.size === before) return [...idns];
  }
  throw new EcontractError('UNAVAILABLE', 'E-Contract contract/list: sahifalar juda ko\'p');
}

export async function getFirstContract(token: string): Promise<RawContract | null> {
  const { contractList } = await listPage(token, 1, 1);
  return contractList[0] ? getContract(token, contractList[0].idn) : null;
}

export async function getContract(token: string, idn: string): Promise<RawContract> {
  return (await read(token, `contract/get?idn=${encodeURIComponent(idn)}`, contractSchema)).contract;
}

export async function getJournal(token: string, idn: string): Promise<RawJournalEntry[]> {
  return (await read(token, `contract/journal?idn=${encodeURIComponent(idn)}`, journalSchema)).journal;
}
