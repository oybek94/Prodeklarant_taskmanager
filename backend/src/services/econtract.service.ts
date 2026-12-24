import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../prisma';
import { decryptSecret, encryptSecret, isSecretBoxReady } from '../utils/secret-box';
import { EcontractError, type EcontractErrorCode, getContract, getFirstContract, getJournal, listContracts, loginEcontract } from './econtract-api';
import { buildContractDetail, buildSnapshot, contractCacheSchema, isSettled, settledAsRaw, snapshotSchema, totalsByCurrency, type ContractCache, type ContractDetail, type Debt, type EcontractSnapshot } from './econtract-debt';

// Mijozning E-Contract kirishlari va debitor qarz natijasi. Natija fonda yig'iladi va jadvalda saqlanadi:
// shartnomasi ko'p korxonada yig'ish daqiqalab ketishi mumkin, sahifa esa darhol ochilishi kerak.

const FRESH_MS = 3 * 60 * 60 * 1000;
/** Xatodan keyin (parol xatosidan tashqari) tezroq qayta uriniladi */
const RETRY_MS = 10 * 60 * 1000;
const FORCE_INTERVAL_MS = 10 * 60 * 1000;
const DETAIL_CACHE_MS = 10 * 60 * 1000;
const DETAIL_CACHE_MAX = 200;

export const accountInputSchema = z.object({
  companyName: z.string().trim().max(200).optional(),
  username: z.string().trim().min(1).max(200),
  /** Tahrirda bo'sh qolsa eskisi saqlanadi */
  password: z.string().max(200).optional(),
});
export type AccountInput = z.infer<typeof accountInputSchema>;

export interface AccountView {
  id: number;
  companyName: string;
  companyInn: string | null;
  username: string;
  lastError: EcontractErrorCode | null;
  snapshotAt: Date | null;
}

export type SaveResult = { ok: true; account: AccountView } | { ok: false; status: number; error: string };

export interface DebitorAccount {
  id: number;
  companyName: string;
  companyInn: string | null;
  error: EcontractErrorCode | null;
  refreshing: boolean;
  /** Yig'ish ketayotganda: nechta shartnoma olindi */
  progress: { done: number; total: number } | null;
  fetchedAt: Date | null;
  totals: Debt[];
  contracts: EcontractSnapshot['contracts'] | null;
}

export interface DebitorView {
  clientName: string;
  accounts: DebitorAccount[];
  totals: Debt[];
  /** false — ayrim korxonaning natijasi yo'q yoki oxirgi yangilash xato: jami eskirgan yoki to'liq emas */
  complete: boolean;
  refreshing: boolean;
}

export type DetailResult = { ok: true; detail: ContractDetail } | { ok: false; status: number; error: string };

const VIEW_SELECT = { id: true, companyName: true, companyInn: true, username: true, lastError: true, snapshotAt: true } as const;

const BUSY = "E-Contract hozir band. 1 daqiqadan keyin qayta urinib ko'ring.";
const DOWN = "E-Contract hozir javob bermayapti. Keyinroq urinib ko'ring.";
const failureText = (e: unknown): string => (e instanceof EcontractError && e.rateLimited ? BUSY : DOWN);

const errorCode = (value: string | null): EcontractErrorCode | null => (value === 'AUTH' || value === 'UNAVAILABLE' ? value : null);
const codeOf = (e: unknown): EcontractErrorCode => (e instanceof EcontractError ? e.code : 'UNAVAILABLE');
const logError = (where: string, e: unknown) => console.error(`[Econtract] ${where}:`, e instanceof Error ? e.message : 'xato');

export const getEcontractClientIp = (): string | null => process.env.ECONTRACT_CLIENT_IP?.trim() || null;

export async function hasAccounts(clientId: number): Promise<boolean> {
  return (await prisma.clientEcontractAccount.count({ where: { clientId } })) > 0;
}

export async function listAccounts(clientId: number): Promise<AccountView[]> {
  const rows = await prisma.clientEcontractAccount.findMany({ where: { clientId }, orderBy: { id: 'asc' }, select: VIEW_SELECT });
  return rows.map((r) => ({ ...r, lastError: errorCode(r.lastError) }));
}

/** accountId null — yangi korxona. Saqlashdan oldin E-Contract'ga kirib tekshiriladi. */
export async function saveAccount(clientId: number, accountId: number | null, input: AccountInput): Promise<SaveResult> {
  if (!isSecretBoxReady() || !getEcontractClientIp()) return { ok: false, status: 503, error: "E-Contract serverda sozlanmagan. Administratorga murojaat qiling." };

  const existing = accountId === null ? null : await prisma.clientEcontractAccount.findFirst({ where: { id: accountId, clientId } });
  if (accountId !== null && !existing) return { ok: false, status: 404, error: 'Korxona topilmadi' };
  let password = input.password || null;
  if (!password && existing) {
    try {
      password = decryptSecret(existing.passwordEnc);
    } catch {
      return { ok: false, status: 400, error: "Saqlangan parolni o'qib bo'lmadi. Parolni qayta kiriting." };
    }
  }
  if (!password) return { ok: false, status: 400, error: 'Parolni kiriting' };

  let first;
  try {
    first = await getFirstContract(await loginEcontract({ username: input.username, password }));
  } catch (e) {
    if (codeOf(e) === 'AUTH') {
      return { ok: false, status: 400, error: "E-Contract login, parol yoki IP'ni qabul qilmadi. Mijoz profilidagi ma'lumotlar bilan solishtiring." };
    }
    logError('Kirishni tekshirish', e);
    return { ok: false, status: 502, error: failureText(e) };
  }

  const companyName = input.companyName || first?.contractorUzName?.trim() || existing?.companyName;
  if (!companyName) return { ok: false, status: 400, error: "Bu korxonada hali shartnoma yo'q. Korxona nomini qo'lda yozing." };
  const companyInn = first?.contractorUzInn?.trim() || null;
  const sameCompany = !!existing && companyInn !== null && companyInn === existing.companyInn;
  const data = {
    companyName,
    companyInn,
    username: input.username,
    passwordEnc: encryptSecret(password),
    lastError: null,
    lastAttemptAt: null,
    // Kirish boshqa korxonaniki bo'lsa eski natija ko'rsatilmasin
    ...(sameCompany ? {} : { snapshot: Prisma.DbNull, snapshotAt: null, contractCache: Prisma.DbNull }),
  };
  try {
    const row = existing
      ? await prisma.clientEcontractAccount.update({ where: { id: existing.id }, data, select: VIEW_SELECT })
      : await prisma.clientEcontractAccount.create({ data: { ...data, clientId }, select: VIEW_SELECT });
    return { ok: true, account: { ...row, lastError: errorCode(row.lastError) } };
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError) {
      if (e.code === 'P2002') return { ok: false, status: 409, error: "Bu korxona mijozga allaqachon qo'shilgan" };
      if (e.code === 'P2003' || e.code === 'P2025') return { ok: false, status: 404, error: 'Mijoz yoki korxona topilmadi' };
    }
    throw e;
  }
}

export async function deleteAccount(clientId: number, accountId: number): Promise<boolean> {
  return (await prisma.clientEcontractAccount.deleteMany({ where: { id: accountId, clientId } })).count > 0;
}

/** Kalit — hisob va shifrlangan parol: parol almashsa eski yig'ish yangisini to'sib qo'ymaydi */
const inflight = new Map<string, Promise<void>>();
const progressById = new Map<string, { done: number; total: number }>();
const flightKey = (account: { id: number; passwordEnc: string }) => `${account.id}:${account.passwordEnc}`;

const SAVE_EVERY = 5;

type AccountRow = { id: number; username: string; passwordEnc: string; contractCache: Prisma.JsonValue };

/**
 * E-Contract daqiqasiga atigi 12-15 ta shartnoma beradi, shuning uchun har shartnoma alohida eslab qolinadi:
 * yakunlanganlari so'ralmaydi, yaqinda olingani qayta olinmaydi, uzilgan yig'ish to'xtagan joyidan davom etadi.
 */
async function collect(account: AccountRow, maxAgeMs: number): Promise<void> {
  // Shart: yig'ish davomida kirish almashtirilgan bo'lsa natija yozilmaydi
  const own = { id: account.id, passwordEnc: account.passwordEnc };
  const attemptedAt = new Date();
  const known = contractCacheSchema.safeParse(account.contractCache);
  let cache: ContractCache = known.success ? known.data : {};
  try {
    const token = await loginEcontract({ username: account.username, password: decryptSecret(account.passwordEnc) }, { bulk: true });
    const listed = await listContracts(token, { bulk: true });
    const open = listed.filter((c) => !isSettled(c));
    cache = Object.fromEntries(open.flatMap((c) => (cache[c.idn] ? [[c.idn, cache[c.idn]]] : [])));
    const due = open
      .filter((c) => {
        const entry = cache[c.idn];
        return !entry || entry.status !== c.cntrStatus || attemptedAt.getTime() - entry.fetchedAt >= maxAgeMs;
      })
      .sort((a, b) => (cache[a.idn]?.fetchedAt ?? 0) - (cache[b.idn]?.fetchedAt ?? 0));
    const progress = { done: open.length - due.length, total: open.length };
    progressById.set(flightKey(account), progress);

    for (const [index, contract] of due.entries()) {
      cache[contract.idn] = { status: contract.cntrStatus, fetchedAt: Date.now(), raw: await getContract(token, contract.idn, { bulk: true }) };
      progress.done += 1;
      if ((index + 1) % SAVE_EVERY === 0) {
        const { count } = await prisma.clientEcontractAccount.updateMany({ where: own, data: { contractCache: cache } });
        // Hisob o'chirilgan yoki kirishi almashgan: umumiy chegarani behuda sarflamaymiz
        if (count === 0) return;
      }
    }
    // Faqat hammasi olingach: kamaytirilgan jami saqlanmasin
    const snapshot = buildSnapshot([...open.map((c) => cache[c.idn].raw), ...settledAsRaw(listed)]);
    await prisma.clientEcontractAccount.updateMany({
      where: own,
      data: { contractCache: cache, snapshot, snapshotAt: new Date(), lastError: null, lastAttemptAt: attemptedAt },
    });
  } catch (e) {
    logError(`Hisob ${account.id} yangilanmadi`, e);
    await prisma.clientEcontractAccount.updateMany({ where: own, data: { contractCache: cache, lastError: codeOf(e), lastAttemptAt: attemptedAt } });
  }
}

function startRefresh(account: AccountRow, maxAgeMs: number): void {
  const key = flightKey(account);
  if (inflight.has(key)) return;
  const work = collect(account, maxAgeMs)
    .catch((e: unknown) => logError(`Hisob ${account.id} natijasini saqlash`, e))
    .finally(() => {
      inflight.delete(key);
      progressById.delete(key);
    });
  inflight.set(key, work);
}

/** Oxirgi urinish yangi bo'lsa takrorlanmaydi: noto'g'ri parol bilan qayta-qayta kirilmasin, umumiy chegara tejalsin */
export function isRefreshDue(account: { lastAttemptAt: Date | null; lastError: string | null }, force: boolean, now: number): boolean {
  if (!account.lastAttemptAt) return true;
  const interval = force ? FORCE_INTERVAL_MS : account.lastError === 'UNAVAILABLE' ? RETRY_MS : FRESH_MS;
  return now - account.lastAttemptAt.getTime() >= interval;
}

/** Soatlik fon ishi: mijoz ochganda natija tayyor tursin (yig'ish daqiqalab davom etadi) */
export async function refreshDueAccounts(): Promise<void> {
  const accounts = await prisma.clientEcontractAccount.findMany({ orderBy: { id: 'asc' } });
  for (const account of accounts) if (isRefreshDue(account, false, Date.now())) startRefresh(account, FRESH_MS);
}

export async function getDebitorView(clientId: number, force: boolean): Promise<DebitorView | null> {
  const client = await prisma.client.findUnique({
    where: { id: clientId },
    select: { name: true, econtractAccounts: { orderBy: { id: 'asc' } } },
  });
  if (!client || client.econtractAccounts.length === 0) return null;

  const accounts = client.econtractAccounts.map((row): DebitorAccount => {
    if (isRefreshDue(row, force, Date.now())) startRefresh(row, force ? FORCE_INTERVAL_MS : FRESH_MS);
    const parsed = row.snapshot === null ? null : snapshotSchema.safeParse(row.snapshot);
    const contracts = parsed?.success ? parsed.data.contracts : null;
    return {
      id: row.id,
      companyName: row.companyName,
      companyInn: row.companyInn,
      error: errorCode(row.lastError),
      refreshing: inflight.has(flightKey(row)),
      progress: progressById.get(flightKey(row)) ?? null,
      fetchedAt: contracts ? row.snapshotAt : null,
      totals: totalsByCurrency(contracts ?? []),
      contracts,
    };
  });
  return {
    clientName: client.name,
    accounts,
    totals: totalsByCurrency(accounts.flatMap((a) => a.contracts ?? [])),
    complete: accounts.every((a) => a.contracts !== null && a.error === null),
    refreshing: accounts.some((a) => a.refreshing),
  };
}

const detailCache = new Map<string, { detail: ContractDetail; expiresAt: number }>();

export async function getContractDetail(clientId: number, accountId: number, idn: string): Promise<DetailResult> {
  const account = await prisma.clientEcontractAccount.findFirst({ where: { id: accountId, clientId } });
  const parsed = snapshotSchema.safeParse(account?.snapshot);
  // IDN faqat shu hisobning saqlangan natijasidan: begona shartnoma so'ralmaydi
  const contract = parsed.success ? parsed.data.contracts.find((c) => c.idn === idn) : undefined;
  if (!account || !contract) return { ok: false, status: 404, error: 'Shartnoma topilmadi' };

  // Natija yangilansa tafsilot ham qayta olinadi — aks holda ikkalasi bir-biriga mos kelmaydi
  const key = `${account.id}:${idn}:${account.snapshotAt?.getTime() ?? 0}`;
  const cached = detailCache.get(key);
  if (cached && cached.expiresAt > Date.now()) return { ok: true, detail: cached.detail };
  try {
    const token = await loginEcontract({ username: account.username, password: decryptSecret(account.passwordEnc) });
    const detail = buildContractDetail(await getJournal(token, idn), contract.currencies);
    if (detailCache.size >= DETAIL_CACHE_MAX) detailCache.clear();
    detailCache.set(key, { detail, expiresAt: Date.now() + DETAIL_CACHE_MS });
    return { ok: true, detail };
  } catch (e) {
    logError(`Hisob ${account.id} jurnali`, e);
    return { ok: false, status: 502, error: failureText(e) };
  }
}
