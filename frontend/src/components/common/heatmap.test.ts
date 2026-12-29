/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';
import { BOUNTY_UZS_PER_POINT, parseErrorRating } from '../../lib/errorBounty';
import { buildHeatmap, dayLabel } from './heatmap';

// 2026-12-27 yakshanba, Toshkentda 01:00 — UTC da hali 26-dekabr
const NOW = Date.UTC(2026, 11, 26, 20, 0);

it('hafta dushanbadan boshlanadi, oxirgi kun — Toshkentdagi bugun', () => {
  const { weeks } = buildHeatmap([], NOW);
  expect(new Date(weeks[0][0].date).getUTCDay()).toBe(1);
  expect(weeks.at(-1)!.at(-1)!.date).toBe('2026-12-27');
  expect(weeks.slice(0, -1).every((week) => week.length === 7)).toBe(true);
});

it('oy nomlari ustunlar ustida, bir-biriga yopishmaydi; jami va eng faol kun hisoblanadi', () => {
  const map = buildHeatmap([{ date: '2026-12-25', count: 18 }, { date: '2026-12-26', count: 4 }, { date: '2020-01-01', count: 99 }], NOW);
  expect(map.months.map((m) => m.label)).toEqual(['Iyul', 'Avg', 'Sen', 'Okt', 'Noy', 'Dek']);
  expect(map.months.every((m, i) => i === 0 || m.column - map.months[i - 1].column >= 3)).toBe(true);
  expect(map).toMatchObject({ total: 22, busiest: { date: '2026-12-25', count: 18 } });
  expect(dayLabel('2026-03-05')).toBe('5-mart');
});

it('baho stavkasi server hisoblaydigani bilan bir xil', () => {
  const server = readFileSync(resolve(process.cwd(), '../backend/src/services/task-error.service.ts'), 'utf8');
  expect(Number(/BOUNTY_UZS_PER_POINT = (\d+)/.exec(server)![1])).toBe(BOUNTY_UZS_PER_POINT);
});

it.each([['0', 0], ['10', 10], [' 7 ', 7], ['11', null], ['', null], ['-1', null], ['5.5', null], ['abc', null]])('baho «%s» → %s', (text, value) => {
  expect(parseErrorRating(text)).toBe(value);
});
