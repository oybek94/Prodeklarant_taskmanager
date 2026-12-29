import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { tashkentDateKey, tashkentParts } from '../utils/tashkent-time';

// Kengaytma o'qigan qoldiqlar (karantin ofertalari va ekspertiza shartnomalari) uchun umumiy tekshirish va ko'rinish

export const text = (max: number) => z.string().trim().min(1).max(max);

/** Har bir manbada bir xil: qaysi korxona va qachongi holat */
export const snapshotHeader = {
  tin: z.string().regex(/^(\d{9}|\d{14})$/, "Korxona INN i noto'g'ri"),
  companyName: text(300),
  capturedAt: z.iso.datetime({ offset: true }).transform((value) => new Date(value)),
};

// Decimal(12,2): butun qismi ko'pi bilan 10 xona
export const balanceSchema = z.string().regex(/^-?\d{1,10}(\.\d{1,2})?$/, "Qoldiq summasi noto'g'ri");

/** Tiyinsiz, kamaytirib: bor puldan ko'p ko'rsatilmaydi. Manfiysi belgi bilan */
export const formatBalance = (value: Prisma.Decimal): string => {
  const whole = value.abs().toFixed(0, Prisma.Decimal.ROUND_DOWN).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return `${value.isNegative() && whole !== '0' ? '−' : ''}${whole} so'm${value.isNegative() ? ' ⚠️' : ''}`;
};

export const formatCapturedAt = (date: Date): string => {
  const [year, month, day] = tashkentDateKey(date).split('-');
  const time = [tashkentParts(date).hour, date.getUTCMinutes()].map((n) => String(n).padStart(2, '0')).join(':');
  return `${day}.${month}.${year} ${time}`;
};

/** Telegram xabari 4096 belgidan oshmasligi kerak */
const MESSAGE_LIMIT = 3800;

export function joinMessages(blocks: readonly string[]): string[] {
  const messages: string[] = [];
  for (const block of blocks) {
    const last = messages[messages.length - 1];
    if (last !== undefined && last.length + block.length + 2 <= MESSAGE_LIMIT) messages[messages.length - 1] = `${last}\n\n${block}`;
    else messages.push(block.slice(0, 4096));
  }
  return messages;
}
