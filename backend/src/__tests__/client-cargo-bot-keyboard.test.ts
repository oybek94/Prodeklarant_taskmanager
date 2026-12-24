import { describe, expect, it, vi } from 'vitest';

vi.mock('../prisma', () => ({ prisma: {} }));
vi.mock('../services/econtract.service', () => ({ hasAccounts: vi.fn() }));

import { buildMenuKeyboard, commandPattern, MENU_LABELS, type MenuCommand } from '../services/client-cargo-bot-commands';

const commands = Object.keys(MENU_LABELS) as MenuCommand[];

describe('guruh tugmalar menyusi', () => {
  it("har bir tugma matni va buyruq faqat o'z handleriga tushadi", () => {
    for (const command of commands) {
      for (const text of [`/${command}`, `/${command}@pd_client_bot`, MENU_LABELS[command]]) {
        expect(commands.filter((c) => commandPattern(c).test(text))).toEqual([command]);
      }
    }
  });

  it('suhbatdagi oddiy matn buyruq sifatida qabul qilinmaydi', () => {
    for (const text of ['Arxiv', 'Fura qayerda', `${MENU_LABELS.yangi} keldi`, '/yangi2']) {
      expect(commands.some((c) => commandPattern(c).test(text))).toBe(false);
    }
  });

  it("debitor tugmasi faqat E-Contract kirishi bor guruhda, menyu yig'iladigan", () => {
    const texts = (withDebitor: boolean) => JSON.stringify(buildMenuKeyboard(withDebitor).keyboard);
    expect(texts(true)).toContain(MENU_LABELS.debitor);
    expect(texts(false)).not.toContain(MENU_LABELS.debitor);
    expect(buildMenuKeyboard(false)).toMatchObject({ resize_keyboard: true, one_time_keyboard: true });
  });
});
