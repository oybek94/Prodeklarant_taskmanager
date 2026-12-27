import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { writeFileSync } from 'node:fs';

// Yuk boti butun oqimi: haqiqiy kutubxona + haqiqiy handlerlar, faqat tarmoq va baza servislari soxta.
const mocks = vi.hoisted(() => ({
  linkGroupByCode: vi.fn(),
  migrateBotGroupChatId: vi.fn(),
  bindDriverByCode: vi.fn(),
  recordDriverLocation: vi.fn(),
  answerDriverFinish: vi.fn(),
  completeDraft: vi.fn(),
  loadTaskFiles: vi.fn(),
}));

vi.mock('node-cron', () => ({ default: { schedule: vi.fn() } }));
vi.mock('../prisma', () => ({ prisma: {} }));
vi.mock('../services/econtract.service', () => ({ hasAccounts: async () => true, refreshDueAccounts: async () => undefined }));
vi.mock('../services/client-cargo-bot-link.service', () => ({ linkGroupByCode: mocks.linkGroupByCode, migrateBotGroupChatId: mocks.migrateBotGroupChatId }));
vi.mock('../services/client-cargo-bot-commands', async (original) => ({
  ...(await original<typeof import('../services/client-cargo-bot-commands')>()),
  syncAllDebitorMenus: async () => undefined,
  syncGroupMenu: async () => undefined,
}));
vi.mock('../services/client-cargo-draft.service', () => ({
  listOpenDrafts: async () => [],
  completeDraft: mocks.completeDraft,
  cancelDraft: async () => ({ ok: false, error: 'Bekor qilib bo‘lmadi' }),
  getDraft: async () => ({ status: 'OPEN', complete: true, taskId: null, data: { header: {} } }),
}));
vi.mock('../services/client-cargo-invoice-pdf.service', () => ({ sendCargoInvoicePdf: async () => ({ ok: true }) }));
vi.mock('../services/client-cargo-archive.service', async (original) => ({
  ...(await original<typeof import('../services/client-cargo-archive.service')>()),
  getClientIdByGroup: async (chatId: string) => (chatId === '-100' ? 7 : null),
  getArchivePage: async (_clientId: number, page: number) => ({ items: [{ taskId: 5, invoiceNumber: '12', vehicleNumber: '01A' }], page, totalPages: 3, total: 21 }),
  getOwnedArchiveTask: async () => ({ id: 5 }),
  loadTaskFiles: mocks.loadTaskFiles,
}));
vi.mock('../services/cargo-tracking.service', () => ({
  announceDriverConnected: async () => undefined,
  answerDriverFinish: mocks.answerDriverFinish,
  bindDriverByCode: mocks.bindDriverByCode,
  buildWhereReply: async () => ({ ok: true, text: 'Фура в пути', location: { lat: 41.1, lng: 69.2 } }),
  getDriverArchiveItem: async () => ({}),
  getDriverCardText: async () => 'Bojxona: Chuqursoy',
  getDriverTracking: async () => ({ taskId: 5 }),
  issueDriverCode: async () => ({ ok: true, code: 'K7M2QX', reused: false }),
  listActiveFuras: async () => [{ trackingId: 9, invoiceNumber: '12', vehicleNumber: '01A' }],
  listClientRecentTasks: async () => [{ taskId: 5, hasCode: false, title: 'T', invoiceNumber: '12', vehicleNumber: '01A', createdAt: new Date(0) }],
  matchDraftToRecentTask: async () => null,
  recordDriverLocation: mocks.recordDriverLocation,
  runHourlyTrackingJob: async () => undefined,
}));

import { initClientCargoBot } from '../services/client-cargo-bot.service';
import { createFakeTelegram } from './helpers/fake-telegram';

const GROUP = -100;
const DRIVER = 42;
const from = { id: DRIVER, is_bot: false, first_name: 'Ali' };
const telegram = createFakeTelegram('pd_client_bot');

const text = (chatId: number, value: string) => ({ message: { message_id: 1, date: 1, from, chat: { id: chatId, type: chatId < 0 ? 'supergroup' : 'private' }, text: value } });
const press = (chatId: number, data: string) => ({
  callback_query: { id: 'cb', from, chat_instance: 'c', data, message: { message_id: 3, date: 1, chat: { id: chatId, type: chatId < 0 ? 'supergroup' : 'private' } } },
});

/** Update'ni yuboradi va bot javoban qilgan so'rovlarni (metod, maydonlar) qaytaradi */
async function deliver(update: Record<string, unknown>) {
  const before = telegram.calls().length;
  await telegram.push([update]);
  await new Promise((resolve) => setTimeout(resolve, 60));
  return telegram.calls().slice(before);
}
const methods = (calls: { method: string }[]) => calls.map((call) => call.method);

beforeAll(async () => {
  vi.stubGlobal('fetch', telegram.fetch);
  vi.stubEnv('CLIENT_BOT_ENABLED', 'true');
  vi.stubEnv('CLIENT_BOT_TOKEN', '2:test');
  vi.stubEnv('CLIENT_BOT_MINIAPP_LINK', 'https://t.me/pd_client_bot/cargo');
  mocks.linkGroupByCode.mockResolvedValue({ ok: true, clientName: 'Mijoz', previousChatId: null });
  mocks.bindDriverByCode.mockResolvedValue({ ok: true, taskId: 5 });
  mocks.recordDriverLocation.mockResolvedValue({ ok: true, firstFix: false, trackingId: 9 });
  mocks.answerDriverFinish.mockResolvedValue({ ok: true, finished: true });
  mocks.completeDraft.mockResolvedValue({ ok: true });
  mocks.loadTaskFiles.mockResolvedValue({
    label: 'Инвойс 12',
    documentCount: 2,
    skipped: [],
    files: [
      { name: 'Инвойс №1.pdf', buffer: Buffer.from('bir') },
      { name: 'CMR.pdf', buffer: Buffer.from('ikki') },
    ],
  });
  initClientCargoBot();
  await new Promise((resolve) => setTimeout(resolve, 60));
});

afterAll(async () => {
  // Eski va yangi kutubxona so'rovlarini solishtirish uchun (qo'lda): BOT_FLOW_DUMP=fayl
  if (process.env.BOT_FLOW_DUMP) writeFileSync(process.env.BOT_FLOW_DUMP, JSON.stringify(telegram.calls(), null, 1));
  const runtime = await import('../services/telegram-bot-runtime').catch(() => null);
  await runtime?.stopAllBotPolling();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('yuk boti oqimi', () => {
  it('ishga tushganda buyruqlar menyusini yuboradi', () => {
    const menus = telegram.sent('setMyCommands');
    expect(menus).toHaveLength(2);
    expect(menus.map((menu) => menu.scope)).toContain('{"type":"all_private_chats"}');
  });

  it.each(['/start', '/menu', '/menu@pd_client_bot', '/yangi', '/debitor', '/arxiv', '/kod'])('guruhda %s bitta javob beradi', async (command) => {
    const calls = await deliver(text(GROUP, command));
    expect(methods(calls)).toEqual(['sendMessage']);
    expect(calls[0].fields.reply_markup).toBeTruthy();
  });

  it('/ulash KOD guruhni ulaydi va menyuni chiqaradi', async () => {
    expect(methods(await deliver(text(GROUP, '/ulash ABC123')))).toEqual(['sendMessage', 'sendMessage']);
    expect(mocks.linkGroupByCode).toHaveBeenCalledWith('ABC123', String(GROUP));
  });

  it('/fura matn va joylashuvni yuboradi', async () => {
    const calls = await deliver(text(GROUP, '/fura'));
    expect(methods(calls)).toEqual(['sendMessage', 'sendLocation']);
    expect(calls[1].fields).toMatchObject({ latitude: '41.1', longitude: '69.2' });
  });

  it('arxiv: sahifalash va hujjatlar albomi', async () => {
    expect(methods(await deliver(press(GROUP, 'arx:p:1')))).toEqual(['answerCallbackQuery', 'editMessageText']);
    const calls = await deliver(press(GROUP, 'arx:t:5'));
    expect(methods(calls)).toEqual(['answerCallbackQuery', 'sendMediaGroup']);
    const media = JSON.parse(calls[1].fields.media) as { type: string; media: string; caption?: string }[];
    expect(media.map((item) => item.type)).toEqual(['document', 'document']);
    expect(media.map((item) => item.caption)).toEqual(['Инвойс 12', undefined]);
    expect(media.map((item) => calls[1].fields[item.media.replace('attach://', '')])).toEqual(['Инвойс №1.pdf', 'CMR.pdf']);
  });

  it('bitta hujjat oddiy fayl sifatida ketadi', async () => {
    mocks.loadTaskFiles.mockResolvedValueOnce({ label: 'L', documentCount: 1, skipped: [], files: [{ name: 'ТТН.pdf', buffer: Buffer.from('x') }] });
    const calls = await deliver(press(GROUP, 'arx:t:5'));
    expect(calls[1]).toMatchObject({ method: 'sendDocument', fields: { document: 'ТТН.pdf', caption: 'L' } });
  });

  it('ariza tugmalari: yakunlash va bekor qilishni tasdiqlash', async () => {
    const [done] = await deliver(press(GROUP, 'cargo:done:3'));
    expect(done).toMatchObject({ method: 'answerCallbackQuery', fields: { text: '✅ Yakunlandi' } });
    expect(methods(await deliver(press(GROUP, 'cargo:cancel:3')))).toEqual(['answerCallbackQuery', 'editMessageReplyMarkup']);
    expect(methods(await deliver(press(GROUP, 'cargo:cancel-no:3')))).toEqual(['answerCallbackQuery', 'editMessageReplyMarkup']);
    const [rejected] = await deliver(press(GROUP, 'cargo:cancel-yes:3'));
    expect(rejected.fields).toMatchObject({ show_alert: 'true' });
  });

  it('haydovchi yukni yakunlaydi', async () => {
    expect(methods(await deliver(press(DRIVER, 'drv:fy:9')))).toEqual(['answerCallbackQuery', 'editMessageReplyMarkup', 'sendMessage']);
  });

  it('kuzatuv tugmalari', async () => {
    expect(methods(await deliver(press(GROUP, 'trk:w:9')))).toEqual(['answerCallbackQuery', 'sendMessage', 'sendLocation']);
    expect(methods(await deliver(press(GROUP, 'trk:k:5'))).filter((method) => method !== 'getMe')).toEqual(['answerCallbackQuery', 'sendMessage']);
  });

  it('haydovchi: kod (matn yoki /start KOD), yuk, hujjat', async () => {
    for (const value of ['K7M2QX', '/start K7M2QX']) {
      expect(methods(await deliver(text(DRIVER, value)))).toEqual(['sendMessage', 'sendMessage']);
    }
    expect(mocks.bindDriverByCode).toHaveBeenCalledTimes(2);
    expect(methods(await deliver(text(DRIVER, 'salom')))).toEqual(['sendMessage']);
    expect(methods(await deliver(text(DRIVER, '/yuk')))).toEqual(['sendMessage']);
    expect(methods(await deliver(text(DRIVER, '/hujjat')))).toEqual(['sendMediaGroup']);
    expect(methods(await deliver(press(DRIVER, 'drv:info')))).toEqual(['answerCallbackQuery', 'sendMessage']);
  });

  it('joylashuv: birinchisiga javob beradi, jonli yangilanishga jim turadi', async () => {
    const base = { message_id: 8, date: 5, from, chat: { id: DRIVER, type: 'private' }, location: { latitude: 41, longitude: 69, live_period: 3600 } };
    expect(methods(await deliver({ message: base }))).toEqual(['sendMessage']);
    expect(await deliver({ edited_message: { ...base, edit_date: 6 } })).toEqual([]);
    expect(mocks.recordDriverLocation).toHaveBeenCalledTimes(2);
    expect(mocks.recordDriverLocation).toHaveBeenLastCalledWith(expect.objectContaining({ lat: 41, lng: 69, livePeriod: 3600 }));
  });

  it("guruh superguruhga o'tganda bog'lanish yangilanadi", async () => {
    await deliver({ message: { message_id: 9, date: 1, chat: { id: -5, type: 'group' }, migrate_to_chat_id: -100 } });
    expect(mocks.migrateBotGroupChatId).toHaveBeenCalledWith('-5', '-100');
  });
});
