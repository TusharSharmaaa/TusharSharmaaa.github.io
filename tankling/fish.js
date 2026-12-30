// Reads a fish from a link. The same format as android/core Travel.kt; the inks are the same as in Inks.kt.
const UNITS = 250, MOST = 1500;

export function unpack(text) {
  try {
    if (text.length < 12 || text.length > MOST * 2 || !/^[\w-]+z$/.test(text)) return null;
    const raw = atob(text.slice(0, -1).replace(/-/g, '+').replace(/_/g, '/')), b = Uint8Array.from(raw, c => c.charCodeAt(0));
    let at = 2, c = 17;
    const need = ok => { if (!ok) throw 0; };
    const one = () => { need(at < b.length); return b[at++]; }, two = () => one() * 256 + one();
    const num = () => { let v = 0, s = 0; for (;;) { const n = one(); v |= (n & 127) << s; if (n < 128) return v; s += 7; need(s <= 14); } };
    const zag = v => (v >>> 1) ^ -(v & 1);
    b.forEach((v, i) => { if (i !== 1) c = (Math.imul(c, 31) + (v << 24 >> 24)) & 0xFFFFFF; });
    need(b[0] === 1 && b[1] === ((c ^ c >> 8 ^ c >> 16) & 255));
    const longest = two(), sheet = two(); need(longest >= 1 && longest <= 4000 && sheet >= 1 && sheet <= 4000);
    const size = one(); need(at + size <= b.length);
    const name = [...new TextDecoder().decode(b.subarray(at, at + size)).replace(/[\p{Cc}\u202a-\u202e\u2066-\u2069]/gu, '').trim()].slice(0, 24).join(''); at += size;
    const k = longest / UNITS, lines = []; let w = 0, h = 0, n = one(); need(n > 0);
    while (n--) {
      const ink = one(), count = num(), p = []; need(count >= 1 && count <= MOST);
      for (let i = 0, x = 0, y = 0; i < count; i++) { x += zag(num()); y += zag(num()); need(x >= 0 && y >= 0 && x <= UNITS && y <= UNITS); p.push(x * k, y * k); w = Math.max(w, x * k); h = Math.max(h, y * k); }
      lines.push({ ink: ink & 63, pen: PENS[ink >> 6], p });
    }
    return at === b.length ? { name, sheet, w, h, lines } : null;
  } catch { return null; }
}

/** How wide the pens are; the same as in Paper.kt. Links know them by number. */
const PENS = [9, 4.5, 17, 0];
export const PLAIN = ['#1D1B19', '#EF5B3C', '#FFB21A', '#2F7D6B', '#8A4FD0'];
const EXTRA = ['#2B7FD9', '#F27BA5'];
const SPECIAL = [[90, 60, 0, '#EF5B3C', '#FFB21A', '#35A56F', '#2E86C9', '#8A4FD0'], [11, 11, 1, '#E5394F', '#FFF4EC'], [34, 22, 0, '#B9770E', '#F6C945', '#FFF3B8', '#F6C945'],
  [0, 130, 0, '#6A3FA0', '#E2517A', '#FF9A3D', '#E2517A'], [50, 50, 0, '#0F4C75', '#1FA3A3', '#9BE8D8', '#1FA3A3'], [14, 8, 1, '#FF9D1E', '#FF9D1E', '#1D1B19'], [40, 60, 0, '#D6246E', '#FF9CC2', '#7A2E9D']];

/** The style for an ink. A canvas gradient does not repeat by itself, so a long one is made of many short ones. */
export function inkStyle(ctx, ink, reach) {
  if (ink < PLAIN.length) return PLAIN[ink];
  if (EXTRA[ink - 32]) return EXTRA[ink - 32];
  const s = SPECIAL[ink - PLAIN.length]; if (!s) return PLAIN[1];
  const [dx, dy, hard, ...cols] = s, len = Math.hypot(dx, dy), n = Math.min(120, Math.ceil(2 * reach / len) + 1), g = ctx.createLinearGradient(0, 0, dx * n, dy * n);
  for (let r = 0; r < n; r++) cols.forEach((c, i) => { g.addColorStop((r + i / cols.length) / n, c); if (hard) g.addColorStop(Math.min(1, (r + (i + 1) / cols.length) / n), c); });
  return g;
}

export function drawLine(ctx, { ink, p, pen = 9 }, reach) {
  ctx.strokeStyle = inkStyle(ctx, ink, reach); ctx.lineWidth = pen; ctx.lineCap = ctx.lineJoin = 'round'; ctx.beginPath(); ctx.moveTo(p[0], p[1]);
  if (p.length === 2) ctx.lineTo(p[0] + .01, p[1]);
  for (let i = 2; i < p.length; i += 2) ctx.quadraticCurveTo(p[i - 2], p[i - 1], (p[i - 2] + p[i]) / 2, (p[i - 1] + p[i + 1]) / 2);
  if (p.length > 2) ctx.lineTo(p.at(-2), p.at(-1)); ctx.stroke();
}

/** The area a drop of colour runs into, or null when it would run off the paper. The same as core/Fill.kt. */
export function flood(wall, w, h, x, y) {
  const grow = (a, times, not) => { for (; times--;) { const b = a.slice(); for (let c = 0; c < a.length; c++) if (a[c]) { const i = c % w, j = (c - i) / w; for (let v = Math.max(0, j - 1); v <= Math.min(h - 1, j + 1); v++) for (let u = Math.max(0, i - 1); u <= Math.min(w - 1, i + 1); u++) if (!not?.[v * w + u]) b[v * w + u] = 1; } a = b; } return a; };
  for (const gap of [0, 2, 4]) {
    const thick = grow(wall, gap), lost = new Uint8Array(w * h); let near = [], got = null;
    if (!(x >= 0 && y >= 0 && x < w && y < h)) return null;
    if (!thick[y * w + x]) near = [y * w + x]; // a tap on a line means the area beside it, the closest that holds
    else { const far = c => (c % w - x) ** 2 + ((c / w | 0) - y) ** 2; for (let j = y - 7; j <= y + 7; j++) for (let i = x - 7; i <= x + 7; i++) if (i >= 0 && j >= 0 && i < w && j < h && !thick[j * w + i]) near.push(j * w + i); near.sort((a, b) => far(a) - far(b)); }
    for (const from of near) {
      if (lost[from]) continue;
      const a = new Uint8Array(w * h), todo = [from]; a[from] = 1; let out = false;
      const go = d => { if (!thick[d] && !a[d]) { a[d] = 1; todo.push(d); } };
      while (todo.length) { const c = todo.pop(), i = c % w, j = (c - i) / w; if (!i || !j || i === w - 1 || j === h - 1) out = true; if (i) go(c - 1); if (i < w - 1) go(c + 1); if (j) go(c - w); if (j < h - 1) go(c + w); }
      if (!out) { got = a; break; }
      for (let k = 0; k < a.length; k++) if (a[k]) lost[k] = 1;
    }
    if (got) return grow(grow(got, gap, wall), 1);
  }
  return null;
}

/** A whole drawing: the colours first, then the lines over them. [canvas] makes an empty canvas. */
export function drawAll(ctx, lines, reach, canvas) {
  if (lines.some(l => l.pen === 0)) {
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const { p } of lines) for (let i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); y0 = Math.min(y0, p[i + 1]); y1 = Math.max(y1, p[i + 1]); }
    x0 -= 20; y0 -= 20; const w = ((x1 + 20 - x0) / 2 | 0) + 1, h = ((y1 + 20 - y0) / 2 | 0) + 1;
    if (w <= 2000 && h <= 2000) {
      const map = canvas(w, h), m = map.getContext('2d'); m.scale(.5, .5); m.translate(-x0, -y0);
      for (const l of lines) {
        if (l.pen !== 0) { drawLine(m, l, reach); continue; }
        const d = m.getImageData(0, 0, w, h).data, wall = new Uint8Array(w * h); for (let i = 0; i < wall.length; i++) wall[i] = d[i * 4 + 3] > 60 ? 1 : 0;
        const area = flood(wall, w, h, (l.p[0] - x0) / 2 | 0, (l.p[1] - y0) / 2 | 0); if (!area) continue;
        const o = canvas(w, h), c = o.getContext('2d'), img = c.createImageData(w, h); for (let i = 0; i < area.length; i++) if (area[i]) img.data[i * 4 + 3] = 255; c.putImageData(img, 0, 0);
        c.globalCompositeOperation = 'source-in'; c.scale(.5, .5); c.translate(-x0, -y0); c.fillStyle = inkStyle(c, l.ink, reach); c.fillRect(x0, y0, w * 2, h * 2); ctx.drawImage(o, x0, y0, w * 2, h * 2);
      }
    }
  }
  for (const l of lines) if (l.pen !== 0) drawLine(ctx, l, reach);
}
