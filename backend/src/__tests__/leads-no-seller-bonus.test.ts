import { readFileSync, readdirSync, statSync } from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';

const SRC = path.resolve(__dirname, '..');
const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) return name === '__tests__' ? [] : files(full);
    return full.endsWith('.ts') ? [full] : [];
  });

describe('sotuvchi bonuslari', () => {
  // 2026-12-26: egasi qarori — sotuvchiga avtomatik bonus va KPI shartlari yo'q. Eski yozuvlar bazada tarix sifatida qolgan.
  it('kodning hech bir joyida bonus yozilmaydi', () => {
    const offenders = files(SRC).filter((file) => /sellerBonus|sellerDailyLog/.test(readFileSync(file, 'utf8')));
    expect(offenders).toEqual([]);
  });
});
