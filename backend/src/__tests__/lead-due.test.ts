import { expect, it } from 'vitest';
import { leadDueFilter } from '../utils/lead-due';

it("bugungi qo'ng'iroqlar Toshkent kuni oxirigacha; due va rest birga butun ro'yxat", () => {
  // Toshkentda 27-dekabr 02:00 (UTC da hali 26-dekabr)
  const now = new Date('2026-12-26T21:00:00Z');
  const dayEnd = new Date('2026-12-27T18:59:59.999Z');
  const finished = ['CLOSED_WON', 'CLOSED_LOST', 'WRONG_NUMBER'];
  expect(leadDueFilter('due', now)).toEqual({ nextCallAt: { lte: dayEnd }, stage: { notIn: finished } });
  expect(leadDueFilter('rest', now)).toEqual({ OR: [{ nextCallAt: null }, { nextCallAt: { gt: dayEnd } }, { stage: { in: finished } }] });
});
