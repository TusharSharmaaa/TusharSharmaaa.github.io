// Pure logic: turns a drawing's shape into a way of swimming. To be ported to Kotlin as-is.
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// People draw outlines. Fill everything the outside cannot reach, so shape means silhouette.
export function solid(alpha, w, h) {
  const out = new Uint8Array(w * h), q = [];
  const seen = i => { if (!out[i] && !alpha[i]) { out[i] = 1; q.push(i); } };
  for (let x = 0; x < w; x++) { seen(x); seen((h - 1) * w + x); }
  for (let y = 0; y < h; y++) { seen(y * w); seen(y * w + w - 1); }
  while (q.length) { const i = q.pop(), x = i % w; if (x) seen(i - 1); if (x < w - 1) seen(i + 1); if (i >= w) seen(i - w); if (i < w * (h - 1)) seen(i + w); }
  for (let i = 0; i < out.length; i++) out[i] = out[i] ? 0 : 1;
  return out;
}

// alpha: Uint8 mask (w*h), non-zero where there is ink.
export function measure(alpha, w, h) {
  let x0 = w, y0 = h, x1 = -1, y1 = -1, area = 0, edge = 0;
  const on = (x, y) => x >= 0 && y >= 0 && x < w && y < h && alpha[y * w + x] > 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!on(x, y)) continue;
    area++;
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    if (!on(x - 1, y) || !on(x + 1, y) || !on(x, y - 1) || !on(x, y + 1)) edge++;
  }
  if (!area) return null;
  const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
  return { x: x0, y: y0, w: bw, h: bh, area, aspect: bw / bh, fill: area / (bw * bh),
    spiky: clamp((edge / Math.sqrt(area) - 3.5) / 8, 0, 1) };
}

export function gait(m) {
  const long = clamp((m.aspect - 1) / 2.5, 0, 1);      // 0 round .. 1 eel
  const kind = long > 0.6 ? 'glider' : m.spiky > 0.55 ? 'darter' : m.aspect < 1.25 ? 'wobbler' : 'cruiser';
  return {
    kind,
    speed: 26 + 34 * long + 40 * m.spiky,               // px/s at 1x
    beat: 1.4 + 2.6 * m.spiky + 0.8 * (1 - long),       // tail beats/s
    bend: 0.05 + 0.10 * long,                           // body bend, share of length
    waves: 0.55 + 0.75 * long,                          // waves along the body
    bob: 4 + 12 * (1 - long),                           // vertical bob, px
    roll: 0.03 + 0.10 * (1 - long),                     // rocking, rad
    dart: m.spiky,                                      // chance of sudden bursts
  };
}

// Sideways offset of a slice. u = 0 at the nose, 1 at the tail tip.
export function bendAt(u, t, g, len) {
  const grow = 0.12 + 0.88 * u * u;
  return Math.sin(2 * Math.PI * (g.beat * t - g.waves * u)) * g.bend * len * grow;
}

// Water: a row of springs. The rest line follows tilt; a jolt makes it slosh.
export function makeWater(n = 64) { return { y: new Float32Array(n), v: new Float32Array(n), tilt: 0 }; }
export function stepWater(w, dt, tilt) {
  const n = w.y.length, sub = Math.max(1, Math.ceil(dt / 0.006)), h = dt / sub;
  for (let s = 0; s < sub; s++) {
    w.tilt = tilt;
    for (let i = 0; i < n; i++) {
      const rest = (i / (n - 1) - 0.5) * tilt;
      const l = w.y[Math.max(0, i - 1)], r = w.y[Math.min(n - 1, i + 1)];
      w.v[i] += ((rest - w.y[i]) * 22 + (l + r - 2 * w.y[i]) * 900 - w.v[i] * 1.5) * h;
    }
    let mean = 0;
    for (let i = 0; i < n; i++) { w.y[i] += w.v[i] * h; mean += w.y[i]; }
    mean /= n; for (let i = 0; i < n; i++) w.y[i] -= mean;   // volume never changes
  }
}
