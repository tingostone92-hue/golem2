// A short asteroid shower after unlocking, in the gold and grey of the sky behind Golem. It is only drawn: it covers nothing that can be
// pressed, holds nothing up, and is gone after about two seconds. With Reduce motion it does not play.
const MARK = 'golem-unlocked', LONG = 2100, GOLD = ['#f3d28a', '#d4b072', '#ffe6b0'], ROCK = ['#bfb6a6', '#8d8576', '#6d675c'];
// Set right after the PIN was right. The window then opens again, and the mark is used up there.
export const arm = () => { try { sessionStorage.setItem(MARK, String(Date.now())); } catch { /* then there is no shower */ } };
export function armed() { try { const t = +sessionStorage.getItem(MARK); sessionStorage.removeItem(MARK); return t > 0 && Date.now() - t < 15000; } catch { return false; } }
const still = () => document.documentElement.classList.contains('still') || matchMedia('(prefers-reduced-motion: reduce)').matches;
// The rocks: each has its start, its way, its size and when it sets off, as parts of the window. They all come from the upper right.
export function rocks(n, R = Math.random) {
  return Array.from({ length: n }, (_, i) => { const big = i < 3, size = big ? 9 + R() * 7 : 2 + R() * R() * 5, gold = big ? i === 0 : R() < 0.45; return { x: 0.25 + R() * 1.05, y: -0.12 - R() * 0.25, wait: big ? 0.05 + i * 0.16 : R() * 0.5, time: (big ? 0.62 : 0.38) + R() * 0.16, way: 1.15 + R() * 0.35, lean: 0.62 + R() * 0.12, size, color: (gold ? GOLD : ROCK)[Math.floor(R() * 3)], tail: gold ? 1 : 0.45, turn: (R() - 0.5) * 9, shape: Array.from({ length: 8 }, () => 0.68 + R() * 0.32) }; });
}
export function shower() {
  if (still() || document.hidden || document.querySelector('.shower')) return null; const cv = document.createElement('canvas'), c = cv.getContext('2d'), dpr = Math.min(1.5, devicePixelRatio || 1), W = innerWidth, H = innerHeight; if (!c || !W || !H) return null;
  cv.className = 'shower'; cv.setAttribute('aria-hidden', 'true'); cv.width = W * dpr; cv.height = H * dpr; c.setTransform(dpr, 0, 0, dpr, 0, 0); document.body.append(cv); const all = rocks(Math.round(Math.min(46, 20 + W * H / 60000))), began = performance.now(); let frame = 0;
  const end = () => { cancelAnimationFrame(frame); clearTimeout(late); cv.remove(); }, late = setTimeout(end, LONG + 1500); // also when no frame is drawn any more
  const draw = now => {
    const t = (now - began) / LONG; if (t >= 1 || document.hidden || still()) { end(); return; } c.clearRect(0, 0, W, H); const fade = t > 0.8 ? (1 - t) / 0.2 : 1;
    for (const r of all) {
      const p = (t - r.wait) / r.time; if (p <= 0 || p >= 1) continue; const go = p * (0.6 + 0.4 * p) * r.way * H * 1.25, x = r.x * W - go * r.lean, y = r.y * H + go, a = fade * Math.min(1, p * 5) * Math.min(1, (1 - p) * 4), long = (40 + r.size * 13) * r.tail * Math.min(1, p * 3), k = Math.hypot(r.lean, 1), tx = x + long * r.lean / k, ty = y - long / k;
      const g = c.createLinearGradient(x, y, tx, ty); g.addColorStop(0, r.color); g.addColorStop(1, 'rgba(212,176,114,0)'); c.globalAlpha = a * 0.55; c.strokeStyle = g; c.lineCap = 'round'; c.lineWidth = Math.max(1, r.size * 0.8); c.beginPath(); c.moveTo(x, y); c.lineTo(tx, ty); c.stroke();
      c.globalAlpha = a; c.fillStyle = r.color; if (r.size < 4) { c.fillRect(x - r.size / 2, y - r.size / 2, r.size, r.size); continue; } c.save(); c.translate(x, y); c.rotate(r.turn * p); c.beginPath(); r.shape.forEach((s, i) => { const w = i / 8 * Math.PI * 2; c.lineTo(Math.cos(w) * r.size * s, Math.sin(w) * r.size * s); }); c.closePath(); c.fill(); c.globalAlpha = a * 0.35; c.fillStyle = '#1b1712'; c.beginPath(); c.arc(r.size * 0.25, r.size * 0.2, r.size * 0.32, 0, Math.PI * 2); c.fill(); c.restore();
    }
    frame = requestAnimationFrame(draw);
  }; frame = requestAnimationFrame(draw); return end;
}
