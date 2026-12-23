// Liquid glass. The big panes are painted once from the sky behind them, so scrolling stays as fast as without glass.
// Small floating things (menus, messages, the search bar) use a live lens that bends whatever is behind them.
import { effects } from './lib.js';

const PANES = ['rail', 'sidebar', 'stage', 'panel'], root = document.documentElement;
const RIM = 16, SHRINK = 4;                       // width of the bent edge in pixels, and how much smaller the blurred sky is
// How bright the sky may get inside a pane, so white text (or dark text in the light theme) always stays easy to read
const TONES = { night: { base: [28, 28, 29], reach: 50, gain: 4.5 }, clear: { base: [18, 18, 20], reach: 105, gain: 4 }, frosted: { base: [36, 35, 33], reach: 20, gain: 2 }, light: { base: [247, 245, 239], reach: -30, gain: 2.2 }, rim: { base: [44, 44, 46], reach: 165, gain: 3.2 } };
let sky, cv, maps = {}, due = 0, bars = null;

const on = () => root.classList.contains('glass'), isLight = () => root.dataset.theme === 'light';
export function tone([r, g, b], { base, reach, gain }) {
  const top = Math.max(r, g, b); if (!top) return base;
  const lit = 1 - Math.exp(-gain * top / 255);
  return base.map((v, i) => { const c = [r, g, b][i] / top; return reach < 0 ? v + reach * lit * (1.15 - c) : v + reach * lit * c; });
}
// The sky, made smaller, blurred and brought into a safe range
function map(name, blur, shrink) {
  if (maps[name]) return maps[name];
  const m = document.createElement('canvas'); m.width = Math.max(1, Math.ceil(innerWidth / shrink)); m.height = Math.max(1, Math.ceil(innerHeight / shrink));
  const c = m.getContext('2d', { willReadFrequently: true }), out = blur * 2 / shrink; c.filter = blur ? `blur(${blur / shrink}px)` : 'none';
  c.drawImage(sky, -out, -out, m.width + 2 * out, m.height + 2 * out);
  const img = c.getImageData(0, 0, m.width, m.height), d = img.data, t = TONES[name];
  for (let i = 0; i < d.length; i += 4) { const v = tone([d[i], d[i + 1], d[i + 2]], t); d[i] = v[0]; d[i + 1] = v[1]; d[i + 2] = v[2]; d[i + 3] = 255; }
  c.putImageData(img, 0, 0); return maps[name] = m;
}
const shape = (x, y, w, h, r) => { const p = new Path2D(); p.roundRect(x, y, w, h, Math.max(0, Math.min(r, w / 2, h / 2))); return p; };
function pane(c, el) {
  const { left: x, top: y, width: w, height: h } = el.getBoundingClientRect(); if (w < 30 || h < 30 || getComputedStyle(el).visibility === 'hidden') return;
  const light = isLight() && !el.closest('.night'), clear = el.classList.contains('clear'), r = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, whole = shape(x, y, w, h, r);
  const calm = root.dataset.glass === 'frosted', body = light ? map('light', 30, SHRINK) : calm ? map('frosted', 40, SHRINK) : clear ? map('clear', 2, 2) : map('night', 11, SHRINK), sharp = light ? body : map('rim', 2, 2);
  c.save(); c.shadowColor = '#000a'; c.shadowBlur = 26; c.shadowOffsetY = 10; c.fillStyle = '#111'; c.fill(whole); c.restore();
  c.save(); c.clip(whole); c.drawImage(body, 0, 0, innerWidth, innerHeight);
  // the edge works like a lens: every ring shows the sky from a little further in
  const rings = calm ? 0 : RIM; for (let i = 0; i < rings; i++) {
    const t = 1 - i / rings, pull = t * t * 34, sx = w / Math.max(40, w - 2 * pull), sy = h / Math.max(40, h - 2 * pull), ring = shape(x + i, y + i, w - 2 * i, h - 2 * i, r - i); ring.addPath(shape(x + i + 1, y + i + 1, w - 2 * i - 2, h - 2 * i - 2, r - i - 1));
    c.save(); c.clip(ring, 'evenodd'); c.globalAlpha = 0.75 * t + 0.05; c.translate(x + w / 2, y + h / 2); c.scale(sx, sy); c.translate(-x - w / 2, -y - h / 2); c.drawImage(sharp, 0, 0, innerWidth, innerHeight); c.restore();
  }
  const sheen = c.createLinearGradient(x, y, x + Math.min(w, 260) * 0.4, y + Math.min(h, 260)); sheen.addColorStop(0, light ? '#ffffffb0' : '#ffffff1f'); sheen.addColorStop(1, '#ffffff00'); c.fillStyle = sheen; c.fillRect(x, y, w, h); c.restore();
  // light catches the top left and the bottom right of the rim
  const edge = c.createLinearGradient(x, y, x + w, y + h); for (const [at, a] of [[0, 0.62], [0.16, 0.22], [0.5, 0.09], [0.84, 0.18], [1, 0.46]]) edge.addColorStop(at, `rgba(255,255,255,${calm ? a * 0.5 : a})`);
  c.lineWidth = 1.2; c.strokeStyle = edge; c.stroke(shape(x + 0.6, y + 0.6, w - 1.2, h - 1.2, r - 0.6));
}
function paint() {
  due = 0; cv.hidden = !on() || document.querySelector('#app').hidden; if (cv.hidden || !innerWidth || !innerHeight || !sky.width) return;
  const k = Math.min(2, devicePixelRatio || 1), W = Math.round(innerWidth * k), H = Math.round(innerHeight * k), c = cv.getContext('2d');
  if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; } c.setTransform(k, 0, 0, k, 0, 0); c.clearRect(0, 0, innerWidth, innerHeight);
  for (const id of PANES) { const el = document.getElementById(id); if (!el.hidden) pane(c, el); }
}
export function refreshGlass({ sky: fresh = false } = {}) { if (fresh) maps = {}; if (cv && !due) due = requestAnimationFrame(paint); }
export function setGlass(kind) { root.classList.toggle('glass', kind !== 'off'); root.dataset.glass = kind; for (const el of document.querySelectorAll('[data-lens]')) el.style.backdropFilter = ''; watchBars(); refreshGlass(); }
// The search bar and the status button are made again with every page, so they get a new lens each time
function watchBars() { if (!bars) return; bars.disconnect(); document.querySelectorAll('.searchbar,.status').forEach(x => bars.observe(x)); }

// A lens for one small element: a picture of how far each pixel is bent, used by the browser on what lies behind it
let count = 0, defs = null;
export function lens(el, { bend = 26, blur = 5 } = {}) {
  if (!on() || root.dataset.glass === 'frosted') return;
  const w = Math.round(el.offsetWidth), h = Math.round(el.offsetHeight); if (w < 24 || h < 20 || w * h > 700000) return;
  const r = Math.min(parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, w / 2, h / 2), rim = Math.min(18, h / 3), k = document.createElement('canvas'); k.width = w; k.height = h;
  const c = k.getContext('2d'), img = c.createImageData(w, h), d = img.data;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4; d[i] = d[i + 1] = 128; d[i + 2] = 0; d[i + 3] = 255; if (x > rim + r && x < w - rim - r && y > rim && y < h - rim) continue;
    const qx = Math.abs(x + 0.5 - w / 2) - (w / 2 - r), qy = Math.abs(y + 0.5 - h / 2) - (h / 2 - r), ax = Math.max(qx, 0), ay = Math.max(qy, 0), len = Math.hypot(ax, ay), deep = r - len - Math.min(Math.max(qx, qy), 0);
    if (deep > rim) continue; const t = Math.pow(1 - Math.max(0, deep) / rim, 2), nx = len ? ax / len : qx > qy ? 1 : 0, ny = len ? ay / len : qx > qy ? 0 : 1;
    d[i] = 128 - 127 * t * nx * Math.sign(x + 0.5 - w / 2); d[i + 1] = 128 - 127 * t * ny * Math.sign(y + 0.5 - h / 2);
  }
  c.putImageData(img, 0, 0);
  const svg = (tag, a) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const [n, v] of Object.entries(a)) e.setAttribute(n, v); return e; };
  if (!defs) { defs = svg('svg', { width: 0, height: 0, 'aria-hidden': 'true', class: 'lenses' }); document.body.append(defs); }
  el.dataset.lens ||= 'lens' + ++count; const id = el.dataset.lens; document.getElementById(id)?.remove();
  const f = svg('filter', { id, x: 0, y: 0, width: w, height: h, filterUnits: 'userSpaceOnUse', primitiveUnits: 'userSpaceOnUse', 'color-interpolation-filters': 'sRGB' });
  f.append(svg('feImage', { href: k.toDataURL(), x: 0, y: 0, width: w, height: h, result: 'bend', preserveAspectRatio: 'none' }), svg('feDisplacementMap', { in: 'SourceGraphic', in2: 'bend', scale: bend * 2, xChannelSelector: 'R', yChannelSelector: 'G' }));
  defs.append(f); el.style.backdropFilter = `blur(${blur}px) url(#${id}) saturate(1.7)`;
  for (const old of [...defs.children]) if (!document.querySelector(`[data-lens="${old.id}"]`)) old.remove();
}

export function startGlass(canvas) {
  sky = canvas; effects.lens = lens; cv = document.querySelector('#frost');
  const see = new ResizeObserver(() => refreshGlass()); for (const id of PANES) see.observe(document.getElementById(id));
  new MutationObserver(() => refreshGlass()).observe(document.querySelector('#stage'), { attributes: true, attributeFilter: ['class'] });
  new MutationObserver(() => refreshGlass()).observe(root, { attributes: true, attributeFilter: ['data-theme', 'data-glass'] });
  bars = new ResizeObserver(list => list.forEach(x => lens(x.target, { bend: 14, blur: 2 })));
  new MutationObserver(watchBars).observe(document.querySelector('#top'), { childList: true, subtree: true });
  // a soft light follows the pointer over buttons and cards
  addEventListener('pointermove', e => { const el = on() && e.target.closest?.('.btn,.card,.maker,.searchbar,.status,.composer,.chip'); if (el) { const b = el.getBoundingClientRect(); el.style.setProperty('--mx', e.clientX - b.left + 'px'); el.style.setProperty('--my', e.clientY - b.top + 'px'); } }, { passive: true });
  refreshGlass({ sky: true });
}
