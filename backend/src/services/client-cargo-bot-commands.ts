import type { ReplyKeyboardMarkup } from 'node-telegram-bot-api';
import { prisma } from '../prisma';
import { callTelegram } from './telegram-bot-api';
import { hasAccounts } from './econtract.service';

// Bot menyusi. Umumiy ro'yxat hamma guruhga; E-Contract kirishi bor mijozning guruhida /debitor ham chiqadi.
// Telegram'da guruhning o'z ro'yxati umumiysini to'liq almashtiradi, shuning uchun u ham to'liq beriladi.

export interface BotCommand {
  command: string;
  description: string;
}

export const GROUP_COMMANDS: BotCommand[] = [
  { command: 'yangi', description: "Yuk ma'lumotini kiritish formasini ochish" },
  { command: 'arxiv', description: "Yakunlangan yuklar hujjatlarini olish" },
  { command: 'kod', description: 'Haydovchi uchun kod olish' },
  { command: 'fura', description: 'Fura qayerdaligini bilish' },
  { command: 'oferta', description: "Karantin va ekspertiza qoldig'ini ko'rish" },
  { command: 'menu', description: 'Tugmali menyuni chiqarish' },
  { command: 'ulash', description: 'Guruhni mijozga ulash (KOD bilan)' },
];

export const DEBITOR_COMMAND: BotCommand = { command: 'debitor', description: "Shartnomalar bo'yicha debitor qarzdorlik" };

// Yozish maydonidagi tugmalar menyusi (4 kvadratchali belgi). Tugma bosilganda guruhga uning matni yuboriladi,
// shuning uchun har bir handler buyruqning o'zini ham, tugma matnini ham taniydi (commandPattern).
export const MENU_LABELS = {
  yangi: '📝 Yangi yuk',
  arxiv: '📁 Arxiv',
  kod: '🔑 Haydovchi kodi',
  fura: '🚚 Fura qayerda',
  oferta: "💰 Oferta qoldig'i",
  debitor: '📊 Debitor qarzdorlik',
} as const;

export type MenuCommand = keyof typeof MENU_LABELS;

/** Buyruq (/yangi, /yangi@bot) yoki menyudagi tugma matni */
export function commandPattern(command: MenuCommand): RegExp {
  return new RegExp(`^(?:/${command}(?:@\\w+)?|${MENU_LABELS[command]})\\s*$`, 'u');
}

/** one_time_keyboard: tugma bosilgach menyu yig'iladi, belgisi yozish maydonida qoladi */
export function buildMenuKeyboard(withDebitor: boolean): ReplyKeyboardMarkup {
  const rows: MenuCommand[][] = [['yangi', 'arxiv'], ['kod', 'fura'], withDebitor ? ['oferta', 'debitor'] : ['oferta']];
  return {
    keyboard: rows.map((row) => row.map((command) => ({ text: MENU_LABELS[command] }))),
    resize_keyboard: true,
    one_time_keyboard: true,
  };
}

/** Guruh menyusini hozirgi holatga keltiradi. Xato asosiy amalni to'xtatmaydi — faqat logga yoziladi. */
export async function syncGroupMenu(chatId: string, retryDelaysMs: readonly number[] = [2000, 5000]): Promise<void> {
  const token = process.env.CLIENT_BOT_TOKEN;
  if (!token) return;
  try {
    const client = await prisma.client.findUnique({ where: { botGroupChatId: chatId }, select: { id: true } });
    const scope = { type: 'chat', chat_id: chatId };
    const [method, body] =
      client && (await hasAccounts(client.id))
        ? (['setMyCommands', { commands: [...GROUP_COMMANDS, DEBITOR_COMMAND], scope }] as const)
        : (['deleteMyCommands', { scope }] as const);
    let result = await callTelegram<boolean>(token, method, body);
    // Telegram'ga ulanish vaqti-vaqti bilan uziladi; menyu esa keyingi restartgacha noto'g'ri qolib ketardi
    for (let retry = 0; !result.ok && retry < retryDelaysMs.length; retry++) {
      await new Promise((resolve) => setTimeout(resolve, retryDelaysMs[retry]));
      result = await callTelegram<boolean>(token, method, body);
    }
    if (!result.ok) console.error(`[ClientCargoBot] ${chatId} menyusi yangilanmadi:`, result.description);
  } catch (e) {
    console.error(`[ClientCargoBot] ${chatId} menyusi xatosi:`, e instanceof Error ? e.message : 'xato');
  }
}

export async function getClientGroupChatId(clientId: number): Promise<string | null> {
  return (await prisma.client.findUnique({ where: { id: clientId }, select: { botGroupChatId: true } }))?.botGroupChatId ?? null;
}

export async function syncClientMenu(clientId: number): Promise<void> {
  const chatId = await getClientGroupChatId(clientId);
  if (chatId) await syncGroupMenu(chatId);
}

/** Bot ishga tushganda: o'chiq paytida qo'shilgan kirishlar menyuda ko'rinsin */
export async function syncAllDebitorMenus(): Promise<void> {
  const clients = await prisma.client.findMany({
    where: { botGroupChatId: { not: null }, econtractAccounts: { some: {} } },
    select: { botGroupChatId: true },
  });
  for (const { botGroupChatId } of clients) if (botGroupChatId) await syncGroupMenu(botGroupChatId);
}
