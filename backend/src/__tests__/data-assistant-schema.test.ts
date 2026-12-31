import { describe, it, expect } from 'vitest';
import { MedalType, Prisma } from '@prisma/client';
import { ASSISTANT_TABLES, assistantSystemPrompt } from '../ai/data-assistant-schema';

const prompt = assistantSystemPrompt(new Date('2026-12-31T20:30:00.000Z'));
const tables = Object.entries(ASSISTANT_TABLES);

describe('AI tahlilchi biladigan jadvallar', () => {
  it.each(tables)('"%s" jadvali va ustunlari sxemada bor', (name, table) => {
    const model = Prisma.dmmf.datamodel.models.find((m) => m.name === name);
    const columns = model?.fields.filter((f) => f.kind !== 'object').map((f) => f.name) ?? [];
    expect(columns).toEqual(expect.arrayContaining([...table.columns]));
  });

  it('maxfiy ustunlar ro\'yxatda yo\'q', () => {
    const columns = tables.flatMap(([, table]) => table.columns);
    expect(columns.filter((c) => /password|token|secret|code|chatId/i.test(c))).toEqual([]);
  });

  it('har bir jadval va ustun modelga yetib boradi', () => {
    for (const [name, table] of tables) {
      expect(prompt).toContain(`"${name}"`);
      for (const column of table.columns) expect(prompt).toContain(`"${column}"`);
    }
  });
});

describe('assistantSystemPrompt', () => {
  it('medal puli UserMedal.cashBonus da ekanini va har bir medal nomini aytadi', () => {
    expect(ASSISTANT_TABLES.UserMedal?.columns).toEqual(expect.arrayContaining(['userId', 'medalType', 'period', 'cashBonus', 'awardedAt']));
    for (const type of Object.values(MedalType)) expect(prompt).toMatch(new RegExp(`${type} = \\S`));
  });

  it('bonus turlarining hammasi ro\'yxatda', () => {
    expect(Object.keys(ASSISTANT_TABLES)).toEqual(expect.arrayContaining(['KpiLog', 'UserMedal', 'ClientAssignmentBonus', 'DashboardNote']));
  });

  it('bugungi sanani Toshkent vaqti bilan beradi', () => {
    expect(prompt).toContain('Bugun: 2027-01-01');
  });
});
