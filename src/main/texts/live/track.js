// Follows one thing in the camera picture, on the device itself and without any AI. It starts from the box that High John pointed at.
// It follows small corners inside the box from picture to picture (Lucas and Kanade's way, checked forwards and backwards), moves and resizes
// the box by what most of them do, and compares what is in the box with how the thing looked. When that no longer fits, the thing is gone:
// then there is no box, rather than one around something else. For a while it looks whether the thing comes back.
const R = 4, LEVELS = 3, TURNS = 10, N = 24, SAME = 0.5, AGAIN = 0.78, WAIT = 12000;
export const SIDE = 320; // the longest side of the pictures it works on
const median = a => { const s = [...a].sort((x, y) => x - y), n = s.length; return n ? n % 2 ? s[n >> 1] : (s[n / 2 - 1] + s[n / 2]) / 2 : 0; };
// Red, green, blue and alpha of a picture, as one brightness for each point.
export function gray(rgba, w, h) { const d = new Float32Array(w * h); for (let i = 0, j = 0; i < d.length; i++, j += 4) d[i] = rgba[j] * 0.299 + rgba[j + 1] * 0.587 + rgba[j + 2] * 0.114; return { d, w, h }; }
function half({ d, w, h }) { const W = w >> 1, H = h >> 1, o = new Float32Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * 2 * w + x * 2; o[y * W + x] = (d[i] + d[i + 1] + d[i + w] + d[i + w + 1]) / 4; } return { d: o, w: W, h: H }; }
const levels = p => { const out = [p]; while (out.length < LEVELS && Math.min(out.at(-1).w, out.at(-1).h) > 40) out.push(half(out.at(-1))); return out; };
const at = (p, x, y) => { x = x < 0 ? 0 : x > p.w - 1.001 ? p.w - 1.001 : x; y = y < 0 ? 0 : y > p.h - 1.001 ? p.h - 1.001 : y; const X = x | 0, Y = y | 0, a = x - X, b = y - Y, i = Y * p.w + X, d = p.d; return (d[i] * (1 - a) + d[i + 1] * a) * (1 - b) + (d[i + p.w] * (1 - a) + d[i + p.w + 1] * a) * b; };

// Where a point of one picture is in the next. Null when that cannot be told.
function follow(A, B, x, y, gx = 0, gy = 0) {
  for (let l = A.length - 1; l >= 0; l--) {
    const k = 1 / 2 ** l, a = A[l], b = B[l], px = x * k, py = y * k, I = [], X = [], Y = []; let xx = 0, xy = 0, yy = 0;
    for (let v = -R; v <= R; v++) for (let u = -R; u <= R; u++) { const ix = (at(a, px + u + 1, py + v) - at(a, px + u - 1, py + v)) / 2, iy = (at(a, px + u, py + v + 1) - at(a, px + u, py + v - 1)) / 2; I.push(at(a, px + u, py + v)); X.push(ix); Y.push(iy); xx += ix * ix; xy += ix * iy; yy += iy * iy; }
    const det = xx * yy - xy * xy; if (det < 1) { if (l) continue; return null; } let dx = gx * k, dy = gy * k;
    for (let t = 0; t < TURNS; t++) { let ex = 0, ey = 0, i = 0; for (let v = -R; v <= R; v++) for (let u = -R; u <= R; u++, i++) { const e = I[i] - at(b, px + dx + u, py + dy + v); ex += e * X[i]; ey += e * Y[i]; } const sx = (yy * ex - xy * ey) / det, sy = (xx * ey - xy * ex) / det; dx += sx; dy += sy; if (sx * sx + sy * sy < 0.0009) break; }
    if (!Number.isFinite(dx + dy) || Math.abs(dx) > b.w || Math.abs(dy) > b.h) return null; gx = dx / k; gy = dy / k;
  }
  const nx = x + gx, ny = y + gy; return nx < 0 || ny < 0 || nx >= B[0].w || ny >= B[0].h ? null : [nx, ny];
}
// Points in the box that are easy to find again: corners, spread over the whole box.
function corners(p, b) {
  const out = [], G = 9; let best = 0;
  for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) { let top = null; for (let t = 0; t < 4; t++) { const x = b.x + (i + 0.25 + 0.5 * (t & 1)) * b.w / G, y = b.y + (j + 0.25 + 0.5 * (t >> 1)) * b.h / G; if (x < R + 1 || y < R + 1 || x > p.w - R - 2 || y > p.h - R - 2) continue; let xx = 0, xy = 0, yy = 0; for (let v = -3; v <= 3; v++) for (let u = -3; u <= 3; u++) { const ix = at(p, x + u + 1, y + v) - at(p, x + u - 1, y + v), iy = at(p, x + u, y + v + 1) - at(p, x + u, y + v - 1); xx += ix * ix; xy += ix * iy; yy += iy * iy; } const e = (xx + yy - Math.sqrt((xx - yy) ** 2 + 4 * xy * xy)) / 2; if (!top || e > top[2]) top = [x, y, e]; } if (top) { out.push(top); if (top[2] > best) best = top[2]; } }
  return out.filter(c => c[2] > Math.max(150, best * 0.02));
}
// How the box looks, as n by n points with the light taken out, so a shadow does not matter. The middle counts most, because the corners of
// a box often show what is behind the thing. flat: there is nothing in it to recognize.
const masks = new Map(), mask = n => { if (!masks.has(n)) { const m = new Float32Array(n * n); let s = 0; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = (i + 0.5) / n * 2 - 1, y = (j + 0.5) / n * 2 - 1; s += m[j * n + i] = Math.exp(-2 * (x * x + y * y)); } masks.set(n, m.map(v => v / s)); } return masks.get(n); };
function look(p, b, n = N) { const o = new Float32Array(n * n), k = mask(n); let m = 0, s = 0; for (let j = 0, q = 0; j < n; j++) for (let i = 0; i < n; i++, q++) m += k[q] * (o[q] = at(p, b.x + (i + 0.5) * b.w / n, b.y + (j + 0.5) * b.h / n)); for (let i = 0; i < o.length; i++) { o[i] = (o[i] - m) * Math.sqrt(k[i]); s += o[i] * o[i]; } s = Math.sqrt(s); for (let i = 0; i < o.length; i++) o[i] /= s || 1; o.flat = s < 4; return o; }
const alike = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };
// A little of what is around the thing belongs to it, so that a plain thing still has its edge.
const wide = (b, k = 0.08) => ({ x: b.x - b.w * k, y: b.y - b.h * k, w: b.w * (1 + 2 * k), h: b.h * (1 + 2 * k) });
const inside = (b, w, h) => Math.max(0, Math.min(b.x + b.w, w) - Math.max(b.x, 0)) * Math.max(0, Math.min(b.y + b.h, h) - Math.max(b.y, 0)) / (b.w * b.h);

export class Track {
  // box: { x, y, w, h } in points of the picture it was seen in.
  constructor(p, box) { this.p = levels(p); this.box = { ...box }; this.first = look(p, wide(box)); this.now = this.first; this.small = look(p, wide(box), 12); this.size = [box.w, box.h]; this.bad = 0; this.on = true; this.lost = 0; this.over = this.first.flat; this.score = 1; }
  // The next picture. Gives the box, or null while the thing cannot be seen. `over`: it is gone for good.
  step(p, t = 0) {
    if (this.over) return null; const next = levels(p), was = this.p; this.p = next; if (!this.on) return this.search(p, t); const b = this.box, core = corners(was[0], wide(b, -0.1)), pts = core.length > 11 ? core : corners(was[0], wide(b)), good = [];
    for (const [x, y] of pts) { const f = follow(was, next, x, y); if (!f) continue; const r = follow(next, was, f[0], f[1]); if (r && Math.hypot(r[0] - x, r[1] - y) < 0.8) good.push([x, y, f[0], f[1]]); }
    if (good.length < 6 || good.length < pts.length * 0.25) return this.near(p) || this.gone(t);
    const dx = median(good.map(g => g[2] - g[0])), dy = median(good.map(g => g[3] - g[1])), ratio = []; for (let i = 0; i < good.length; i++) for (let j = i + 1; j < good.length; j++) { const a = Math.hypot(good[i][0] - good[j][0], good[i][1] - good[j][1]); if (a > 8) ratio.push(Math.hypot(good[i][2] - good[j][2], good[i][3] - good[j][3]) / a); }
    const s = Math.max(0.85, Math.min(1.18, ratio.length > 5 ? median(ratio) : 1)), w = b.w * s, h = b.h * s, n = { x: b.x + b.w / 2 + dx - w / 2, y: b.y + b.h / 2 + dy - h / 2, w, h };
    if (w < 8 || h < 8 || w > p.w * 1.6 || h > p.h * 1.6 || inside(n, p.w, p.h) < 0.45) return this.gone(t);
    const seen = look(p, wide(n)), old = alike(seen, this.first), like = Math.max(old, alike(seen, this.now)); this.score = like;
    if (seen.flat || like < SAME || old < 0.1) { if (++this.bad > 1) return this.near(p) || this.gone(t); } else this.bad = 0;
    // The thing turns and the light changes, so how it looks is learned again now and then, while it is surely the same.
    if (like > 0.86 && inside(n, p.w, p.h) > 0.98 && (this.turn = (this.turn || 0) + 1) % 10 === 0) { this.now = seen; this.small = look(p, wide(n), 12); this.size = [w, h]; }
    this.box = n; return this.box;
  }
  gone(t) { this.on = false; this.lost = t; this.bad = 0; return null; }
  // Looks for the thing in the whole picture. It has to look the same, and nothing else there may look nearly as much like it.
  search(p, t) {
    if (t - this.lost > WAIT) { this.over = true; return null; } if (this.next && t < this.next) return null; this.next = t + 200; let top = null; const hits = [];
    for (const k of [0.8, 1, 1.25]) { const w = this.size[0] * k, h = this.size[1] * k, sx = Math.max(3, w / 7), sy = Math.max(3, h / 7); if (w > p.w || h > p.h) continue; for (let y = 0; y + h <= p.h; y += sy) for (let x = 0; x + w <= p.w; x += sx) { const b = { x, y, w, h }, c = alike(look(p, wide(b), 12), this.small); if (c > 0.45) hits.push({ b, c }); } }
    for (const q of hits.sort((a, b) => b.c - a.c).slice(0, 12)) { const [b, c] = this.climb(p, q.b); q.b = b; q.c = c; if (!top || c > top.c) top = q; }
    if (!top || top.c < AGAIN) return null; const far = q => Math.abs(q.b.x - top.b.x) > top.b.w * 0.4 || Math.abs(q.b.y - top.b.y) > top.b.h * 0.4; if (hits.slice(0, 12).some(q => far(q) && q.c > top.c * 0.92)) return null;
    this.box = top.b; this.on = true; this.score = top.c; return this.box;
  }
  // From a rough place to the best one close by.
  climb(p, b) { let c = this.fit(p, b); for (let step = Math.max(b.w, b.h) / 10; step > 0.7; step /= 2) for (const [x, y, s] of [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [0, 0, 1.06], [0, 0, 0.94]]) { const w = b.w * s, h = b.h * s, m = { x: b.x + x * step + (b.w - w) / 2, y: b.y + y * step + (b.h - h) / 2, w, h }, v = this.fit(p, m); if (v > c) { c = v; b = m; } } return [b, c]; }
  // A plain thing has too few corners to follow. It is looked for around where it just was.
  near(p) { let top = null; const b = this.box; for (const x of [-0.3, -0.1, 0.1, 0.3]) for (const y of [-0.3, -0.1, 0.1, 0.3]) { const [m, c] = this.climb(p, { ...b, x: b.x + x * b.w, y: b.y + y * b.h }); if (!top || c > top[1]) top = [m, c]; } this.score = top[1]; if (top[1] < 0.85 || inside(top[0], p.w, p.h) < 0.45) return null; this.bad = 0; this.box = top[0]; return top[0]; }
  fit(p, b) { const s = look(p, wide(b)); return s.flat ? 0 : Math.max(alike(s, this.first), alike(s, this.now)); }
}
