/** Konteynerlar devori: pastdan yuqoriga taxlanadi, oxirgi qator tepada qoladi */
export interface Wall {
  width: number;
  height: number;
  /** Har bir rang uchun bitta path: minglab blok ham bir necha elementda chiziladi */
  paths: string[];
}

interface WallOptions {
  width: number;
  maxHeight: number;
  /** Blokning eni bo'yiga nisbatan */
  aspect: number;
  minCols: number;
  tones: number;
}

const round = (value: number): number => Math.round(value * 100) / 100;
/** Qo'shni bloklar bir xil rangda bo'lib qolmasin */
export const toneAt = (index: number, tones: number): number => (index * 7 + Math.floor(index / 9) * 2) % tones;

export function buildWall(count: number, { width, maxHeight, aspect, minCols, tones }: WallOptions): Wall {
  let cols = minCols;
  while (Math.ceil(count / cols) * (width / cols / aspect) > maxHeight) cols += 1;
  const [cellW, cellH] = [width / cols, width / cols / aspect];
  const gap = Math.min(2, cellW * 0.12);
  const height = Math.ceil(count / cols) * cellH;
  const paths = Array.from({ length: tones }, () => '');
  for (let i = 0; i < count; i += 1) {
    const x = round((i % cols) * cellW);
    const y = round(height - (Math.floor(i / cols) + 1) * cellH + gap);
    paths[toneAt(i, tones)] += `M${x} ${y}h${round(cellW - gap)}v${round(cellH - gap)}H${x}z`;
  }
  return { width, height: round(height), paths };
}

/** `count` ta katak shu nisbatdagi maydonga sig'adigan ustunlar soni */
export const gridCols = (count: number, minCols: number, areaByCell: number): number => Math.max(minCols, Math.ceil(Math.sqrt(count * areaByCell)));

/** Kirishdagi yil raqami konteynerlardan: 4×7 katakli raqamlar */
const DIGITS: Record<string, string[]> = {
  0: ['1111', '1001', '1001', '1001', '1001', '1001', '1111'],
  1: ['0110', '0010', '0010', '0010', '0010', '0010', '0111'],
  2: ['1111', '0001', '0001', '1111', '1000', '1000', '1111'],
  3: ['1111', '0001', '0001', '0111', '0001', '0001', '1111'],
  4: ['1001', '1001', '1001', '1111', '0001', '0001', '0001'],
  5: ['1111', '1000', '1000', '1111', '0001', '0001', '1111'],
  6: ['1111', '1000', '1000', '1111', '1001', '1001', '1111'],
  7: ['1111', '0001', '0001', '0010', '0010', '0100', '0100'],
  8: ['1111', '1001', '1001', '1111', '1001', '1001', '1111'],
  9: ['1111', '1001', '1001', '1111', '0001', '0001', '1111'],
};
/** Ikki raqam yonma-yon, 9 ustun × 7 qator: yonadigan kataklar */
export const digitPair = (pair: string): boolean[] =>
  DIGITS[pair[0]].flatMap((row, i) => [...`${row}0${DIGITS[pair[1]][i]}`].map((cell) => cell === '1'));
