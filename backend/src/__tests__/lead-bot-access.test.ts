import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ userFindMany: vi.fn(), leadFindMany: vi.fn(), leadFindUnique: vi.fn() }));

vi.mock('../prisma', () => ({
  prisma: {
    user: { findMany: state.userFindMany },
    lead: { findMany: state.leadFindMany, findUnique: state.leadFindUnique },
  },
}));

import { initLeadReminderBot } from '../services/lead-reminder-bot.service';
import { stopAllBotPolling } from '../services/telegram-bot-runtime';
import { createFakeTelegram } from './helpers/fake-telegram';

// Haqiqiy kutubxona, haqiqiy polling: faqat tarmoq (fetch) soxta.
const telegram = createFakeTelegram('pd_lead_bot');

const GROUP_ID = -1002223334445;
const SELLER_CHAT_ID = 888;
const EXTRA_CHAT_ID = 1000;
const STRANGER_ID = 555;

const command = (chatId: number, text: string) => ({
  message: { message_id: 1, date: 0, chat: { id: chatId, type: 'private' }, text },
});

/** Update'ni yuboradi va unga kelgan javoblarni qaytaradi */
async function deliver(update: Record<string, unknown>) {
  const before = telegram.sent('sendMessage').length;
  await telegram.push([update]);
  await new Promise((resolve) => setTimeout(resolve, 60));
  return telegram.sent('sendMessage').slice(before);
}

beforeAll(() => {
  vi.stubGlobal('fetch', telegram.fetch);
  vi.stubEnv('TELEGRAM_BOT_TOKEN', '1:test');
  vi.stubEnv('TELEGRAM_GROUP_CHAT_ID', String(GROUP_ID));
  vi.stubEnv('LEAD_BOT_POLLING', 'true');
  vi.stubEnv('LEAD_BOT_ALLOWED_CHAT_IDS', `999, ${EXTRA_CHAT_ID}`);
  state.userFindMany.mockResolvedValue([{ telegramChatId: String(SELLER_CHAT_ID) }]);
  state.leadFindMany.mockResolvedValue([]);
  initLeadReminderBot();
});

afterAll(async () => {
  await stopAllBotPolling();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('lid eslatma boti — faqat ruxsat etilgan chatlar', () => {
  it("begona foydalanuvchining /bugun buyrug'iga javob berilmaydi, lidlar o'qilmaydi", async () => {
    expect(await deliver(command(STRANGER_ID, '/bugun'))).toHaveLength(0);
    expect(state.leadFindMany).not.toHaveBeenCalled();
  });

  it('begona foydalanuvchi lid tugmasini bosa olmaydi', async () => {
    await deliver({
      callback_query: {
        id: 'cb',
        from: { id: STRANGER_ID, is_bot: false, first_name: 'X' },
        chat_instance: 'ci',
        data: 'lead_done:12',
        message: { message_id: 2, date: 0, chat: { id: STRANGER_ID, type: 'private' } },
      },
    });
    expect(state.leadFindUnique).not.toHaveBeenCalled();
    expect(telegram.sent('answerCallbackQuery')).toHaveLength(0);
  });

  it("/myid begonaga ham javob beradi (xodim o'z chat ID sini bilib olishi uchun)", async () => {
    const [reply] = await deliver(command(STRANGER_ID, '/myid'));
    expect(reply).toMatchObject({ chat_id: String(STRANGER_ID), parse_mode: 'HTML' });
    expect(reply.text).toContain(String(STRANGER_ID));
  });

  it.each([
    ['guruh', GROUP_ID],
    ['Telegram ID si kiritilgan faol xodim', SELLER_CHAT_ID],
    ["LEAD_BOT_ALLOWED_CHAT_IDS dagi qo'shimcha chat", EXTRA_CHAT_ID],
  ])('%s /bugun ga javob oladi', async (_name, chatId) => {
    const replies = await deliver(command(chatId, '/bugun'));
    expect(replies).toHaveLength(1);
    expect(replies[0]).toMatchObject({ chat_id: String(chatId) });
    expect(state.userFindMany).toHaveBeenCalledWith({
      where: { active: true, telegramChatId: { not: null } },
      select: { telegramChatId: true },
    });
  });
});
