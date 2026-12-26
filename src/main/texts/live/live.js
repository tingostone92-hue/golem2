// The page of a live call: microphone and camera go to High John or Tutor bot, the voice comes back. Nothing is stored here.
// The camera is on only while the sign says so. Leaving the page ends the call.
const app = document.getElementById('app'), $ = (tag, props = {}, ...kids) => { const [t, ...c] = tag.split('.'), e = document.createElement(t); if (c.length) e.className = c.join(' '); for (const [k, v] of Object.entries(props)) { if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k in e && !k.startsWith('aria')) e[k] = v; else e.setAttribute(k, v); } e.append(...kids.flat().filter(x => x !== null && x !== undefined && x !== false)); return e; };
const NAME = { john: 'High John', tutor: 'Tutor bot' }, ABOUT = { john: 'Ask about anything around you.', tutor: 'Show a math problem, or practice a language out loud.' };
const ask = async (path, body) => { const r = await fetch('/live/' + path, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}), d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.e || 'no'); return d; };
let me = null, who = 'john', call = null, wantCam = true, note = '';

function closed(text) { app.replaceChildren($('div.start', {}, $('h1', {}, 'This link does not work any more'), $('p.muted', {}, text))); }
function start() {
  app.className = ''; const cam = $('input', { type: 'checkbox', checked: wantCam, onchange: () => { wantCam = cam.checked; } }), pick = w => $('button', { type: 'button', onclick: () => begin(w) }, $('b', {}, 'Call ' + NAME[w]), $('span.muted.small', {}, ABOUT[w]));
  const keep = $('button.link', { type: 'button', onclick: async () => { try { me = { ...me, ...await ask('keep', {}) }; note = 'This device stays signed in for 90 days. Save this page as a bookmark to call again.'; } catch { note = 'That did not work. Open a new link.'; } start(); } }, 'Keep this device signed in, so I can call without a new link'), leave = $('button.link', { type: 'button', onclick: async () => { await ask('leave', {}).catch(() => {}); closed('This device is signed out. Get a new link from High John or from Golem on your computer.'); } }, 'Sign this device out');
  app.replaceChildren($('div.start', {}, $('h1', {}, me.name ? `Hi ${me.name}, who do you want to call?` : 'Who do you want to call?'), note && $('p', { role: 'status' }, note), $('div.who', {}, pick('john'), pick('tutor')), $('label.check', {}, cam, 'Start with the camera on'), $('p.muted.small', {}, 'Your voice and one picture a second go to Google\'s Gemini through your own helper. Sound and pictures are not saved there. The words of the call are, so you can read them in Golem. On Gemini\'s free plan Google may use what it gets to improve its products, so keep private things and other people out of the picture.'), me.kept ? null : keep, leave));
}

// ---- sound out: pieces of 24 kHz sound, one after the other, dropped at once when the owner starts to talk ----
class Voice {
  constructor(ctx, onTalk) { this.ctx = ctx; this.at = 0; this.on = new Set(); this.onTalk = onTalk; }
  play(bytes) { const n = bytes.byteLength >> 1; if (!n) return; const v = new DataView(bytes), b = this.ctx.createBuffer(1, n, 24000), f = b.getChannelData(0); for (let i = 0; i < n; i++) f[i] = v.getInt16(i * 2, true) / 32768; const s = this.ctx.createBufferSource(); s.buffer = b; s.connect(this.ctx.destination); this.at = Math.max(this.at, this.ctx.currentTime + 0.06); s.start(this.at); this.at += b.duration; this.on.add(s); this.onTalk(true); s.onended = () => { this.on.delete(s); if (!this.on.size) this.onTalk(false); }; }
  hush() { for (const s of this.on) { s.onended = null; try { s.stop(); } catch { /* not started */ } } this.on.clear(); this.at = 0; this.onTalk(false); }
}
class LiveCall {
  constructor(w) { this.who = w; this.muted = false; this.back = /iPhone|iPad|Android/.test(navigator.userAgent); this.lines = { you: '', them: '' }; this.video = $('video', { muted: true, autoplay: true, playsInline: true, 'aria-label': 'Your camera' }); this.canvas = document.createElement('canvas'); this.tiny = document.createElement('canvas'); this.tiny.width = this.tiny.height = 16; this.state = 'Calling…'; this.tries = 0; }
  async begin() {
    this.draw(); const Ctx = window.AudioContext || window.webkitAudioContext; this.ctx = new Ctx(); this.ctx.resume(); this.voice = new Voice(this.ctx, on => app.classList.toggle('talking', on));
    try { this.mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); } catch { return this.end('Allow the microphone for this page, then call again.'); } if (this.over) { this.mic.getTracks().forEach(t => t.stop()); return undefined; }
    await this.ctx.resume(); await this.ctx.audioWorklet.addModule('/live/mic.js'); this.node = new AudioWorkletNode(this.ctx, 'golem-recorder'); this.node.port.onmessage = e => this.sound(e.data.out); this.ctx.createMediaStreamSource(this.mic).connect(this.node);
    if (wantCam) await this.camera(true); this.wake = await navigator.wakeLock?.request('screen').catch(() => null); if (this.over) return undefined; this.connect(); this.eye = setInterval(() => this.look(), 1000); this.beat = setInterval(() => this.send(JSON.stringify({ t: 'here' })), 8000); return undefined;
  }
  connect(again) {
    const ws = this.ws = new WebSocket(`${location.origin.replace(/^http/, 'ws')}/live/ws?who=${this.who}${again ? '&again=1' : ''}`); ws.binaryType = 'arraybuffer';
    ws.onmessage = e => {
      if (this.ws !== ws) return; if (typeof e.data !== 'string') { this.voice.play(e.data); return; } const m = JSON.parse(e.data);
      if (m.t === 'ready') { this.tries = 0; this.live = true; this.state = ''; this.last = null; this.draw(); } if (m.t === 'hush') this.voice.hush(); if (m.t === 'end') this.end(m.why || ''); if (m.t === 'words') { if (m.who === 'owner') { if (!this.mine) this.lines.them = ''; this.mine = true; this.lines.you = m.text; } else { this.mine = false; this.lines.them = m.text; } this.words(); }
    };
    // Walking out of the Wi-Fi breaks the line. The call goes on where it was.
    ws.onclose = () => { if (this.over || this.ws !== ws) return; this.live = false; this.voice.hush(); if (++this.tries > 4) { this.end('The connection broke off.'); return; } this.state = 'Connecting again…'; this.draw(); setTimeout(() => { if (!this.over) this.connect(true); }, 700 * this.tries); };
  }
  send(v) { if (this.ws?.readyState === 1 && this.ws.bufferedAmount < 600_000) this.ws.send(v); }
  sound(f) { if (this.muted || !this.live) return; const n = new DataView(new ArrayBuffer(1 + f.length * 2)); n.setUint8(0, 1); for (let i = 0; i < f.length; i++) n.setInt16(1 + i * 2, Math.max(-1, Math.min(1, f[i])) * 32767, true); this.send(n.buffer); }
  async camera(on) {
    this.cam?.getTracks().forEach(t => t.stop()); this.cam = null; this.video.srcObject = null; if (on) { try { this.cam = await navigator.mediaDevices.getUserMedia({ video: { facingMode: this.back ? 'environment' : 'user', width: { ideal: 1280 }, height: { ideal: 720 } } }); if (this.over) { this.cam.getTracks().forEach(t => t.stop()); return; } this.cam.getVideoTracks()[0].onended = () => { this.cam = null; this.off = true; this.draw(); }; this.video.srcObject = this.cam; this.video.play().catch(() => {}); } catch { this.state = 'Allow the camera for this page to show something.'; setTimeout(() => { this.state = ''; this.draw(); }, 5000); } } this.off = !this.cam; this.last = null; this.draw();
  }
  // One picture a second. One that shows the same as the last is left out for up to eight seconds, because every picture counts at Gemini.
  async look(close = false) {
    if (!this.live || this.busy) return; const c = this.canvas, g = c.getContext('2d'); if (!this.cam) { if (!this.off) return; this.off = false; c.width = 512; c.height = 288; g.fillStyle = '#000'; g.fillRect(0, 0, 512, 288); g.fillStyle = '#fff'; g.font = '40px sans-serif'; g.textAlign = 'center'; g.fillText('Camera is off', 256, 156); }
    else {
      const w = this.video.videoWidth, h = this.video.videoHeight; if (!w) return; const k = Math.min(1, (close ? 1536 : 768) / Math.max(w, h)); c.width = Math.round(w * k); c.height = Math.round(h * k); g.drawImage(this.video, 0, 0, c.width, c.height);
      if (!close) { const t = this.tiny.getContext('2d', { willReadFrequently: true }); t.drawImage(c, 0, 0, 16, 16); const now = t.getImageData(0, 0, 16, 16).data; let d = 0; if (this.last) for (let i = 0; i < now.length; i += 4) d += Math.abs(now[i] - this.last[i]) + Math.abs(now[i + 1] - this.last[i + 1]) + Math.abs(now[i + 2] - this.last[i + 2]); if (this.last && d / 768 < 2.5 && Date.now() - this.shown < 8000) return; this.last = now; this.shown = Date.now(); }
    }
    this.busy = true; try { const b = await new Promise(r => c.toBlob(r, 'image/jpeg', close ? 0.85 : 0.7)); if (!b || this.over) return; const u = new Uint8Array(await b.arrayBuffer()), out = new Uint8Array(u.length + 1); out[0] = close ? 3 : 2; out.set(u, 1); this.send(out.buffer); } finally { this.busy = false; }
  }
  words() { this.box?.replaceChildren(...[this.lines.you && $('p.you', {}, 'You: ' + this.lines.you), this.lines.them && $('p', {}, $('b', {}, NAME[this.who] + ': '), this.lines.them)].filter(Boolean)); if (this.box) this.box.scrollTop = this.box.scrollHeight; }
  draw() {
    if (this.over) return; const on = !!this.cam, btn = (label, fn, o = {}) => $('button', { type: 'button', onclick: fn, ...o }, label); this.video.className = this.back ? '' : 'front'; this.box = $('div.said', { 'aria-live': 'polite' });
    app.replaceChildren(on ? this.video : $('div.face', {}, $('div.ring', { 'aria-hidden': 'true' }, NAME[this.who][0])), $('div.top', {}, $('div.grow', {}, $('b', {}, NAME[this.who]), $('div.small.muted', { role: 'status' }, this.state || 'On the call')), $(on ? 'span.sign' : 'span.sign.off', { role: 'status' }, $('i'), on ? `Camera on, ${NAME[this.who]} sees this` : 'Camera off')),
      $('div.foot', {}, this.box, $('div.bar', {}, btn(this.muted ? 'Unmute' : 'Mute', () => { this.muted = !this.muted; if (this.muted) this.send(JSON.stringify({ t: 'mute' })); this.draw(); }, { 'aria-pressed': String(this.muted) }), btn(on ? 'Camera off' : 'Camera on', () => this.camera(!on)), on && btn('Turn camera', () => { this.back = !this.back; this.camera(true); }), on && btn('Look closely', () => this.look(true)), btn('End call', () => { this.send(JSON.stringify({ t: 'stop' })); this.end('The call has ended.'); }, { className: 'end' })))); this.words(); if (on) this.video.play().catch(() => {});
  }
  end(why) { if (this.over) return; this.over = true; clearInterval(this.eye); clearInterval(this.beat); this.voice?.hush(); for (const s of [this.mic, this.cam]) s?.getTracks().forEach(t => t.stop()); this.video.srcObject = null; try { this.ws?.close(); } catch { /* closed already */ } this.ctx?.close().catch(() => {}); this.wake?.release().catch(() => {}); call = null; note = why || 'The call has ended.'; start(); }
}
function begin(w) { note = ''; who = w; call = new LiveCall(w); call.begin().catch(() => call?.end('The call could not start. Try again.')); }
const gone = why => { if (call) { call.send(JSON.stringify({ t: 'stop' })); call.end(why); } };
document.addEventListener('visibilitychange', () => { if (document.hidden) gone('The call ended when you left this page, so the camera is off.'); }); addEventListener('pagehide', () => gone(''));
(async () => {
  const [code, w] = location.hash.slice(1).split('.'); history.replaceState(null, '', '/live'); if (NAME[w]) who = w; let bad = '';
  if (code) try { await ask('open', { code }); } catch (e) { bad = e.message; }
  try { me = await ask('me'); start(); if (w && NAME[w] && code && !bad) app.querySelectorAll('.who button')[w === 'tutor' ? 1 : 0].focus(); } catch { closed(bad || code ? 'A link works once and for ten minutes. Ask High John for a new one by text, or make one in Golem on your computer.' : 'Open a new link from High John\'s text, or make one in Golem on your computer.'); }
})();
