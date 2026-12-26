'use strict';
// The ring on a video call: it has to stay on the thing, and go away rather than jump to something else.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const load = () => import('data:text/javascript;base64,' + fs.readFileSync(path.join(__dirname, '../../src/main/texts/live/track.js')).toString('base64'));
// A pretend camera: a patterned background that slides a little, and a card with another pattern at x, y in size s.
const noise = (seed, cell) => { const m = new Map(), r = (i, j) => { const k = i + ',' + j; if (!m.has(k)) { const v = Math.sin((i * 127.1 + j * 311.7 + seed * 74.7)) * 43758.5453; m.set(k, v - Math.floor(v)); } return m.get(k); }; return (x, y) => { const a = x / cell, b = y / cell, i = Math.floor(a), j = Math.floor(b), u = a - i, v = b - j; return (r(i, j) * (1 - u) + r(i + 1, j) * u) * (1 - v) + (r(i, j + 1) * (1 - u) + r(i + 1, j + 1) * u) * v; }; };
const back = noise(3, 12), card = noise(9, 7), W = 320, H = 180;
const scene = (x, y, s = 1, slide = 0, light = 1, hidden = false) => { const d = new Float32Array(W * H), w = 60 * s, h = 44 * s; for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const u = (i - x) / s, v = (j - y) / s; d[j * W + i] = light * (!hidden && i >= x && i < x + w && j >= y && j < y + h ? 90 + 160 * card(u, v) : 20 + 110 * back(i + slide, j)); } return { d, w: W, h: H }; };
const overlap = (a, b) => { const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y); if (w <= 0 || h <= 0) return 0; return w * h / (a.w * a.h + b.w * b.h - w * h); };

test('the ring follows a thing that moves, comes closer and gets darker', async () => {
  const { Track } = await load(), at = t => ({ x: 40 + t * 2.4, y: 60 + 25 * Math.sin(t / 9), s: 1 + t / 160 }), T = new Track(scene(40, 60), { x: 40, y: 60, w: 60, h: 44 }); let low = 1;
  for (let t = 1; t < 70; t++) { const a = at(t), b = T.step(scene(a.x, a.y, a.s, t * 0.6, 1 - t / 250), t * 66); assert.ok(b, 'lost at ' + t); low = Math.min(low, overlap(b, { x: a.x, y: a.y, w: 60 * a.s, h: 44 * a.s })); } assert.ok(low > 0.75, String(low));
});
test('a thing that leaves has no ring, and gets it back when it returns', async () => {
  const { Track } = await load(), T = new Track(scene(120, 60), { x: 120, y: 60, w: 60, h: 44 }); let t = 0; const go = (x, hidden) => T.step(scene(x, 60, 1, 0, 1, hidden), t += 66);
  for (let x = 120; x < 340; x += 6) go(x); for (let i = 0; i < 10; i++) assert.equal(go(0, true), null, 'nothing is there'); let b = null; for (let i = 0; i < 20; i++) b = go(90) || b; assert.ok(b && overlap(b, { x: 90, y: 60, w: 60, h: 44 }) > 0.7, 'found again'); assert.equal(T.over, false);
  for (let i = 0; i < 250; i++) go(0, true); assert.equal(T.over, true, 'it stops looking after a while'); assert.equal(go(90), null);
});
test('an empty patch of wall cannot be followed, and says so', async () => { const { Track } = await load(); assert.equal(new Track({ d: new Float32Array(W * H).fill(120), w: W, h: H }, { x: 100, y: 50, w: 60, h: 44 }).over, true); });
