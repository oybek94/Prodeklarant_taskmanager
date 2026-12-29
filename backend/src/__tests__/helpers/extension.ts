import { readFileSync } from 'fs';
import path from 'path';
import vm from 'vm';
import { vi } from 'vitest';

// Kengaytma fayllari yig'ilmaydi va import qilinmaydi — haqiqiy fayl soxta brauzer muhitida ishga tushiriladi
export const source = (name: string): string => readFileSync(path.join(__dirname, '../../../../singlewindow-extension', name), 'utf8');

export const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

/** Haqiqiy chrome.storage kabi: nusxa beradi va obyekt kalitlarini alifbo tartibida qaytaradi */
const stored = (value: unknown): unknown =>
  value === undefined
    ? undefined
    : JSON.parse(
        JSON.stringify(value, (_key, v: unknown) =>
          v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v,
        ),
      );

export interface Site<Entry> {
  storage: Record<string, Entry>;
  local: Record<string, string | null>;
  /** URL → javob; son bo'lsa shu HTTP xatosi, 'offline' — tarmoq uzilgani; ro'yxatda yo'qi 401 */
  responses: Record<string, unknown>;
  requests: Array<{ url: string; auth: string }>;
  ticks: Array<() => void>;
}

export const newSite = <Entry>(): Site<Entry> => ({ storage: {}, local: {}, responses: {}, requests: [], ticks: [] });

export async function openSite<Entry>(site: Site<Entry>, files: string[]): Promise<void> {
  vm.runInNewContext(files.map(source).join('\n'), {
    console: { warn: vi.fn() },
    Date, JSON, Promise, URLSearchParams,
    setInterval: (fn: () => void) => site.ticks.push(fn),
    clearInterval: vi.fn(),
    document: { addEventListener: vi.fn(), removeEventListener: vi.fn() },
    localStorage: { getItem: (key: string) => site.local[key] ?? null },
    fetch: async (rawUrl: string, init: { headers: { Authorization: string } }) => {
      const url = decodeURIComponent(rawUrl);
      site.requests.push({ url, auth: init.headers.Authorization });
      const body = url in site.responses ? site.responses[url] : 401;
      if (body === 'offline') throw new TypeError('Failed to fetch');
      return typeof body === 'number' ? { ok: false, status: body } : { ok: true, status: 200, json: async () => body };
    },
    chrome: {
      runtime: { id: 'ext' },
      storage: { local: { get: async (key: string) => ({ [key]: stored(site.storage[key]) }), set: async (values: Record<string, Entry>) => { Object.assign(site.storage, stored(values)); } } },
    },
  });
  await settle();
}
