import { expect, it } from 'vitest';

const sources = import.meta.glob('../**/*.tsx', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

it("to'liq ekran balandligi h-viewport bilan: h-screen (100vh) telefonda sahifa pastini brauzer paneli ostida qoldiradi", () => {
  expect(Object.keys(sources).length).toBeGreaterThan(50);
  expect(Object.entries(sources).filter(([, code]) => /(?<![\w-])h-screen\b/.test(code)).map(([file]) => file)).toEqual([]);
});
