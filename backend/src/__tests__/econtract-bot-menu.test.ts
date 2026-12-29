import { beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({ findUnique: vi.fn(), findMany: vi.fn(), hasAccounts: vi.fn(), callTelegram: vi.fn() }));
vi.mock('../prisma', () => ({ prisma: { client: { findUnique: m.findUnique, findMany: m.findMany } } }));
vi.mock('../services/econtract.service', () => ({ hasAccounts: m.hasAccounts }));
vi.mock('../services/telegram-bot-api', () => ({ callTelegram: m.callTelegram }));

import { syncAllDebitorMenus, syncGroupMenu } from '../services/client-cargo-bot-commands';
import { parseLaunchParam } from '../services/client-cargo-draft';
import { stripSecretsReplacer } from '../utils/json-secrets';

describe('/debitor menyusi', () => {
  beforeEach(() => {
    Object.values(m).forEach((fn) => fn.mockReset());
    process.env.CLIENT_BOT_TOKEN = 'T';
    m.findUnique.mockResolvedValue({ id: 1 });
    m.callTelegram.mockResolvedValue({ ok: true, result: true });
  });

  it("kirish bor guruhda to'liq ro'yxat + debitor qo'yiladi", async () => {
    m.hasAccounts.mockResolvedValue(true);
    await syncGroupMenu('-1001');
    const [, method, body] = m.callTelegram.mock.calls[0] as [string, string, { commands: Array<{ command: string }>; scope: unknown }];
    expect(method).toBe('setMyCommands');
    expect(body.scope).toEqual({ type: 'chat', chat_id: '-1001' });
    expect(body.commands.map((c) => c.command)).toEqual(['yangi', 'arxiv', 'kod', 'fura', 'oferta', 'menu', 'ulash', 'debitor']);
  });

  it("kirish yo'q yoki guruh ulanmagan bo'lsa guruhning o'z ro'yxati olib tashlanadi", async () => {
    m.hasAccounts.mockResolvedValue(false);
    await syncGroupMenu('-1001');
    m.findUnique.mockResolvedValue(null);
    await syncGroupMenu('-1002');
    expect(m.callTelegram.mock.calls.map((c) => c[1])).toEqual(['deleteMyCommands', 'deleteMyCommands']);
  });

  it("Telegram ulanishi uzilsa qayta uriniladi", async () => {
    m.hasAccounts.mockResolvedValue(true);
    m.callTelegram.mockResolvedValueOnce({ ok: false, description: 'TypeError' });
    await syncGroupMenu('-1001', [0, 0]);
    expect(m.callTelegram).toHaveBeenCalledTimes(2);
  });

  it('Telegram yoki baza xatosi tashqariga chiqmaydi', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    m.findUnique.mockRejectedValue(new Error('db'));
    await expect(syncGroupMenu('-1001')).resolves.toBeUndefined();
  });

  it('ishga tushganda faqat kirishi bor guruhlar yangilanadi', async () => {
    m.findMany.mockResolvedValue([{ botGroupChatId: '-1001' }]);
    m.hasAccounts.mockResolvedValue(true);
    await syncAllDebitorMenus();
    expect(m.callTelegram).toHaveBeenCalledTimes(1);
  });

  it("havola belgisi o'qiladi, shifrlangan parol javobga chiqmaydi", () => {
    expect(parseLaunchParam('-1001234567890_debitor')).toEqual({ chatId: '-1001234567890', draft: null, view: 'debitor' });
    expect(JSON.stringify({ passwordEnc: 'v1:x', id: 1 }, stripSecretsReplacer)).toBe('{"id":1}');
  });
});
