'use strict';
// Opens a page or picture in a window nobody sees, presses a few things and looks at it, so an agent can check its own work.
// The window has its own empty session: it can load this one creation and nothing else, no Golem page, no file, no internet.
const { shown, FRAME } = require('./creations.cjs');
const WIDTH = 1100, HEIGHT = 760, LONGEST = 15000, wait = ms => new Promise(r => setTimeout(r, ms));
let count = 0;
// Runs inside the page. It only reads sizes and presses buttons; what it gives back is treated as outside text.
const LOOK = `(() => { const e = document.documentElement, t = document.body ? document.body.innerText.trim() : ''; return { wide: e.scrollWidth - innerWidth, text: t.length, things: document.querySelectorAll('canvas,svg,img,button,input,video').length }; })()`;
const PRESS = `(() => { const all = [...document.querySelectorAll('button, [role=button], input[type=submit], input[type=button]')].filter(b => { const r = b.getBoundingClientRect(); return r.width && r.height && !b.disabled; }); const b = all.find(x => /start|play|begin|new|go/i.test(x.textContent)) || all[0]; if (!b) return ''; b.click(); return (b.textContent || b.value || '').trim().slice(0, 60) || 'a button'; })()`;

// Things people meet that no error message shows: fields without a name, and rows of buttons that all sound the same.
const NAMES = `(() => { const out = [], say = e => (e.getAttribute('aria-label') || (e.labels && [...e.labels].map(l => l.textContent).join(' ')) || e.getAttribute('title') || (e.tagName === 'BUTTON' ? e.textContent || e.querySelector('svg title')?.textContent : '') || (e.getAttribute('aria-labelledby') || '').split(/\\s+/).map(i => i && document.getElementById(i)?.textContent || '').join(' ') || '').replace(/\\s+/g, ' ').trim(), seen = e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  const bare = [...document.querySelectorAll('input:not([type=hidden]):not([type=submit]):not([type=button]):not([type=reset]):not([type=image]), select, textarea, button')].filter(e => seen(e) && !say(e)); if (bare.length) out.push('Without a label for screen readers: ' + bare.slice(0, 4).map(e => e.tagName.toLowerCase() + (e.id ? '#' + e.id : '')).join(', '));
  const names = new Map(); for (const b of document.querySelectorAll('li button, tr button, article button')) if (seen(b)) { const n = say(b); if (/^(delete|remove|edit|change)\\b/i.test(n)) names.set(n, (names.get(n) || 0) + 1); } for (const [n, x] of names) if (x > 1) out.push(x + ' buttons in the list are all called "' + n.slice(0, 40) + '". Each needs a label (aria-label) that says what it belongs to'); return out; })()`;
// One check. The script gets a few helpers and answers true or what is wrong; an error in it counts as wrong too.
const run = script => `(async () => { const $ = s => typeof s === 'string' ? document.querySelector(s) : s, $$ = s => [...document.querySelectorAll(s)], wait = ms => new Promise(r => setTimeout(r, Math.min(+ms || 0, 3000))), need = s => { const e = $(s); if (!e) throw new Error('There is no ' + s + ' in the page'); return e; }, type = (s, v) => { const e = need(s); e.focus(); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }, click = s => need(s).click();
  try { const f = new (Object.getPrototypeOf(async function () {}).constructor)('$', '$$', 'type', 'click', 'wait', ${JSON.stringify(script)}), r = await f($, $$, type, click, wait); return r === true ? true : r === undefined ? 'the check gave no answer' : typeof r === 'string' ? r : 'it gave ' + JSON.stringify(r); } catch (e) { return String(e && e.message || e); } })()`;
const STORE = 'JSON.stringify(Object.fromEntries(Object.keys(localStorage).map(k => [k, localStorage.getItem(k)])))', NARROW = 375, EACH = 6000, ALL = 45000;

function makeTryOut({ BrowserWindow, session }) {
  // checks: what to test. only: just those, without looking at the page again.
  return async (creation, { signal, checks = [], only = false } = {}) => {
    let page = shown(creation), over = false; const ses = session.fromPartition('tryout-' + ++count, { cache: false }), errors = [], say = t => { t = String(t).replace(/\s+/g, ' ').slice(0, 300); if (t && errors.length < 12 && !errors.includes(t)) errors.push(t); };
    ses.protocol.handle('golem', r => { const u = new URL(r.url); return u.host === 'creation' && u.pathname === '/page' ? new Response(page, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': FRAME, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store' } }) : new Response('', { status: 403 }); });
    ses.webRequest.onBeforeRequest((d, cb) => cb({ cancel: !/^(golem|blob|data):/.test(d.url) })); ses.setPermissionRequestHandler((_c, _k, cb) => cb(false)); ses.setPermissionCheckHandler(() => false); ses.on('will-download', e => e.preventDefault());
    const win = new BrowserWindow({ width: WIDTH, height: HEIGHT, show: false, skipTaskbar: true, focusable: false, webPreferences: { session: ses, offscreen: true, sandbox: true, contextIsolation: true, nodeIntegration: false, webviewTag: false, spellcheck: false, devTools: false, backgroundThrottling: false } }), c = win.webContents;
    let last = null, timer; c.setFrameRate(20); c.setAudioMuted(true); c.on('paint', (_e, _r, image) => { last = image; });
    c.setWindowOpenHandler(() => ({ action: 'deny' })); c.on('will-frame-navigate', e => e.preventDefault()); c.on('will-attach-webview', e => e.preventDefault()); c.on('will-prevent-unload', e => e.preventDefault()); c.setWebRTCIPHandlingPolicy('disable_non_proxied_udp');
    c.on('console-message', e => { if (e.level === 'error') say(e.message + (e.lineNumber ? ` (line ${e.lineNumber})` : '')); });
    const shot = () => { if (!last || last.isEmpty()) return ''; const size = last.getSize(), small = size.width > WIDTH ? last.resize({ width: WIDTH }) : last; return 'data:image/jpeg;base64,' + small.toJPEG(72).toString('base64'); };
    // One colour from edge to edge means there is nothing to see.
    const blank = () => { if (!last || last.isEmpty()) return false; const b = last.toBitmap(); for (let i = 4; i < b.length; i += 4) if (Math.abs(b[i] - b[0]) > 6 || Math.abs(b[i + 1] - b[1]) > 6 || Math.abs(b[i + 2] - b[2]) > 6) return false; return true; };
    const stopped = new Promise((_, no) => { timer = setTimeout(() => no(Object.assign(new Error('stuck'), { stuck: true })), LONGEST + (checks.length ? ALL : 0)); const stop = () => no(Object.assign(new Error('Stopped.'), { name: 'AbortError' })); if (signal?.aborted) stop(); signal?.addEventListener('abort', stop, { once: true }); c.on('render-process-gone', () => { if (!over) no(Object.assign(new Error('stuck'), { stuck: true })); }); });
    const pictures = [], look = async () => {
      await c.loadURL('golem://creation/page'); await wait(1200); const a = await c.executeJavaScript(LOOK), empty = blank(); pictures.push(shot()); if (empty || (!a.text && !a.things)) say('Nothing can be seen: the page is one plain colour.'); if (a.wide > 4) say(`It is ${Math.round(a.wide)} pixels too wide for a window of ${WIDTH}, so it scrolls sideways.`); if (creation.kind !== 'page') return '';
      const pressed = await c.executeJavaScript(PRESS); say2(await c.executeJavaScript(NAMES)); for (const k of ['Space', 'Right', 'Down']) { c.sendInputEvent({ type: 'keyDown', keyCode: k }); await wait(60); c.sendInputEvent({ type: 'keyUp', keyCode: k }); } await wait(900); await c.executeJavaScript('1'); pictures.push(shot());
      win.setContentSize(NARROW, HEIGHT); await wait(300); const small = await c.executeJavaScript(LOOK); if (small.wide > 4) say(`On a phone (${NARROW} pixels wide) it is ${Math.round(small.wide)} pixels too wide, so it scrolls sideways.`); win.setContentSize(WIDTH, HEIGHT); return String(pressed);
    };
    const say2 = list => { for (const t of Array.isArray(list) ? list : []) say(t); };
    // Every check gets a fresh page without saved data, so one cannot spoil the next.
    const ran = [], begun = Date.now(), prove = async () => {
      for (const k of checks) {
        if (Date.now() - begun > ALL) { ran.push({ name: k.name, ok: false, why: 'there was no time left for it' }); continue; } const row = { name: k.name, ok: false, why: 'the page stopped answering, probably a loop that never ends' }; ran.push(row); let t;
        const late = new Promise((_, no) => { t = setTimeout(() => no(Object.assign(new Error('stuck'), { stuck: true })), EACH); }); late.catch(() => {});
        try {
          const one = async (saved, script) => { page = shown(creation, saved); await c.loadURL('golem://creation/page'); await wait(120); return c.executeJavaScript(run(script)); }; let a = await Promise.race([one({}, k.script), late]);
          if (k.after && a === true) { const saved = JSON.parse(await Promise.race([c.executeJavaScript(STORE), late])); a = await Promise.race([one(saved, k.after), late]); } say2(await Promise.race([c.executeJavaScript(NAMES), late])); row.ok = a === true; row.why = row.ok ? '' : String(a).slice(0, 300);
        } finally { clearTimeout(t); }
      }
    };
    try { const pressed = only ? '' : await Promise.race([look(), stopped]); await Promise.race([prove(), stopped]); return { errors, pressed, pictures: pictures.filter(Boolean), checks: ran }; }
    catch (e) { if (e.name === 'AbortError') throw e; say(e.stuck ? 'The page stopped answering. There is probably a loop that never ends.' : 'The page could not be opened: ' + e.message); for (const k of checks.slice(ran.length)) ran.push({ name: k.name, ok: false, why: 'it did not come to this one' }); return { errors, pressed: '', pictures: pictures.filter(Boolean), checks: ran }; }
    finally { over = true; clearTimeout(timer); stopped.catch(() => {}); try { if (!c.isDestroyed()) c.forcefullyCrashRenderer(); } catch { /* already gone */ } if (!win.isDestroyed()) win.destroy(); try { ses.protocol.unhandle('golem'); } catch { /* gone with it */ } }
  };
}
module.exports = { makeTryOut };
