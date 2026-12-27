import { Bot, longPoll, type Api, type Message, type SendMessageParams } from 'node-telegram-bot-api';

// Telegram botlarini yurgizadigan umumiy qatlam (node-telegram-bot-api 2.x ustida).
//
// Kutubxonaning o'z `bot.startPolling()` i ataylab ishlatilmaydi:
//  - u update'larni birma-bir bajaradi: bir guruhga hujjat yuborilayotganda qolgan guruhlar kutib qolardi;
//  - tiklanmaydigan deb hisoblangan xatoda (ishga tushishda aloqa yo'qligi, 401, buzuq javob, cho'zilgan 409)
//    so'rovni butunlay to'xtatadi: backend ishlayveradi, bot esa jim bo'lib qoladi.

const POLL_TIMEOUT_SECONDS = 10;
const RESTART_DELAY_MS = 5_000;
const STOP_TIMEOUT_MS = 10_000;

interface PollingOptions {
  /** Log prefiksi, masalan `ClientCargoBot` */
  name: string;
  allowedUpdates: string[];
  /** Faqat testlar uchun */
  restartDelayMs?: number;
}

interface PollingHandle {
  /** So'rovni to'xtatadi va boshlangan handlerlar tugashini kutadi */
  stop(): Promise<void>;
}

const activePollings = new Set<PollingHandle>();

/** Log uchun qisqa matn. Xato obyektining o'zi log qilinmaydi. */
export function describeTelegramError(error: unknown): string {
  if (!(error instanceof Error)) return String(error);
  const { cause: reason } = error as Error & { cause?: unknown };
  const cause = reason instanceof Error ? ` (${reason.message})` : '';
  return `${error.message}${cause}`;
}

function wait(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal.aborted) return resolve();
    const done = () => {
      clearTimeout(timer);
      signal.removeEventListener('abort', done);
      resolve();
    };
    const timer = setTimeout(done, ms);
    signal.addEventListener('abort', done, { once: true });
  });
}

/** Update'larni so'rab turadi: handlerlar parallel ishlaydi, har qanday xatodan keyin so'rov qayta boshlanadi. */
export function startBotPolling(bot: Bot, { name, allowedUpdates, restartDelayMs = RESTART_DELAY_MS }: PollingOptions): PollingHandle {
  const controller = new AbortController();
  const { signal } = controller;
  const running = new Set<Promise<void>>();
  const logPollingError = (error: unknown) => console.error(`[${name}] Polling error:`, describeTelegramError(error));

  bot.catch((error) => {
    console.error(`[${name}] Update ishlov berishda xato:`, describeTelegramError(error));
  });

  const loop = async (): Promise<void> => {
    let offset: number | undefined;
    while (!signal.aborted) {
      try {
        await bot.init();
        for await (const update of longPoll(bot.api, { offset, timeout: POLL_TIMEOUT_SECONDS, allowedUpdates, onError: logPollingError }, signal)) {
          // Qayta boshlanganda shu update takror bajarilmasligi uchun
          offset = update.update_id + 1;
          const task: Promise<void> = bot.handleUpdate(update).finally(() => running.delete(task));
          running.add(task);
        }
      } catch (error) {
        if (signal.aborted) return;
        logPollingError(error);
        await wait(restartDelayMs, signal);
      }
    }
  };
  const finished = loop();

  const handle: PollingHandle = {
    stop: async () => {
      controller.abort();
      activePollings.delete(handle);
      await finished;
      await Promise.allSettled(running);
    },
  };
  activePollings.add(handle);
  return handle;
}

/** Server to'xtashida: bajarilayotgan buyruqlar tugaydi va Telegram ularni qayta yubormaydi. Cheklangan vaqt kutadi. */
export async function stopAllBotPolling(timeoutMs = STOP_TIMEOUT_MS): Promise<void> {
  await Promise.race([
    Promise.allSettled([...activePollings].map((polling) => polling.stop())),
    new Promise<void>((resolve) => setTimeout(resolve, timeoutMs)),
  ]);
}

export type SendTextOptions = Pick<SendMessageParams, 'parse_mode' | 'reply_markup'>;

export function sendText(api: Api, chatId: number | string, text: string, options: SendTextOptions = {}): Promise<Message> {
  return api.sendMessage({ chat_id: chatId, text, ...options });
}

