import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Bot } from 'node-telegram-bot-api';
import { startBotPolling, stopAllBotPolling } from '../services/telegram-bot-runtime';
import { createFakeTelegram } from './helpers/fake-telegram';

const message = (chatId: number, text: string) => ({ message: { message_id: 1, date: 0, chat: { id: chatId, type: 'group' }, text } });

const setup = () => {
  const telegram = createFakeTelegram();
  const bot = new Bot('1:maxfiy-token', { fetch: telegram.fetch, retryBackoffMs: 1 });
  const start = () => startBotPolling(bot, { name: 'TestBot', allowedUpdates: ['message'], restartDelayMs: 5 });
  return { telegram, bot, start };
};

let errorLog: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  errorLog = vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

afterEach(async () => {
  await stopAllBotPolling();
  vi.restoreAllMocks();
});

describe('startBotPolling', () => {
  it("bitta chatdagi uzoq ish boshqa chatlarni to'xtatib turmaydi", async () => {
    const { telegram, bot, start } = setup();
    let release = () => {};
    const seen: number[] = [];
    bot.on('message', async (ctx) => {
      if (ctx.chatId === 1) await new Promise<void>((resolve) => (release = resolve));
      seen.push(ctx.chatId ?? 0);
    });
    start();
    await telegram.push([message(1, 'katta hujjat'), message(2, 'salom')]);
    await vi.waitFor(() => expect(seen).toEqual([2]));
    release();
    await vi.waitFor(() => expect(seen).toEqual([2, 1]));
  });

  it("kutubxona so'rovni to'xtatadigan xatodan (401, buzuq javob) keyin ham tiklanadi", async () => {
    const { telegram, bot, start } = setup();
    const seen: string[] = [];
    bot.on('message', async (ctx) => {
      seen.push(ctx.message?.text ?? '');
    });
    telegram.failNextPoll(() => new Response(JSON.stringify({ ok: false, error_code: 401, description: 'Unauthorized' }), { status: 401 }));
    telegram.failNextPoll(() => new Response('<html>'));
    start();
    await telegram.push([message(1, 'tirik')]);
    await vi.waitFor(() => expect(seen).toEqual(['tirik']));
    expect(errorLog).toHaveBeenCalledTimes(2);
    expect(JSON.stringify(errorLog.mock.calls)).not.toContain('maxfiy-token');
  });

  it("ishga tushishda aloqa bo'lmasa keyin o'zi ulanadi", async () => {
    const telegram = createFakeTelegram();
    let online = false;
    const bot = new Bot('1:t', {
      fetch: async (input, init) => {
        if (!online) throw new TypeError('fetch failed');
        return telegram.fetch(input, init);
      },
      retryBackoffMs: 1,
    });
    const seen: number[] = [];
    bot.on('message', async (ctx) => {
      seen.push(ctx.chatId ?? 0);
    });
    startBotPolling(bot, { name: 'TestBot', allowedUpdates: ['message'], restartDelayMs: 5 });
    await vi.waitFor(() => expect(errorLog).toHaveBeenCalled());
    online = true;
    await telegram.push([message(7, 'x')]);
    await vi.waitFor(() => expect(seen).toEqual([7]));
  });

  it("handler xatosi so'rovni to'xtatmaydi, qayta boshlanganda update takrorlanmaydi", async () => {
    const { telegram, bot, start } = setup();
    const seen: string[] = [];
    bot.on('message', async (ctx) => {
      seen.push(ctx.message?.text ?? '');
      if (ctx.message?.text === 'a') throw new Error('handler yiqildi');
    });
    start();
    await telegram.push([message(1, 'a')]);
    await vi.waitFor(() => expect(seen).toEqual(['a']));
    telegram.failNextPoll(() => new Response('<html>'));
    await telegram.push([message(1, 'b')]);
    await vi.waitFor(() => expect(seen).toEqual(['a', 'b']));
    const offsets = telegram.sent('getUpdates').map((fields) => fields.offset);
    expect(offsets.slice(offsets.indexOf('101'))).not.toContain(undefined);
  });

  it("to'xtashda boshlangan ish tugashini kutadi va Telegramga tasdiq yuboradi", async () => {
    const { telegram, bot, start } = setup();
    let finished = false;
    let started = false;
    bot.on('message', async () => {
      started = true;
      await new Promise((resolve) => setTimeout(resolve, 40));
      finished = true;
    });
    const polling = start();
    await telegram.push([message(1, 'x')]);
    await vi.waitFor(() => expect(started).toBe(true));
    await polling.stop();
    expect(finished).toBe(true);
    expect(telegram.sent('getUpdates').some((fields) => fields.offset === '101')).toBe(true);
  });
});
