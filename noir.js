/* Black and gold look (Gee's mockup, 2026-12-16). Loaded after app.js. Only changes looks:
   - a hidden rail menu that slides in when the mouse reaches the left edge (or the menu is focused/tapped)
   - its own star field with the planet edge, the tagline, icon buttons in the command bar.
   No data, storage or connector code lives here. */
(function () {
  'use strict';
  const $ = s => document.querySelector(s), root = document.documentElement;
  root.classList.add('noir');
  if (!document.querySelector('link[data-noir-fonts]')) {
    const l = document.createElement('link'); l.rel = 'stylesheet'; l.dataset.noirFonts = '1';
    l.href = 'https://fonts.googleapis.com/css2?family=Cinzel:wght@400;500;700&family=Jost:wght@300;400&family=Cormorant+Garamond:ital,wght@0,300;0,400;0,500;1,400&display=swap';
    document.head.appendChild(l);
  }
  const SVG = d => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
  const EXTRA = { // icons for the items that had none (they used to be indented sub-items)
    chats: '<path d="M4 5h16v11H9l-5 4z"/>',
    recruiting: '<path d="M12 3l2.6 5.5 6 .8-4.4 4.1 1.1 5.9L12 16.4 6.7 19.3l1.1-5.9L3.4 9.3l6-.8z"/>',
    grades: '<path d="M4 20V10M10 20V4M16 20v-7M21 20H3"/>',
    actions: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
    'golem-settings': '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z"/>'
  };

  /* ---- rail menu ---- */
  const nav = $('#nav');
  if (nav && !nav.querySelector('.nscroll')) {
    const scroll = document.createElement('div'); scroll.className = 'nscroll';
    let i = 1;
    [...nav.children].forEach(el => {
      if (el.classList.contains('ni') || el.classList.contains('nh')) scroll.appendChild(el);
    });
    scroll.querySelectorAll('.ni').forEach(a => {
      const id = a.dataset.v;
      if (EXTRA[id]) { const old = a.querySelector('svg'); if (old) old.remove(); a.insertAdjacentHTML('afterbegin', SVG(EXTRA[id])); }
      [...a.childNodes].forEach(n => { if (n.nodeType === 3 && n.textContent.trim()) { const s = document.createElement('span'); s.className = 'nl'; s.textContent = n.textContent.trim(); n.replaceWith(s); a.setAttribute('aria-label', s.textContent); } });
      a.style.setProperty('--i', i++);
    });
    const brand = nav.querySelector('.brand'); if (brand) brand.style.setProperty('--i', 0);
    const foot = document.createElement('div'); foot.className = 'nfoot2'; foot.style.setProperty('--i', i);
    foot.innerHTML = '<div class="nonl" id="nonl"><i></i><span>Online</span></div><div class="nver">v2.0.0</div>';
    const oldFoot = nav.querySelector('.nfoot');
    nav.insertBefore(scroll, oldFoot || null); nav.appendChild(foot);
    if (oldFoot) foot.title = oldFoot.textContent; // storage / calendar status still there on hover
    // mirror Golem's real status (Online / Thinking) into the rail
    const st = $('#ostatus'), pill = $('#nonl');
    const sync = () => { const t = (st && st.textContent.trim()) || 'Online'; pill.querySelector('span').textContent = t; pill.classList.toggle('busy', t !== 'Online'); if (oldFoot) foot.title = oldFoot.innerText.replace(/\n/g, ' · '); };
    if (st) new MutationObserver(sync).observe(st, { childList: true, characterData: true, subtree: true });
    if (oldFoot) new MutationObserver(sync).observe(oldFoot, { childList: true, subtree: true });
    sync();

    // hidden until the mouse reaches the left edge
    const edge = document.createElement('div'); edge.id = 'nedge'; edge.setAttribute('aria-hidden', 'true'); document.body.appendChild(edge);
    let shutT;
    // closes on its own once the mouse is no longer over the rail or the edge strip
    let watchT; const watch = () => { clearTimeout(watchT); watchT = setTimeout(() => { if (!nav.classList.contains('open')) return; if (nav.matches(':hover') || edge.matches(':hover') || nav.contains(document.activeElement)) return watch(); nav.classList.remove('open'); }, 900); };
    const open = () => { if (root.classList.contains('sentry')) return; clearTimeout(shutT); nav.classList.add('open'); watch(); };
    const shut = (ms = 280) => { clearTimeout(shutT); shutT = setTimeout(() => { if (!nav.matches(':hover') && !nav.contains(document.activeElement)) nav.classList.remove('open'); }, ms); };
    edge.addEventListener('mouseenter', open);
    edge.addEventListener('mouseleave', () => shut(380));
    nav.addEventListener('mouseenter', open);
    nav.addEventListener('mouseleave', () => shut());
    document.addEventListener('mousemove', e => { if (e.clientX <= 12) open(); }, { passive: true });
    nav.addEventListener('focusin', open);
    // name label next to the hovered icon (lives outside the rail so the rail's scrolling can't clip it)
    const tip = document.createElement('div'); tip.id = 'ntip'; tip.setAttribute('aria-hidden', 'true'); document.body.appendChild(tip);
    const showTip = a => { const r = a.getBoundingClientRect(), l = a.querySelector('.nl'); if (!l) return; tip.textContent = l.textContent; tip.style.top = (r.top + r.height / 2) + 'px'; tip.style.left = (r.right + 22) + 'px'; tip.classList.add('on'); };
    scroll.addEventListener('mouseover', e => { const a = e.target.closest('.ni'); if (a) showTip(a); });
    scroll.addEventListener('focusin', e => { const a = e.target.closest('.ni'); if (a) showTip(a); });
    scroll.addEventListener('mouseleave', () => tip.classList.remove('on'));
    scroll.addEventListener('focusout', () => tip.classList.remove('on'));
    scroll.addEventListener('scroll', () => tip.classList.remove('on'), { passive: true });
    new MutationObserver(() => { if (!nav.classList.contains('open')) tip.classList.remove('on'); }).observe(nav, { attributes: true, attributeFilter: ['class'] });
    nav.addEventListener('focusout', () => shut(150));
  }

  /* ---- command bar ---- */
  const cmd = $('#cmd'); if (cmd) cmd.placeholder = 'What do you need?';
  const send = document.querySelector('#cmdf .sendrnd');
  if (send && !$('#shotbtn')) {
    const clip = document.createElement('button'); clip.type = 'button'; clip.id = 'shotbtn'; clip.className = 'ibtn';
    clip.title = 'Attach a picture'; clip.setAttribute('aria-label', 'Attach a picture');
    const div = () => { const d = document.createElement('span'); d.className = 'ndiv'; d.setAttribute('aria-hidden', 'true'); return d; };
    const mic = $('#mic'); if (mic) mic.before(div());
    send.before(clip); send.before(div());
  }
  ['#mic', '#computer-mode'].forEach(s => { const b = $(s); if (b && !b.title) b.title = b.getAttribute('aria-label') || b.textContent.trim(); });

  /* ---- tagline ---- */
  const idle = document.querySelector('#v-home .idle');
  if (idle && !idle.querySelector('.ntag')) idle.insertAdjacentHTML('beforeend', '<div class="ntag" aria-hidden="true"><div class="nrow"><i></i><b>G</b><i></i></div><span>Your competitive advantage</span></div>');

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

  /* Golem planet: draws the big planet edge in the bottom right, lit by the real time of day.
     state = { now: minutes since midnight, rise: sunrise minutes, set: sunset minutes } */
  function golemPlanet(c, W, H, st) {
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
    { const off = golemPlanet.off || (golemPlanet.off = document.createElement('canvas')); off.width = W; off.height = H;
      const oc = off.getContext('2d'); oc.clearRect(0, 0, W, H); golemSurface(oc, W, H, st, { px, py, pr, light, sunA, twi }); c.drawImage(off, 0, 0, W, H); }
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
  function golemSky(c, W, H, st) {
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

  /* Golem planet surface: oceans, land, mountains, ice and clouds, drawn pixel by pixel on the part of the
     planet that is on screen. It turns once a day and is lit from where the sun is. */
  function golemSurface(c, W, H, st, g) {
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

  /* ---- sky + planet: stars at night, the sun at real sunrise and sunset, redrawn each minute ---- */
  const cv = document.createElement('canvas'), cv1 = cv; cv.id = 'noirsky'; cv.setAttribute('aria-hidden', 'true');
  const sky = $('#sky'); (sky ? sky.after(cv) : document.body.prepend(cv));
  function paint(cv0) {
    const cv = cv0 || cv1, dpr = Math.min(2, window.devicePixelRatio || 1), W = innerWidth, H = innerHeight, c = cv.getContext('2d');
    cv.width = W * dpr; cv.height = H * dpr; c.setTransform(dpr, 0, 0, dpr, 0, 0);
    let seed = 20261216; const R = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296, G = () => (R() + R() + R() - 1.5) / 1.5;
    const now = new Date(), stt = sunTimes(now), sst = { now: now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60, rise: stt.rise, set: stt.set };
    golemSky(c, W, H, sst);
    const A = W * H / 1e6, dot = (x, y, a, s, col) => { c.globalAlpha = a; c.fillStyle = col; c.fillRect(x, y, s, s); };
    // faint dust band from the top right down to the lower left
    const bx = t => W * (1.05 - 1.0 * t), by = t => H * (-0.05 + 0.95 * t + 0.12 * Math.sin(t * 3)), bw = H * 0.09;
    for (let i = 0; i < 26000 * A; i++) { const t = R(), off = G() * bw; const a = 0.16 * Math.max(0, 1 - Math.abs(off) / (bw * 1.6)) * (0.4 + 0.6 * Math.sin(t * Math.PI)); dot(bx(t) + off * 0.7, by(t) + off, a, 1, R() < 0.3 ? '#e9dcc2' : '#c9c4ba'); }
    for (let i = 0; i < 380 * A; i++) { R(); R(); R(); R(); R(); }   // the stars now come from golemSky; keep the same random sequence
    for (let i = 0; i < 7; i++) { R(); R(); }
    // a few distant planets: dark bodies with a thin gold rim of light
    const planets = [[0.13, 0.2, 0.014, 0], [0.8, 0.13, 0.008, 0], [0.3, 0.76, 0.006, 0], [0.92, 0.5, 0.005, 0]];
    for (const [fx, fy, fr, ring] of planets) {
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
    golemPlanet(c, W, H, sst);
  }
  let rt; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(paint, 200); }); paint();
  // every 30 seconds, draw the next frame off screen and fade it in over two seconds so nothing jumps
  const buf = document.createElement('canvas'); let fading = false;
  function soft() {
    if (document.hidden || fading) return; fading = true;
    paint(buf); const c = cv.getContext('2d'), t0 = performance.now();
    if (buf.width !== cv.width || buf.height !== cv.height) { paint(); fading = false; return; }
    const step = now => { const k = Math.min(1, (now - t0) / 2000);
      c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = k < 1 ? 0.08 + 0.12 * k : 1; c.drawImage(buf, 0, 0); c.globalAlpha = 1;
      if (k < 1) requestAnimationFrame(step); else fading = false; };
    requestAnimationFrame(step);
  }
  setInterval(soft, 30000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) soft(); });
})();

/* ---- 2026-12-17: the message box grows as you type and pushes the icons out of the way ---- */
(function () {
  'use strict';
  const box = document.getElementById('cmd'), form = document.getElementById('cmdf');
  if (!box || !form) return;
  const MAXH = () => Math.max(120, Math.round(innerHeight * 0.4));
  const fit = () => {
    const has = box.value.trim().length > 0;
    form.classList.toggle('typed', has);
    box.style.height = 'auto';
    const h = Math.min(box.scrollHeight, MAXH());
    box.style.height = h + 'px';
    box.style.overflowY = box.scrollHeight > MAXH() ? 'auto' : 'hidden';
    form.classList.toggle('tall', h > 44);
  };
  // Golem also fills or clears the box itself (voice typing, after Send), so watch value changes too
  if (box.tagName === 'TEXTAREA') {
    const d = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value');
    Object.defineProperty(box, 'value', { configurable: true, get() { return d.get.call(this); }, set(v) { d.set.call(this, v); requestAnimationFrame(fit); } });
  }
  box.addEventListener('input', fit);
  addEventListener('resize', fit);
  // the icons slide back the moment the box is empty again, so a second fit after the width change keeps the height right
  form.addEventListener('transitionend', e => { if (e.target !== box) fit(); });
  fit();
})();

/* ---- 2026-12-17: no blue anywhere. Every blue/purple colour in Golem's styles and inline colours becomes the matching warm black / gold. ---- */
(function () {
  'use strict';
  const root = document.documentElement;
  const toHsl = (r, g, b) => { r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2; let h = 0, s = 0; if (mx !== mn) { const d = mx - mn; s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn); h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; } return [h, s, l]; };
  const toRgb = (h, s, l) => { const f = n => { const k = (n + h / 30) % 12, a = s * Math.min(l, 1 - l); return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); }; return [f(0), f(8), f(4)]; };
  // blue-ish (hue 175-290 with some colour) -> warm: dark ones become near-neutral warm black, light ones become gold/champagne
  const warmRgb = (r, g, b) => { const [h, s, l] = toHsl(r, g, b); if (s < 0.08 || h < 175 || h > 290) return null; const ns = l < 0.35 ? Math.min(s, 0.14) : l > 0.82 ? Math.min(s, 0.35) : Math.min(0.55, s * 0.7 + 0.1); return toRgb(40, ns, l); };
  const hex2 = n => n.toString(16).padStart(2, '0');
  const warmText = txt => txt
    .replace(/#([0-9a-f]{3,8})\b/gi, (m, h) => { if (![3, 4, 6, 8].includes(h.length)) return m; const full = h.length < 5 ? h.split('').map(c => c + c).join('') : h; const w = warmRgb(parseInt(full.slice(0, 2), 16), parseInt(full.slice(2, 4), 16), parseInt(full.slice(4, 6), 16)); return w ? '#' + w.map(hex2).join('') + full.slice(6) : m; })
    .replace(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*([,)])/gi, (m, r, g, b, end) => { const w = warmRgb(+r, +g, +b); return w ? (m.startsWith('rgba') ? 'rgba(' : 'rgb(') + w.join(',') + end : m; });
  document.querySelectorAll('style').forEach(st => { if (st.dataset.noirWarm) return; const t = warmText(st.textContent); if (t !== st.textContent) st.textContent = t; st.dataset.noirWarm = '1'; });
  const ATTRS = ['style', 'fill', 'stroke', 'stop-color', 'color'];
  const fixEl = el => { for (const a of ATTRS) { const v = el.getAttribute && el.getAttribute(a); if (v && /#|rgb/i.test(v)) { const w = warmText(v); if (w !== v) el.setAttribute(a, w); } } };
  const fixTree = n => { if (n.nodeType !== 1) return; fixEl(n); n.querySelectorAll('[style],[fill],[stroke],[stop-color],[color]').forEach(fixEl); };
  fixTree(document.body);
  let queue = new Set(), raf = 0;
  new MutationObserver(ms => { if (!root.classList.contains('noir')) return; for (const m of ms) { if (m.type === 'attributes') queue.add(m.target); else m.addedNodes.forEach(n => queue.add(n)); } if (!raf) raf = requestAnimationFrame(() => { raf = 0; const q = queue; queue = new Set(); q.forEach(fixTree); }); })
    .observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ATTRS });
})();

/* ---- 2026-12-17: a faint silver ring of broken rock around the ball, like Saturn's (replaces the old white rings) ---- */
(function () {
  'use strict';
  const core = document.querySelector('.icore'), orb = document.getElementById('orb'), ball = document.getElementById('ball');
  if (!core || !orb || !ball || document.getElementById('nring-back')) return;
  const mk = (id, z) => { const c = document.createElement('canvas'); c.id = id; c.setAttribute('aria-hidden', 'true'); c.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:' + z; return c; };
  const back = mk('nring-back', 0), front = mk('nring-front', 3);
  core.insertBefore(back, orb); core.appendChild(front);
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches, TILT = -18 * Math.PI / 180, FLAT = 0.26;
  const COLS = ['#d9dde3', '#b9bec6', '#9ba1aa', '#eef0f3', '#c7c3bb'];
  const rocks = [];
  for (let i = 0; i < 1500; i++) {
    let u = 1.38 + Math.random() * 0.78; if (u > 1.7 && u < 1.76) u += 0.08; // a thin gap, like Saturn's
    const band = u < 1.55 ? 0.6 : u < 1.7 ? 1 : 0.75;
    rocks.push({ a: Math.random() * Math.PI * 2, u, s: 0.5 + Math.random() * Math.random() * 2.2, o: (0.05 + Math.random() * 0.22) * band, c: COLS[(Math.random() * COLS.length) | 0], r: Math.random() * 3, w: 0.55 + Math.random() * 0.45 });
  }
  let W = 0, H = 0, dpr = 1, cx = 0, cy = 0, R = 0;
  const size = () => {
    const cr = core.getBoundingClientRect(), br = ball.getBoundingClientRect(); dpr = Math.min(2, devicePixelRatio || 1);
    W = cr.width; H = cr.height; cx = br.left - cr.left + br.width / 2; cy = br.top - cr.top + br.height / 2; R = br.width / 2;
    for (const c of [back, front]) { c.width = W * dpr; c.height = H * dpr; }
  };
  const bc = back.getContext('2d'), fc = front.getContext('2d');
  function draw() {
    if (!document.body.classList.contains('onhome') || document.hidden) { if (!still) requestAnimationFrame(draw); return; }
    if (!W || !R) size();
    for (const c of [bc, fc]) { c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H); }
    const ct = Math.cos(TILT), st = Math.sin(TILT);
    // a very faint haze so the ring reads as one band
    for (const [c, a0, a1] of [[bc, Math.PI, Math.PI * 2], [fc, 0, Math.PI]]) {
      c.save(); c.translate(cx, cy); c.rotate(TILT); c.scale(1, FLAT); c.globalAlpha = 0.07; c.strokeStyle = '#c9ced6';
      c.lineWidth = R * 0.32; c.beginPath(); c.arc(0, 0, R * 1.53, a0, a1); c.stroke();
      c.lineWidth = R * 0.3; c.globalAlpha = 0.05; c.beginPath(); c.arc(0, 0, R * 1.96, a0, a1); c.stroke(); c.restore();
    }
    for (const p of rocks) {
      if (!still) p.a += 0.0016 / p.u;
      const x = Math.cos(p.a) * R * p.u, y = Math.sin(p.a) * R * p.u * FLAT;
      const X = cx + x * ct - y * st, Y = cy + x * st + y * ct, near = Math.sin(p.a) > 0, c = near ? fc : bc;
      c.globalAlpha = p.o * (near ? 1 : 0.7); c.fillStyle = p.c; c.beginPath(); c.ellipse(X, Y, p.s, p.s * p.w, p.r, 0, Math.PI * 2); c.fill();
    }
    bc.globalAlpha = fc.globalAlpha = 1;
    if (!still) requestAnimationFrame(draw);
  }
  addEventListener('resize', () => { W = 0; });
  requestAnimationFrame(draw);
  if (still) document.addEventListener('visibilitychange', () => requestAnimationFrame(draw));
})();

/* ---- 2026-12-17: rest screen. After 30 seconds without the mouse moving, Home shows only the ball with the time under it,
   in the middle. Moving the mouse or pressing a key brings everything back. ---- */
(function () {
  'use strict';
  const root = document.documentElement, body = document.body, WAIT = 30000;
  let t = 0;
  const canRest = () => body.classList.contains('onhome') && !body.classList.contains('widget') && !root.classList.contains('widget') && !root.classList.contains('sentry');
  const rest = () => {
    if (!canRest()) { t = setTimeout(rest, WAIT); return; }
    const a = document.activeElement; if (a && a.id === 'cmd' && a.value.trim()) { t = setTimeout(rest, WAIT); return; } // don't hide what you're in the middle of typing
    root.classList.add('rest');
  };
  const wake = () => { if (root.classList.contains('rest')) root.classList.remove('rest'); clearTimeout(t); t = setTimeout(rest, WAIT); };
  ['mousemove', 'mousedown', 'wheel', 'touchstart'].forEach(e => addEventListener(e, wake, { passive: true }));
  addEventListener('keydown', wake, { passive: true });   // no text box on the rest screen, so a key wakes it too
  addEventListener('hashchange', wake);
  wake();
})();
