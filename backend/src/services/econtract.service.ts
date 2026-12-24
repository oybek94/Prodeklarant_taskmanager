import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../prisma';
import { decryptSecret, encryptSecret, isSecretBoxReady } from '../utils/secret-box';
import { EcontractError, type EcontractErrorCode, getContract, getFirstContract, getJournal, listContractIdns, loginEcontract } from './econtract-api';
import { buildContractDetail, buildSnapshot, snapshotSchema, totalsByCurrency, type ContractDetail, type Debt, type EcontractSnapshot } from './econtract-debt';

// Mijozning E-Contract kirishlari va debitor qarz natijasi. Natija fonda yig'iladi va jadvalda saqlanadi:
// shartnomasi ko'p korxonada yig'ish daqiqalab ketishi mumkin, sahifa esa darhol ochilishi kerak.

const FRESH_MS = 10 * 60 * 1000;
const FORCE_INTERVAL_MS = 60 * 1000;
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
    return { ok: false, status: 502, error: "E-Contract hozir javob bermayapti. Keyinroq urinib ko'ring." };
  }

  const companyName = input.companyName || first?.contractorUzName?.trim() || existing?.companyName;
  if (!companyName) return { ok: false, status: 400, error: "Bu korxonada hali shartnoma yo'q. Korxona nomini qo'lda yozing." };
  const data = {
    companyName,
    companyInn: first?.contractorUzInn?.trim() || null,
    username: input.username,
    passwordEnc: encryptSecret(password),
    // Kirish boshqa korxonaniki bo'lishi mumkin — eski natija ko'rsatilmasin
    snapshot: Prisma.DbNull,
    snapshotAt: null,
    lastError: null,
    lastAttemptAt: null,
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

const COLLECT_PARALLEL = 3;

/** Bir vaqtda ko'pi bilan `limit` ta; tartib saqlanadi, birinchi xatoda rad etiladi */
async function mapLimited<T, R>(items: T[], limit: number, work: (item: T) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await work(items[index]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

async function collect(account: { id: number; username: string; passwordEnc: string }): Promise<void> {
  // Shart: yig'ish davomida kirish almashtirilgan bo'lsa natija yozilmaydi
  const own = { id: account.id, passwordEnc: account.passwordEnc };
  const attemptedAt = new Date();
  try {
    const token = await loginEcontract({ username: account.username, password: decryptSecret(account.passwordEnc) }, { bulk: true });
    const idns = await listContractIdns(token, { bulk: true });
    const progress = { done: 0, total: idns.length };
    progressById.set(flightKey(account), progress);
    let failed = false;
    const load = async (idn: string) => {
      // Bittasi yiqilgan bo'lsa qolganlarini so'rash umumiy chegarani behuda sarflaydi
      if (failed) throw new EcontractError('UNAVAILABLE', "Yig'ish to'xtatildi");
      try {
        const contract = await getContract(token, idn, { bulk: true });
        progress.done += 1;
        return contract;
      } catch (e) {
        failed = true;
        throw e;
      }
    };
    // Bittasi o'qilmasa hammasi bekor: kamaytirilgan jami saqlanmasin
    const snapshot = buildSnapshot(await mapLimited(idns, COLLECT_PARALLEL, load));
    await prisma.clientEcontractAccount.updateMany({ where: own, data: { snapshot, snapshotAt: new Date(), lastError: null, lastAttemptAt: attemptedAt } });
  } catch (e) {
    logError(`Hisob ${account.id} yangilanmadi`, e);
    await prisma.clientEcontractAccount.updateMany({ where: own, data: { lastError: codeOf(e), lastAttemptAt: attemptedAt } });
  }
}

function startRefresh(account: { id: number; username: string; passwordEnc: string }): void {
  const key = flightKey(account);
  if (inflight.has(key)) return;
  const work = collect(account)
    .catch((e: unknown) => logError(`Hisob ${account.id} natijasini saqlash`, e))
    .finally(() => {
      inflight.delete(key);
      progressById.delete(key);
    });
  inflight.set(key, work);
}

/** Oxirgi urinish (xatosi ham) yangi bo'lsa takrorlanmaydi: noto'g'ri parol bilan qayta-qayta kirilmasin */
export function isRefreshDue(lastAttemptAt: Date | null, force: boolean, now: number): boolean {
  if (!lastAttemptAt) return true;
  return now - lastAttemptAt.getTime() >= (force ? FORCE_INTERVAL_MS : FRESH_MS);
}

export async function getDebitorView(clientId: number, force: boolean): Promise<DebitorView | null> {
  const client = await prisma.client.findUnique({
    where: { id: clientId },
    select: { name: true, econtractAccounts: { orderBy: { id: 'asc' } } },
  });
  if (!client || client.econtractAccounts.length === 0) return null;

  const accounts = client.econtractAccounts.map((row): DebitorAccount => {
    if (isRefreshDue(row.lastAttemptAt, force, Date.now())) startRefresh(row);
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
    return { ok: false, status: 502, error: "E-Contract hozir javob bermayapti. Keyinroq urinib ko'ring." };
  }
}
