const polar = (r: number, a: number): string => `${(r * Math.cos(a)).toFixed(1)} ${(r * Math.sin(a)).toFixed(1)}`;

/** Medal ortidagi zargarlik naqshi (guilloche) */
export function rosette(twist: number): string {
  let d = '';
  for (let j = 0; j < 17; j += 1) {
    const base = 70 + (j * 410) / 17;
    for (let i = 0; i <= 264; i += 1) {
      const a = (i / 264) * Math.PI * 2;
      d += (i ? 'L' : 'M') + polar(base + (9 + j * 0.9) * Math.sin(22 * a + j * twist), a);
    }
  }
  return d;
}

export interface LaurelPart { light: string; dark: string; berry: string }

/** Dafna gulchambari: medalning ikki yonida pastdan yuqoriga olti bo'lakda ochiladi */
export function laurel(): LaurelPart[] {
  return Array.from({ length: 6 }, (_, k) => {
    const part: LaurelPart = { light: '', dark: '', berry: '' };
    for (let n = k * 2; n < k * 2 + 2; n += 1) {
      const way = n / 11;
      const a = ((46 - way * 112) * Math.PI) / 180;
      const up = Math.atan2(-Math.cos(a), Math.sin(a));
      const long = 128 - way * 44;
      const [x, y] = [372 * Math.cos(a), 372 * Math.sin(a)];
      for (const side of [1, -1]) {
        const at = (px: number, py: number) => `${(side * px).toFixed(1)} ${py.toFixed(1)}`;
        for (const lean of [0.62, -0.55]) {
          const [cos, sin] = [Math.cos(up + lean), Math.sin(up + lean)];
          const go = (l: number, w: number) => at(x + cos * l - sin * w, y + sin * l + cos * w);
          const half = (w: number) => `M${go(0, 0)}Q${go(long * 0.45, w)} ${go(long, 0)}z`;
          part.light += half(-long * 0.34);
          part.dark += half(long * 0.34);
        }
        if (n) part.berry += `M${at(x - 8, y)}a8 8 0 1 0 ${side * 16} 0a8 8 0 1 0 ${side * -16} 0z`;
      }
    }
    return part;
  });
}
