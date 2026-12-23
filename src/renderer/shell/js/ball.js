// The Golem ball: a textured lacrosse ball that turns by itself and that you can spin, with a small moon for every open assignment.
import { h, fill, icon, safeLink, day, dayName, clock } from './lib.js';
import { state, nav } from './state.js';
const MW = 512, MH = 256, PANEL = Math.cos(38 * Math.PI / 180), GROOVE = Math.cos(39.5 * Math.PI / 180), TR = Math.sin(38 * Math.PI / 180), TS = 160;
const TILT = -18 * Math.PI / 180, RX = 250 / 520, RY = 70 / 520, MOST = 24, FRAME = 1000 / 32;
const calm = matchMedia('(prefers-reduced-motion: reduce)'), still = () => calm.matches || document.documentElement.classList.contains('still');
let bump = null; // the rubber surface, made once
const rough = (x, y, z) => { let n = (x * 374761393 + y * 668265263 + z * 2147483647) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); n ^= n >>> 16; return (n >>> 0) / 4294967296; };
function surface() {
  const out = new Float32Array(MW * MH), S = 22;
  for (let j = 0; j < MH; j++) {
    const lat = (0.5 - (j + 0.5) / MH) * Math.PI, cl = Math.cos(lat), y = Math.sin(lat);
    for (let i = 0; i < MW; i++) {
      const lon = ((i + 0.5) / MW) * 2 * Math.PI - Math.PI, px = cl * Math.sin(lon) * S, py = y * S, pz = cl * Math.cos(lon) * S, cx = Math.floor(px), cy = Math.floor(py), cz = Math.floor(pz); let near = 9, next = 9;
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) { const gx = cx + a, gy = cy + b, gz = cz + c, dx = gx + rough(gx, gy, gz) - px, dy = gy + rough(gy, gz, gx) - py, dz = gz + rough(gz, gx, gy) - pz, d = dx * dx + dy * dy + dz * dz; if (d < near) { next = near; near = d; } else if (d < next) next = d; }
      out[j * MW + i] = Math.min(1, (Math.sqrt(next) - Math.sqrt(near)) * 3) - 0.6 + Math.sqrt(near) * 0.3;
    }
  }
  return out;
}
function lettering() {
  const c = h('canvas', { width: TS, height: TS }), t = c.getContext('2d'), out = new Float32Array(TS * TS); t.textAlign = 'center'; t.textBaseline = 'middle'; t.font = '600 30px "Segoe UI", system-ui, sans-serif'; t.fillText('GOLEM', TS / 2, TS / 2);
  const d = t.getImageData(0, 0, TS, TS).data; for (let k = 0; k < out.length; k++) out[k] = d[k * 4 + 3] / 255; return out;
}
function turningBall() {
  const el = h('canvas.ball', { 'aria-hidden': 'true' }), g = el.getContext('2d'), text = lettering(); let N = 0, img = null, pix = null, R = [1, 0, 0, 0, 1, 0, 0, 0, 1], vx = 0, vy = 0, drag = null;
  const resize = () => {
    const n = Math.max(80, Math.min(300, Math.round((el.clientWidth || 200) * Math.min(devicePixelRatio || 1, 2)))); if (n === N) return; N = n; el.width = el.height = N; img = g.createImageData(N, N); const p = [], L = [-0.45, -0.55, 0.7], ln = Math.hypot(...L); L.forEach((v, i) => { L[i] = v / ln; });
    for (let py = 0; py < N; py++) for (let px = 0; px < N; px++) { const x = (px + 0.5) / N * 2 - 1, y = (py + 0.5) / N * 2 - 1, r2 = x * x + y * y; if (r2 > 1) continue; const z = Math.sqrt(1 - r2), light = Math.max(0, x * L[0] + y * L[1] + z * L[2]), hn = Math.hypot(L[0], L[1], L[2] + 1), shine = Math.max(0, (x * L[0] + y * L[1] + z * (L[2] + 1)) / hn) ** 40; p.push(py * N + px, x, -y, z, 0.3 + light * 0.7, shine, Math.min(1, (1 - z) * 1.1) ** 2 * 0.55, Math.min(1, (1 - Math.sqrt(r2)) * N / 2)); }
    pix = Float32Array.from(p);
  };
  const paint = () => {
    resize(); const d = img.data, [a, b, c, e, f, k, l, m, n] = R; d.fill(0);
    for (let q = 0; q < pix.length; q += 8) {
      const o = pix[q] * 4, x = pix[q + 1], y = pix[q + 2], z = pix[q + 3], bx = a * x + e * y + l * z, by = b * x + f * y + m * z, bz = c * x + k * y + n * z; let rel = 0;
      if (bz > PANEL) { const tx = Math.round((bx / TR * 0.5 + 0.5) * (TS - 1)), ty = Math.round((-by / TR * 0.5 + 0.5) * (TS - 1)); if (tx >= 0 && ty >= 0 && tx < TS && ty < TS) rel = -0.45 * text[ty * TS + tx]; }
      else if (bz > GROOVE) rel = -0.2;
      else if (bump) { const i = ((Math.atan2(bx, bz) + Math.PI) / (2 * Math.PI) * MW) | 0, j = ((0.5 - Math.asin(Math.max(-1, Math.min(1, by))) / Math.PI) * MH) | 0; rel = bump[Math.min(MH - 1, j) * MW + Math.min(MW - 1, i)] * 0.1; }
      const sh = pix[q + 4] * (1 + rel), sp = pix[q + 5] * (bz > PANEL ? 0.55 : 0.18) * 255, t = pix[q + 6];
      d[o] = (250 - 90 * t) * sh + sp; d[o + 1] = (244 - 148 * t) * sh + sp; d[o + 2] = (238 - 148 * t) * sh + sp; d[o + 3] = 255 * pix[q + 7];
    }
    g.putImageData(img, 0, 0);
  };
  const rotate = (ax, ay, ang) => {
    const n = Math.hypot(ax, ay); if (!n || !ang) return; const ux = ax / n, uy = ay / n, s = Math.sin(ang), co = Math.cos(ang), t = 1 - co, M = [t * ux * ux + co, t * ux * uy, s * uy, t * ux * uy, t * uy * uy + co, -s * ux, -s * uy, s * ux, co], o = R.slice();
    for (let r = 0; r < 3; r++) { for (let c = 0; c < 3; c++) R[r * 3 + c] = M[r * 3] * o[c] + M[r * 3 + 1] * o[3 + c] + M[r * 3 + 2] * o[6 + c]; const len = Math.hypot(R[r * 3], R[r * 3 + 1], R[r * 3 + 2]); for (let c = 0; c < 3; c++) R[r * 3 + c] /= len; }
  };
  el.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, t: performance.now() }; vx = vy = 0; el.setPointerCapture(e.pointerId); });
  el.addEventListener('pointermove', e => { if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y, now = performance.now(), dt = Math.max(8, now - drag.t) / 1000, r = (el.clientWidth || 200) / 2; rotate(dy, dx, Math.hypot(dx, dy) / r); vx = dy / r / dt; vy = dx / r / dt; drag = { x: e.clientX, y: e.clientY, t: now }; paint(); });
  const drop = () => { if (drag && performance.now() - drag.t > 90) vx = vy = 0; drag = null; }; el.addEventListener('pointerup', drop); el.addEventListener('pointercancel', drop);
  return { el, paint, step(dt) { if (drag) return; const sp = Math.hypot(vx, vy); if (sp > 0.05) { rotate(vx, vy, sp * dt); const less = 0.35 ** dt; vx *= less; vy *= less; } else if (still()) return; else { vx = vy = 0; rotate(0, 1, 0.18 * dt); } paint(); } };
}
const wobble = (i, k) => { const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };
const dueText = a => { if (!a.due) return 'No due date'; const at = String(a.due), t = at.length > 10 ? new Date(at) : new Date(+day(at) + 864e5 - 6e4); return (t < new Date() ? 'Overdue, was due ' : 'Due ') + dayName(at).replace(/^(Today|Tomorrow|Yesterday)$/, w => w.toLowerCase()) + (at.length > 10 ? ' at ' + clock(at) : ''); };
const soon = a => !!a.due && (String(a.due).length > 10 ? Date.parse(a.due) : +day(a.due) + 864e5) - Date.now() < 864e5;

// The ball with its moons. Call end() when it leaves the page.
export function golemBall() {
  const ball = turningBall(), moons = h('div.moons'), card = h('div.mooncard', { hidden: true }), el = h('div.orbit', { role: 'group', 'aria-label': 'Golem and your open assignments' }, ball.el, moons, card); let list = [], angle = 0, held = false, shown = -1, last = 0, frame = 0, over = false, shut = 0;
  const place = () => {
    const w = el.clientWidth, half = el.clientHeight / 2; if (!w) return;
    [...moons.children].forEach((m, i) => {
      const j1 = wobble(i, 1), j2 = wobble(i, 2), a = angle * (0.75 + wobble(i, 3) * 0.6) + i / list.length * Math.PI * 2 + j1 * 0.5, tilt = TILT + (j2 - 0.5) * 0.35, ex = Math.cos(a) * RX * (0.84 + j1 * 0.16) * w, ey = Math.sin(a) * RY * (0.7 + j2 * 0.9) * w, x = ex * Math.cos(tilt) - ey * Math.sin(tilt), y = ex * Math.sin(tilt) + ey * Math.cos(tilt), back = Math.sin(a) < 0, behind = back && Math.hypot(x, y) < ball.el.clientWidth / 2;
      m.style.transform = `translate(${(w / 2 + x).toFixed(1)}px,${(half + y).toFixed(1)}px) translate(-50%,-50%) scale(${back ? 0.72 : 1})`; m.style.opacity = behind ? 0 : back ? 0.6 : 1; m.style.pointerEvents = behind ? 'none' : 'auto'; m.style.zIndex = back ? 0 : 2;
    });
  };
  const hide = () => { shown = -1; card.hidden = true; held = false; }, leave = () => { clearTimeout(shut); shut = setTimeout(() => { if (!card.matches(':hover') && !el.querySelector('.moon:hover, .moon:focus-visible, .mooncard :focus')) hide(); }, 250); };
  const tell = i => {
    clearTimeout(shut); const a = list[i], m = moons.children[i]; if (!a || !m) return; shown = i; held = true; place();
    fill(card, h('b', a.title), a.course && h('div.muted.small', a.course), h('div.small', { class: soon(a) ? 'hot' : 'muted' }, dueText(a)), h('div.row', a.url && safeLink(a.url, 'Open in Canvas'), h('button.link', { onclick: () => nav.go('school') }, 'School'))); card.hidden = false;
    const box = el.getBoundingClientRect(), r = m.getBoundingClientRect(), up = r.top - box.top - card.offsetHeight - 10; card.style.left = Math.max(0, Math.min(box.width - card.offsetWidth, r.left - box.left + r.width / 2 - card.offsetWidth / 2)) + 'px'; card.style.top = (up + box.top > 70 ? up : r.bottom - box.top + 10) + 'px';
  };
  card.addEventListener('mouseleave', leave); el.addEventListener('keydown', e => { if (e.key === 'Escape' && shown >= 0) hide(); });
  // The moons wait while the mouse is on their ring, so they are easy to point at.
  el.addEventListener('mousemove', e => { const b = el.getBoundingClientRect(), x = e.clientX - b.left - b.width / 2, y = e.clientY - b.top - b.height / 2, ux = x * Math.cos(TILT) + y * Math.sin(TILT), uy = y * Math.cos(TILT) - x * Math.sin(TILT), r = Math.hypot(ux / (RX * b.width), uy / (RY * b.width)); over = r > 0.6 && r < 1.5; }); el.addEventListener('mouseleave', () => { over = false; });
  const update = () => { list = (state.today?.assignments || []).slice(0, MOST); hide(); fill(moons, list.map((a, i) => h('button.moon', { class: soon(a) ? 'hot' : '', 'aria-label': `${a.title}. ${dueText(a)}`, onmouseenter: () => tell(i), onmouseleave: leave, onfocus: () => tell(i), onblur: leave, onclick: () => tell(i) }))); place(); };
  const loop = now => { frame = requestAnimationFrame(loop); if (now - last < FRAME) return; const dt = Math.min(0.06, (now - last) / 1000); last = now; if (document.hidden) return; ball.step(dt); if (!held && !over && !still()) { angle += dt * 0.22; place(); } };
  const size = new ResizeObserver(() => { if (el.clientWidth) { ball.paint(); place(); } }); size.observe(el);
  update(); frame = requestAnimationFrame(loop); const made = bump ? 0 : setTimeout(() => { bump = surface(); if (el.isConnected) ball.paint(); }, 60);
  return { el, update, end() { cancelAnimationFrame(frame); clearTimeout(made); clearTimeout(shut); size.disconnect(); } };
}
