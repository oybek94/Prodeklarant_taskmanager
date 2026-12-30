/** Oltin zar: medal tushganda sochiladi, keyin sekin yog'ib turadi */
const COLORS = ['#F0D48A', '#FFF1C2', '#C99A3C', '#DDE6F4', '#46C4D6'];
const FRAME_MS = 1000 / 60;

interface Flake {
  x: number; y: number; vx: number; vy: number;
  size: number; fall: number; turn: number; spin: number; flip: number; tumble: number; color: string;
}

const makeFlake = (x: number, y: number, vx: number, vy: number): Flake => ({
  x, y, vx, vy,
  size: 3 + Math.random() * 7,
  fall: 1.1 + Math.random() * 1.7,
  turn: Math.random() * 6.3,
  spin: (Math.random() - 0.5) * 0.12,
  flip: Math.random() * 6.3,
  tumble: 0.04 + Math.random() * 0.1,
  color: COLORS[Math.floor(Math.random() * COLORS.length)],
});

export interface Foil {
  /** px, py — ekrandagi nuqta (0..1) */
  burst: (px: number, py: number, count: number, power: number) => void;
  stop: () => void;
}

export function startFoil(canvas: HTMLCanvasElement): Foil {
  const brush = canvas.getContext('2d');
  let flakes: Flake[] = [];
  let frame = 0;
  let last = performance.now();

  const draw = (now: number) => {
    frame = requestAnimationFrame(draw);
    if (!brush) return;
    // 120 Hz ekranda ham bir xil tezlikda tushsin
    const k = Math.min(3, (now - last) / FRAME_MS);
    last = now;
    const { clientWidth: w, clientHeight: h } = canvas;
    const scale = Math.min(2, window.devicePixelRatio || 1);
    const [wide, high] = [Math.round(w * scale), Math.round(h * scale)];
    if (canvas.width !== wide || canvas.height !== high) { canvas.width = wide; canvas.height = high; }
    brush.setTransform(scale, 0, 0, scale, 0, 0);
    brush.clearRect(0, 0, w, h);
    if (flakes.length > 0 && flakes.length < Math.round(w / 26) && Math.random() < 0.2 * k) flakes.push(makeFlake(Math.random() * w, -12, 0, 0.6 + Math.random()));
    for (const f of flakes) {
      f.vx *= 0.975 ** k;
      f.vy += (f.fall - f.vy) * 0.022 * k;
      f.x += (f.vx + Math.sin(f.flip) * 0.5) * k;
      f.y += f.vy * k;
      f.turn += f.spin * k;
      f.flip += f.tumble * k;
      const face = Math.cos(f.flip);
      // Yozuvlar ortidagi zar xiralashadi: raqam va harfga aralashmasin
      const side = Math.max(0, Math.abs(f.x - w / 2) - Math.min(330, w * 0.34));
      const behindText = Math.max(0, 1 - side / 90) * Math.min(1, Math.max(0, f.y / h - 0.5) * 12);
      brush.save();
      brush.globalAlpha = 1 - behindText * 0.86;
      brush.translate(f.x, f.y);
      brush.rotate(f.turn);
      brush.scale(face, 1);
      brush.fillStyle = face > 0.93 ? '#FFFFFF' : f.color;
      brush.beginPath();
      brush.moveTo(0, -f.size);
      brush.lineTo(f.size * 0.7, 0);
      brush.lineTo(0, f.size);
      brush.lineTo(-f.size * 0.7, 0);
      brush.fill();
      brush.restore();
    }
    flakes = flakes.filter((f) => f.y < h + 14);
  };
  frame = requestAnimationFrame(draw);

  return {
    burst: (px, py, count, power) => {
      const { clientWidth: w, clientHeight: h } = canvas;
      for (let i = 0; i < count; i += 1) {
        const a = Math.random() * Math.PI * 2;
        const v = power * (0.25 + Math.random());
        flakes.push(makeFlake(px * w, py * h, Math.cos(a) * v, Math.sin(a) * v - power * 0.35));
      }
    },
    stop: () => cancelAnimationFrame(frame),
  };
}
