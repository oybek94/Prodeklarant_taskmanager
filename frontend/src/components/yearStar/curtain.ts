/** Baxmal sahna pardasi: WebGL'da chiziladi, rasm fayli yo'q */

/** T — vaqt (soniya), P — ochilish (0..1), F — projektor nurining markazga yig'ilishi (0..1) */
export type PaintCurtain = (T: number, P: number, F: number) => void;

const VERTEX = 'attribute vec2 a; void main() { gl_Position = vec4(a, 0.0, 1.0); }';

const FRAGMENT = `
precision highp float;
uniform vec2 R; uniform float T, P, F;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float ease(float a, float b, float x) { return smoothstep(a, b, x); }
// Baxmal burmasi: s mato bo'ylab, y tepadan pastga
float fold(float s, float y, float n) {
  float a = s * n * 6.2832 + 1.5 * sin(s * 9.0 + 1.7) + 0.6 * sin(s * 23.0 + y * 1.3) + 0.28 * y * sin(T * 0.6 + s * 8.0);
  float big = 0.5 + 0.5 * cos(a);
  float small = 0.5 + 0.5 * cos(a * 2.0 + 1.2 + 1.8 * sin(s * 13.0) + y);
  return mix(pow(big, 0.8), small, 0.14 + 0.16 * y);
}
vec3 velvet(vec3 n, float h, float light) {
  float face = max(dot(n, normalize(vec3(0.12, 0.42, 0.9))), 0.0);
  float rim = pow(1.0 - max(n.z, 0.0), 1.6);
  vec3 c = vec3(0.33, 0.008, 0.022) * face * mix(0.10, 1.0, h);
  c += vec3(0.66, 0.050, 0.060) * rim * mix(0.12, 0.75, h);
  return c * light;
}
vec3 gold(float shade, float light) { return mix(vec3(0.07, 0.022, 0.002), vec3(0.92, 0.50, 0.09), shade * shade) * light + vec3(1.0, 0.80, 0.42) * pow(shade, 8.0) * light * 0.9; }
void main() {
  vec2 p = vec2(gl_FragCoord.x, R.y - gl_FragCoord.y) / R.y;
  float wide = R.x / R.y, half_ = wide * 0.5, x = p.x - half_, y = p.y, px = 1.0 / R.y;
  // Projektor nuri
  float ring = min(0.47, wide * 0.72) * mix(1.0, 0.52, F);
  float d = length((vec2(x, y) - vec2(0.0, 0.47)) * vec2(1.0, 1.04));
  float beam = smoothstep(ring * 1.07, ring * 0.86, d) * (1.0 - 0.45 * smoothstep(0.0, ring, d));
  float glow = exp(-d * d / (ring * ring * 1.9));
  float light = mix(0.20, 0.07, F) + glow * mix(0.34, 0.16, F) + beam * mix(0.95, 1.7, F);
  light *= 1.0 - 0.55 * smoothstep(0.55, 1.05, abs(x) / half_) * step(0.9, wide);
  vec3 col = vec3(0.0); float alpha = 0.0;

  // Parda: avval yig'iladi, keyin chetga chiqadi; pasti sal kechikadi
  float go = clamp(P * 1.22 - 0.22 * y * y, 0.0, 1.0);
  float w = mix(1.0, 0.24, ease(0.0, 0.86, go));
  float X = 1.0 - abs(x) / half_ + 0.30 * ease(0.52, 1.0, go);
  float s = X / w, n = max(3.0, floor(half_ / 0.072)), side = x < 0.0 ? 0.0 : 3.7;
  float e = 0.0016, h = fold(s + side, y, n), hx = fold(s + e / (half_ * w) + side, y, n), hy = fold(s + side, y + 0.004, n);
  float slope = (hx - h) / e * 0.036 * (x < 0.0 ? 1.0 : -1.0);
  vec3 nrm = normalize(vec3(-slope, (hy - h) * 1.5, 1.0));
  float hem = 0.945 + 0.010 * h, cover = smoothstep(1.0 + px / (half_ * w), 1.0, s);
  float ao = mix(0.22, 1.0, smoothstep(0.0, 0.6, h));
  float nap = 0.93 + 0.14 * hash(floor(gl_FragCoord.xy));
  vec3 cloth = velvet(nrm, h, light) * ao * nap;
  cloth += vec3(0.80, 0.13, 0.06) * pow(clamp(s, 0.0, 1.0), 40.0) * P * (1.0 - P) * 1.2 * h;
  // Pastki oltin shokila
  float thread = 0.5 + 0.5 * sin(x * 900.0 + 5.0 * h);
  float rope = smoothstep(0.0055, 0.0, abs(y - hem + 0.034));
  float fr = smoothstep(hem - 0.031, hem - 0.029, y);
  vec3 trim = gold(clamp((0.25 + 0.55 * thread) * mix(0.35, 1.0, h), 0.0, 1.0), light * 1.25 + 0.05);
  cloth = mix(cloth, trim, fr);
  cloth = mix(cloth, gold((0.45 + 0.5 * sin((x + y) * 620.0)) * mix(0.4, 1.0, h), light * 1.4 + 0.06), rope);
  float below = smoothstep(hem - 0.004 * thread, hem - 0.004 * thread + 0.002, y);
  // Sahna poli: parda aksi
  float depth = (y - 0.945) / 0.055;
  vec3 stage = vec3(0.010, 0.004, 0.005) + velvet(nrm, h, 1.0) * 0.10 * exp(-depth * 2.0) * (0.2 + light) + vec3(0.30, 0.13, 0.07) * exp(-pow(x / (ring * 0.95), 2.0)) * (0.05 + 0.16 * depth) * mix(1.0, 1.5, F);
  stage *= 0.55 + 0.45 * smoothstep(0.0, 0.25, depth);
  col = mix(cloth, stage, below);
  alpha = mix(cover, max(cover, 1.0 - ease(0.05, 0.6, P)), below);

  // Tepadagi burma parda (lambreken), shokila va popuklar
  float up = y + 0.42 * ease(0.15, 0.95, P);
  float count = max(3.0, floor(wide * 3.2 + 0.5)); count += 1.0 - mod(count, 2.0);
  float W = wide / count, k = min(1.0, W / 0.30), u = fract(p.x / W) * 2.0 - 1.0;
  float arc = (0.060 + 0.115 * (1.0 - u * u)) * mix(0.62, 1.0, k) + 0.012;
  float shade_ = 1.0 - 0.78 * smoothstep(arc + 0.13, arc + 0.02, up);
  col *= mix(1.0, shade_, 1.0 - smoothstep(0.75, 1.0, P));
  if (up < arc + 0.05) {
    float q = up / arc, a = q * q * 26.0 + 1.6 * abs(u);
    float sh = 0.5 + 0.5 * cos(a), sl = -sin(a) * (0.5 + q);
    vec3 sn = normalize(vec3(-u * 0.5 * sl, -sl * 0.95, 1.0));
    float sl2 = (0.40 + 0.30 * exp(-x * x / 0.35)) * mix(1.0, 0.45, F);
    vec3 c = velvet(sn, sh, sl2 * 1.15) * mix(0.25, 1.0, smoothstep(0.0, 0.6, sh)) * nap * (0.45 + 0.55 * q);
    float cord = smoothstep(0.0065, 0.0, abs(up - arc + 0.004));
    float len = 0.030 * mix(0.75, 1.0, k), in_ = step(up, arc + len * (0.92 + 0.08 * sin(p.x * 700.0)));
    float th = 0.5 + 0.5 * sin(p.x * 1050.0);
    if (up > arc) c = gold(0.18 + 0.62 * th * (1.0 - 0.45 * (up - arc) / len), sl2 * 1.7);
    c = mix(c, gold(0.5 + 0.5 * sin((p.x * 1.0 + up * 0.7) * 520.0), sl2 * 2.0), cord);
    float a2 = up < arc ? 1.0 : in_;
    col = mix(col, c, a2); alpha = max(alpha, a2);
  }
  // Popuk
  float tx = (fract(p.x / W + 0.5) - 0.5) * W, ty = up - 0.085 * mix(0.62, 1.0, k), z = mix(0.62, 1.0, k);
  float r = ty < 0.0 ? 0.0035 : ty < 0.030 * z ? 0.0145 * z * sqrt(max(0.0, 1.0 - pow(ty / (0.015 * z) - 1.0, 2.0))) : ty < 0.036 * z ? 0.0065 * z : ty < 0.105 * z ? (0.0085 + 0.075 * (ty / z - 0.036)) * z : 0.0;
  if (abs(tx) < r) {
    float c = tx / r, cyl = sqrt(1.0 - c * c), th = ty > 0.036 * z ? 0.55 + 0.45 * sin(c * 26.0) : 0.8 + 0.2 * sin(ty * 1500.0 + c * 3.0);
    col = gold(cyl * th * (0.62 - 0.35 * c), (0.75 + 0.45 * exp(-x * x / 0.35)) * mix(1.0, 0.5, F)); alpha = 1.0;
  }
  col = col / (1.0 + col * 0.35);
  col = pow(max(col, 0.0), vec3(0.4545)) + (hash(gl_FragCoord.xy + 0.5) - 0.5) / 255.0;
  gl_FragColor = vec4(col * alpha, alpha);
}
`;

/** WebGL yo'q yoki shader yig'ilmagan bo'lsa null: o'rniga year-star.css dagi oddiy parda turadi */
export function createCurtain(canvas: HTMLCanvasElement): PaintCurtain | null {
  const gl = canvas.getContext('webgl', { premultipliedAlpha: true });
  if (!gl) return null;
  const program = gl.createProgram();
  for (const [type, text] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, text);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.bindAttribLocation(program, 0, 'a');
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const size = gl.getUniformLocation(program, 'R');
  const [time, opening, focus] = ['T', 'P', 'F'].map((name) => gl.getUniformLocation(program, name));

  return (T, P, F) => {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    // 4K ekranda ham yengil chizilsin
    const scale = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(2.6e6 / (w * h)));
    const [wide, high] = [Math.round(w * scale), Math.round(h * scale)];
    if (canvas.width !== wide || canvas.height !== high) { canvas.width = wide; canvas.height = high; }
    gl.viewport(0, 0, wide, high);
    gl.uniform2f(size, wide, high);
    gl.uniform1f(time, T);
    gl.uniform1f(opening, P);
    gl.uniform1f(focus, F);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
}
