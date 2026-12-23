// The starry sky behind the whole window: stars, a dust band and the planet, lit by the real time of day.
let cv = null, painted = () => {};
// sunrise and sunset for Seattle on a given day, in local minutes after midnight (NOAA method)
function sunTimes(d) {
  const lat = 47.6062 * Math.PI / 180, lon = -122.3321, rad = Math.PI / 180;
  const start = new Date(d.getFullYear(), 0, 0), n = Math.floor((d - start) / 864e5);
  const g = 2 * Math.PI / 365 * (n - 1);
  const eq = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const decl = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  const ha = Math.acos(Math.cos(90.833 * rad) / (Math.cos(lat) * Math.cos(decl)) - Math.tan(lat) * Math.tan(decl)) / rad;
  const noonUTC = 720 - 4 * lon - eq, off = -new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12).getTimezoneOffset();
  return { rise: noonUTC - 4 * ha + off, set: noonUTC + 4 * ha + off };
}

/* The planet: draws the big planet edge in the bottom right, lit by the real time of day.
   state = { now: minutes since midnight, rise: sunrise minutes, set: sunset minutes } */
function planet(c, W, H, st) {
  let seed = 20261216; const R = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
  const day = st.now >= st.rise && st.now <= st.set, len = st.set - st.rise;
  const f = (st.now - st.rise) / len;                       // 0 at sunrise, 1 at sunset
  const near = Math.min(Math.abs(st.now - st.rise), Math.abs(st.now - st.set)); // minutes from sunrise or sunset
  const twi = Math.max(0, 1 - near / 50);                    // 1 right at sunrise/sunset
  const light = day ? Math.min(1, Math.sin(Math.PI * Math.max(0, Math.min(1, f))) * 1.6 + 0.15) : twi * 0.25;
  const spin = (st.now / 1440) * Math.PI * 2;               // the view turns once a day
  const pr = Math.max(W * 0.42, H * 0.68), px = W * 1.07, py = H * 0.74 + pr;
  // the part of the edge that is on screen: from where it meets the bottom to where it meets the right side
  const xb = px - Math.sqrt(Math.max(0, pr * pr - (py - H) * (py - H)));
  const a0 = Math.atan2(H - py, xb - px), a1 = px > W ? -Math.acos(Math.min(1, (W - px) / pr)) : -0.05;
  // the sun: on the limb at sunrise (left end) and sunset (right end), hidden behind the planet otherwise
  let sunA = null;
  if (twi > 0) sunA = st.now < (st.rise + st.set) / 2 ? a0 + (a1 - a0) * 0.3 : a0 + (a1 - a0) * 0.72;
  const up = sunA === null ? 0 : Math.max(-10, Math.min(40, (st.now < (st.rise + st.set) / 2 ? st.now - st.rise : st.set - st.now))) * 0.9;
  const sx = sunA === null ? 0 : px + Math.cos(sunA) * (pr + up), sy = sunA === null ? 0 : py + Math.sin(sunA) * (pr + up);
  if (sunA !== null) {
    const g = c.createRadialGradient(sx, sy, 0, sx, sy, pr * 0.5);
    g.addColorStop(0, `rgba(255,236,200,${0.55 * twi})`); g.addColorStop(0.15, `rgba(255,190,110,${0.28 * twi})`); g.addColorStop(1, 'rgba(255,170,90,0)');
    c.globalAlpha = 1; c.fillStyle = g; c.fillRect(0, 0, W, H);
    const core = c.createRadialGradient(sx, sy, 0, sx, sy, 44); core.addColorStop(0, `rgba(255,252,240,${twi})`); core.addColorStop(0.35, `rgba(255,230,170,${0.8 * twi})`); core.addColorStop(1, 'rgba(255,210,140,0)');
    c.fillStyle = core; c.fillRect(sx - 48, sy - 48, 96, 96);
  }
  // planet surface: oceans, land, ice and clouds, lit from the sun
  { const off = planet.off || (planet.off = document.createElement('canvas')), k = 0.5; off.width = Math.round(W * k); off.height = Math.round(H * k); // half size is enough for the ground
    const oc = off.getContext('2d'); oc.clearRect(0, 0, off.width, off.height); surface(oc, off.width, off.height, st, { px: px * k, py: py * k, pr: pr * k, light, sunA, twi }); c.drawImage(off, 0, 0, W, H); }
  // atmosphere rim: gold by day, amber at sunrise/sunset, a faint thread at night
  const rimA = 0.25 + 0.65 * Math.max(light, twi);
  c.globalAlpha = 1; c.lineWidth = 2.2; c.strokeStyle = `rgba(255,236,200,${rimA})`; c.shadowColor = 'rgba(255,220,160,.9)'; c.shadowBlur = 18;
  c.beginPath(); c.arc(px, py, pr, a0, a1); c.stroke(); c.shadowBlur = 0;
  c.lineWidth = 26; c.strokeStyle = `rgba(212,176,114,${0.04 + 0.08 * Math.max(light, twi)})`; c.beginPath(); c.arc(px, py, pr + 12, a0, a1); c.stroke();
  if (sunA !== null) { // the glow pooled along the rim near the sun
    c.lineCap = 'round'; for (let k = 0; k < 3; k++) { c.lineWidth = 3 + k * 8; c.strokeStyle = `rgba(255,${190 - k * 25},${110 - k * 20},${(0.35 - k * 0.1) * twi})`; c.beginPath(); c.arc(px, py, pr + 1 + k * 3, sunA - 0.09 + k * 0.01, sunA + 0.09 - k * 0.01); c.stroke(); } c.lineCap = 'butt';
    c.globalAlpha = 0.7 * twi; c.strokeStyle = 'rgba(255,226,170,.6)'; c.lineWidth = 2; c.beginPath(); c.lineWidth = 1; c.moveTo(sx - 90, sy + 45); c.lineTo(sx + 90, sy - 45); c.stroke(); c.globalAlpha = 1;
  }
  c.globalAlpha = 1;
}

/* the sky behind it: a full field of stars at night, mostly washed out while the sun is up */
function stars(c, W, H, st) {
  const day = st.now >= st.rise && st.now <= st.set, f = (st.now - st.rise) / (st.set - st.rise);
  const near = Math.min(Math.abs(st.now - st.rise), Math.abs(st.now - st.set)), twi = Math.max(0, 1 - near / 50);
  const light = day ? Math.min(1, Math.sin(Math.PI * Math.max(0, Math.min(1, f))) * 1.6 + 0.15) : twi * 0.25;
  const vis = 1 - 0.8 * light;
  let seed = 4242; const R = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
  const top = c.createLinearGradient(0, 0, 0, H); top.addColorStop(0, '#050506'); top.addColorStop(1, light > 0.3 ? `rgb(${12 + 10 * light | 0},${10 + 8 * light | 0},${8 + 4 * light | 0})` : '#050506');
  c.globalAlpha = 1; c.fillStyle = top; c.fillRect(0, 0, W, H);
  const A = W * H / 1e6, n = 900 * A;
  for (let i = 0; i < n; i++) { const x = R() * W, y = R() * H, b = R(), big = R() < 0.08; if (b > vis + 0.15 && !big) continue;
    c.globalAlpha = (0.25 + b * 0.65) * Math.max(0.12, vis); c.fillStyle = R() < 0.25 ? '#f3e2bd' : '#ffffff'; c.fillRect(x, y, big ? 1.7 : 1, big ? 1.7 : 1); }
  for (let i = 0; i < 12; i++) { const x = R() * W, y = R() * H * 0.85, g = c.createRadialGradient(x, y, 0, x, y, 7); g.addColorStop(0, 'rgba(255,245,225,.9)'); g.addColorStop(1, 'rgba(255,245,225,0)'); c.globalAlpha = vis; c.fillStyle = g; c.fillRect(x - 7, y - 7, 14, 14); }
  c.globalAlpha = 1;
}

/* The planet surface: oceans, land, mountains, ice and clouds, drawn pixel by pixel on the part of the
   planet that is on screen. It turns once a day and is lit from where the sun is. */
function surface(c, W, H, st, g) {
  const { px, py, pr, light, sunA, twi } = g;
  // 3D value noise
  const P = new Uint8Array(512); { let s = 77; for (let i = 0; i < 256; i++) P[i] = i; for (let i = 255; i > 0; i--) { s = (s * 1664525 + 1013904223) >>> 0; const j = s % (i + 1); [P[i], P[j]] = [P[j], P[i]]; } for (let i = 0; i < 256; i++) P[i + 256] = P[i]; }
  const V = new Float32Array(256); { let s = 9; for (let i = 0; i < 256; i++) { s = (s * 1664525 + 1013904223) >>> 0; V[i] = s / 4294967296; } }
  const sm = t => t * t * (3 - 2 * t);
  const n3 = (x, y, z) => { const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), fx = sm(x - X), fy = sm(y - Y), fz = sm(z - Z);
    const h = (a, b, d) => V[P[P[P[(a & 255)] + (b & 255)] + (d & 255)]];
    const l = (a, b, t) => a + (b - a) * t;
    return l(l(l(h(X, Y, Z), h(X + 1, Y, Z), fx), l(h(X, Y + 1, Z), h(X + 1, Y + 1, Z), fx), fy), l(l(h(X, Y, Z + 1), h(X + 1, Y, Z + 1), fx), l(h(X, Y + 1, Z + 1), h(X + 1, Y + 1, Z + 1), fx), fy), fz); };
  const fbm = (x, y, z, o) => { let a = 0.5, s = 0, f = 1; for (let i = 0; i < o; i++) { s += a * n3(x * f, y * f, z * f); f *= 2.03; a *= 0.5; } return s; };
  // light direction: high and in front at midday, low and behind the limb at sunrise and sunset
  const day = st.now >= st.rise && st.now <= st.set, f = Math.max(0, Math.min(1, (st.now - st.rise) / (st.set - st.rise)));
  const edgeA = sunA !== null ? sunA : (f < 0.5 ? -2.3 : -1.2);
  const hi = day ? Math.sin(Math.PI * f) : 0;                       // 0 at the horizon, 1 at noon
  let L = [Math.cos(edgeA) * (1 - hi * 0.7), Math.sin(edgeA) * (1 - hi * 0.7) - hi * 0.2, -0.15 + hi * 0.95];
  const ln = Math.hypot(...L); L = L.map(v => v / ln);
  const spin = (st.now / 1440) * Math.PI * 2, cs = Math.cos(spin), sn = Math.sin(spin);
  let A = [0.85, -0.35, 0.4]; { const m = Math.hypot(...A); A = A.map(v => v / m); }  // axis tilted so the visible edge is near the equator
  // only the pixels of the planet that are on screen
  const x0 = Math.max(0, Math.floor(px - pr)), y0 = Math.max(0, Math.floor(py - pr)), x1 = W, y1 = H;
  if (x0 >= x1 || y0 >= y1) return;
  const w = x1 - x0, h = y1 - y0, img = c.getImageData(x0, y0, w, h), d = img.data;
  for (let j = 0; j < h; j++) {
    const ny = (y0 + j + 0.5 - py) / pr; if (ny > 0) break;
    for (let i = 0; i < w; i++) {
      const nx = (x0 + i + 0.5 - px) / pr, q = nx * nx + ny * ny; if (q >= 1) continue;
      const nz = Math.sqrt(1 - q);
      // turn the view point into a spot on the globe (tilted axis, spinning with the day)
      // spin the spot around the planet's axis (Rodrigues), so the ground slides past during the day
      const kd = nx * A[0] + ny * A[1] + nz * A[2];
      const cx = A[1] * nz - A[2] * ny, cy = A[2] * nx - A[0] * nz, cz = A[0] * ny - A[1] * nx;
      const ax = nx * cs + cx * sn + A[0] * kd * (1 - cs), ay = ny * cs + cy * sn + A[1] * kd * (1 - cs), az = nz * cs + cz * sn + A[2] * kd * (1 - cs);
      const lat = Math.abs(kd);
      let e = fbm(ax * 2.2 + 11, ay * 2.2, az * 2.2, 6) - 0.5;          // height
      const ridge = 1 - Math.abs(fbm(ax * 6 + 3, ay * 6, az * 6, 4) * 2 - 1);
      const land = e > 0.02;
      let r, gg, b;
      if (!land) { const deep = Math.min(1, -e * 5), wv = n3(ax * 40, ay * 40, az * 40) * 14; r = 22 - 10 * deep + wv * 0.4; gg = 44 - 18 * deep + wv * 0.5; b = 92 - 30 * deep + wv; }  // blue-silver sea         // dark slate sea
      else { const m = Math.min(1, (e - 0.02) * 6); r = 150 + 55 * m + 35 * ridge * m; gg = 156 + 55 * m + 35 * ridge * m; b = 166 + 52 * m + 34 * ridge * m; // bronze to pale gold highlands
        if (e < 0.05) { r -= 15; gg -= 12; b -= 8; } }                                                                         // sandy coasts
      if (lat > 0.9 - e * 0.3) { r = 200; gg = 196; b = 186; }                                                                  // ice caps
      // clouds drift a little faster than the ground
      const cl = fbm(ax * 3 + 40 + spin * 0.15, ay * 5.5, az * 3, 5), cloud = Math.max(0, Math.min(1, (cl - 0.52) * 4));
      r = r + (232 - r) * cloud * 0.85; gg = gg + (226 - gg) * cloud * 0.85; b = b + (212 - b) * cloud * 0.85;
      // light it
      const dot = nx * L[0] + ny * L[1] + nz * L[2];
      const lit = Math.max(0, Math.min(1, (dot + 0.12) * 1.6));
      const amb = 0.10;
      let k = amb + (1 - amb) * lit * (0.2 + 0.55 * Math.max(light, twi * 0.45));
      // warm sunrise and sunset light on the lit side
      const warm = twi * lit;
      let R2 = r * k * (1 + 0.25 * warm), G2 = gg * k * (1 + 0.05 * warm), B2 = b * k * (1 - 0.2 * warm);
      // ocean glint
      if (!land && cloud < 0.3) { const sp = Math.pow(Math.max(0, 2 * dot * nz - L[2]), 40) * 0.45 * Math.max(light, twi); R2 += 235 * sp; G2 += 240 * sp; B2 += 250 * sp; }
      // city lights on land in the dark
      const dark = 1 - lit * Math.min(1, Math.max(light, twi * 0.6) * 2.5);   // how dark this spot is right now
    if (land && dark > 0.35 && lat < 0.85) {
      const region = fbm(ax * 9 + 5, ay * 9, az * 9, 3), spark = n3(ax * 160, ay * 160, az * 160), coast = Math.max(0, 1 - (e - 0.02) * 12);
      let a = Math.max(0, (region - 0.36) * 3.6) * (0.35 + 0.65 * coast) * Math.max(0, spark - 0.38) * 3.2;       // towns cluster in patches, mostly near coasts
      a = Math.min(1, a) * (dark - 0.35) / 0.65 * (1 - cloud * 0.6);
      R2 += 255 * a; G2 += 205 * a; B2 += 120 * a;
    }
      // soften toward the edge so the atmosphere reads
      const edge = Math.pow(1 - nz, 3); R2 = R2 * (1 - edge * 0.5) + 200 * edge * 0.25 * Math.max(light, twi); G2 = G2 * (1 - edge * 0.5) + 170 * edge * 0.25 * Math.max(light, twi); B2 = B2 * (1 - edge * 0.5) + 120 * edge * 0.25 * Math.max(light, twi);
      const o = (j * w + i) * 4; d[o] = Math.min(255, R2); d[o + 1] = Math.min(255, G2); d[o + 2] = Math.min(255, B2); d[o + 3] = 255;
    }
  }
  c.putImageData(img, x0, y0);
}


function paint() {
  const dpr = Math.min(2, devicePixelRatio || 1), W = innerWidth, H = innerHeight, c = cv.getContext('2d'); if (!W || !H) return;
  cv.width = W * dpr; cv.height = H * dpr; c.setTransform(dpr, 0, 0, dpr, 0, 0);
  let seed = 20261216; const R = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296, G = () => (R() + R() + R() - 1.5) / 1.5;
  const now = new Date(), t = sunTimes(now), sst = { now: now.getHours() * 60 + now.getMinutes(), rise: t.rise, set: t.set };
  stars(c, W, H, sst);
  const A = W * H / 1e6, dot = (x, y, a, s, col) => { c.globalAlpha = a; c.fillStyle = col; c.fillRect(x, y, s, s); };
  // faint dust band from the top right down to the lower left
  const bx = t => W * (1.05 - 1.0 * t), by = t => H * (-0.05 + 0.95 * t + 0.12 * Math.sin(t * 3)), bw = H * 0.09;
  for (let i = 0; i < 26000 * A; i++) { const t = R(), off = G() * bw; const a = 0.16 * Math.max(0, 1 - Math.abs(off) / (bw * 1.6)) * (0.4 + 0.6 * Math.sin(t * Math.PI)); dot(bx(t) + off * 0.7, by(t) + off, a, 1, R() < 0.3 ? '#e9dcc2' : '#c9c4ba'); }
  for (let i = 0; i < 380 * A; i++) { R(); R(); R(); R(); R(); }   // the stars now come from stars; keep the same random sequence
  for (let i = 0; i < 7; i++) { R(); R(); }
  // a few distant planets: dark bodies with a thin gold rim of light
  const far = [[0.13, 0.2, 0.014, 0], [0.8, 0.13, 0.008, 0], [0.3, 0.76, 0.006, 0], [0.92, 0.5, 0.005, 0]];
  for (const [fx, fy, fr, ring] of far) {
    const x = W * fx, y = H * fy, r = Math.max(W, H) * fr;
    c.globalAlpha = 0.85; const g = c.createRadialGradient(x - r * 0.4, y - r * 0.45, r * 0.1, x, y, r); g.addColorStop(0, '#3a3328'); g.addColorStop(0.5, '#16140f'); g.addColorStop(1, '#070707');
    c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
    c.globalAlpha = 0.6; c.lineWidth = 1.1; c.strokeStyle = 'rgba(240,210,150,.7)'; c.shadowColor = 'rgba(255,220,160,.6)'; c.shadowBlur = 8;
    c.beginPath(); c.arc(x, y, r, Math.PI * 0.95, Math.PI * 1.65); c.stroke(); c.shadowBlur = 0;
    if (ring) { c.globalAlpha = 0.28; c.lineWidth = 1; c.strokeStyle = '#d4b072'; c.beginPath(); c.ellipse(x, y, r * 2.1, r * 0.45, -0.3, 0, Math.PI * 2); c.stroke(); c.globalAlpha = 0.12; c.lineWidth = 3; c.beginPath(); c.ellipse(x, y, r * 1.8, r * 0.38, -0.3, 0, Math.PI * 2); c.stroke(); }
  }
  // faint asteroid belt: a tilted ring of grey rocks with specks of gold
  const ex = W * 0.5, ey = H * 0.56, erx = W * 0.78, ery = H * 0.15, tilt = -0.5, ct = Math.cos(tilt), st = Math.sin(tilt);
  for (let i = 0; i < 3200 * A; i++) {
    const t = R() * Math.PI * 2, s = 1 + G() * 0.07, x = Math.cos(t) * erx * s, y = Math.sin(t) * ery * s + G() * H * 0.012;
    const xr = ex + x * ct - y * st, yr = ey + x * st + y * ct, far = Math.sin(t) < 0 ? 0.55 : 1, gold = R() < 0.14;
    c.globalAlpha = (gold ? 0.3 + R() * 0.45 : 0.05 + R() * 0.13) * far; c.fillStyle = gold ? (R() < 0.5 ? '#f3d28a' : '#d4b072') : '#bfb6a6';
    const sz = gold ? 0.7 + R() * 1.1 : 0.7 + R() * 1.7; c.beginPath(); c.ellipse(xr, yr, sz, sz * (0.55 + R() * 0.45), R() * 3, 0, Math.PI * 2); c.fill();
  }
  for (let i = 0; i < 14; i++) { const t = R() * Math.PI * 2, x = Math.cos(t) * erx, y = Math.sin(t) * ery, xr = ex + x * ct - y * st, yr = ey + x * st + y * ct, gl = c.createRadialGradient(xr, yr, 0, xr, yr, 5); gl.addColorStop(0, 'rgba(255,224,160,.85)'); gl.addColorStop(1, 'rgba(255,224,160,0)'); c.globalAlpha = Math.sin(t) < 0 ? 0.5 : 0.9; c.fillStyle = gl; c.fillRect(xr - 5, yr - 5, 10, 10); }
  c.globalAlpha = 1;
  // the big planet, bottom right: its surface turns with the day and the sun shows at sunrise and sunset
  planet(c, W, H, sst); painted();
}

export function startSky(canvas, done) {
  cv = canvas; painted = done; let timer; paint(); addEventListener('resize', () => { clearTimeout(timer); timer = setTimeout(paint, 200); });
  const again = () => { if (!document.hidden) paint(); }; setInterval(again, 5 * 60e3); document.addEventListener('visibilitychange', again);
}
