// Testlar uchun soxta Telegram serveri: `fetch` o'rniga qo'yiladi, haqiqiy tarmoqqa chiqmaydi.

type Fields = Record<string, string>;

export function createFakeTelegram(username = 'test_bot') {
  const requests: { method: string; fields: Fields }[] = [];
  const queue: Record<string, unknown>[][] = [];
  const failures: (() => Response)[] = [];
  let updateId = 100;
  let wake: (() => void) | null = null;

  const ok = (result: unknown) => new Response(JSON.stringify({ ok: true, result }));

  const readFields = async (init?: RequestInit): Promise<Fields> => {
    const request = new Request('http://telegram.test', { ...init, signal: null });
    const type = request.headers.get('content-type') ?? '';
    if (type.includes('json')) {
      const json = (await request.json()) as Record<string, unknown>;
      return Object.fromEntries(Object.entries(json).map(([key, value]) => [key, typeof value === 'string' ? value : JSON.stringify(value)]));
    }
    if (!type) return {};
    const form = await request.formData();
    return Object.fromEntries([...form].map(([key, value]) => [key, typeof value === 'string' ? value : value.name]));
  };

  const fakeFetch: typeof fetch = async (input, init) => {
    const method = String(input).split('/').pop() ?? '';
    requests.push({ method, fields: await readFields(init) });
    if (method === 'getMe') return ok({ id: 1, is_bot: true, first_name: 'Test', username });
    if (method !== 'getUpdates') return ok({ message_id: 1 });
    const failure = failures.shift();
    if (failure) return failure();
    if (queue.length === 0) {
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, 20);
        wake = () => {
          clearTimeout(timer);
          resolve();
        };
      });
    }
    if (init?.signal?.aborted) throw new DOMException('aborted', 'AbortError');
    return ok(queue.shift() ?? []);
  };

  return {
    fetch: fakeFetch,
    /** Bitta javobda beriladigan update'lar */
    push: async (updates: Record<string, unknown>[]) => {
      queue.push(updates.map((update) => ({ update_id: updateId++, ...update })));
      wake?.();
    },
    failNextPoll: (response: () => Response) => failures.push(response),
    calls: () => [...requests].filter((request) => request.method !== 'getUpdates'),
    sent: (method: string): Fields[] => requests.filter((request) => request.method === method).map((request) => request.fields),
  };
}
