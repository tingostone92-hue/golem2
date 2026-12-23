'use strict';
// Opens a page or picture in a window nobody sees, presses a few things and looks at it, so an agent can check its own work.
// The window has its own empty session: it can load this one creation and nothing else, no Golem page, no file, no internet.
const { shown, FRAME } = require('./creations.cjs');
const WIDTH = 1100, HEIGHT = 760, LONGEST = 15000, wait = ms => new Promise(r => setTimeout(r, ms));
let count = 0;
// Runs inside the page. It only reads sizes and presses buttons; what it gives back is treated as outside text.
const LOOK = `(() => { const e = document.documentElement, t = document.body ? document.body.innerText.trim() : ''; return { wide: e.scrollWidth - innerWidth, text: t.length, things: document.querySelectorAll('canvas,svg,img,button,input,video').length }; })()`;
const PRESS = `(() => { const all = [...document.querySelectorAll('button, [role=button], input[type=submit], input[type=button]')].filter(b => { const r = b.getBoundingClientRect(); return r.width && r.height && !b.disabled; }); const b = all.find(x => /start|play|begin|new|go/i.test(x.textContent)) || all[0]; if (!b) return ''; b.click(); return (b.textContent || b.value || '').trim().slice(0, 60) || 'a button'; })()`;

function makeTryOut({ BrowserWindow, session }) {
  return async (creation, { signal } = {}) => {
    const ses = session.fromPartition('tryout-' + ++count, { cache: false }), page = shown(creation), errors = [], say = t => { t = String(t).replace(/\s+/g, ' ').slice(0, 300); if (t && errors.length < 12 && !errors.includes(t)) errors.push(t); };
    ses.protocol.handle('golem', r => { const u = new URL(r.url); return u.host === 'creation' && u.pathname === '/page' ? new Response(page, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': FRAME, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store' } }) : new Response('', { status: 403 }); });
    ses.webRequest.onBeforeRequest((d, cb) => cb({ cancel: !/^(golem|blob|data):/.test(d.url) })); ses.setPermissionRequestHandler((_c, _k, cb) => cb(false)); ses.setPermissionCheckHandler(() => false); ses.on('will-download', e => e.preventDefault());
    const win = new BrowserWindow({ width: WIDTH, height: HEIGHT, show: false, skipTaskbar: true, focusable: false, webPreferences: { session: ses, offscreen: true, sandbox: true, contextIsolation: true, nodeIntegration: false, webviewTag: false, spellcheck: false, devTools: false, backgroundThrottling: false } }), c = win.webContents;
    let last = null, over = false, timer; c.setFrameRate(20); c.setAudioMuted(true); c.on('paint', (_e, _r, image) => { last = image; });
    c.setWindowOpenHandler(() => ({ action: 'deny' })); c.on('will-frame-navigate', e => e.preventDefault()); c.on('will-attach-webview', e => e.preventDefault()); c.on('will-prevent-unload', e => e.preventDefault()); c.setWebRTCIPHandlingPolicy('disable_non_proxied_udp');
    c.on('console-message', e => { if (e.level === 'error') say(e.message + (e.lineNumber ? ` (line ${e.lineNumber})` : '')); });
    const shot = () => { if (!last || last.isEmpty()) return ''; const size = last.getSize(), small = size.width > WIDTH ? last.resize({ width: WIDTH }) : last; return 'data:image/jpeg;base64,' + small.toJPEG(72).toString('base64'); };
    // One colour from edge to edge means there is nothing to see.
    const blank = () => { if (!last || last.isEmpty()) return false; const b = last.toBitmap(); for (let i = 4; i < b.length; i += 4) if (Math.abs(b[i] - b[0]) > 6 || Math.abs(b[i + 1] - b[1]) > 6 || Math.abs(b[i + 2] - b[2]) > 6) return false; return true; };
    const stopped = new Promise((_, no) => { timer = setTimeout(() => no(Object.assign(new Error('stuck'), { stuck: true })), LONGEST); const stop = () => no(Object.assign(new Error('Stopped.'), { name: 'AbortError' })); if (signal?.aborted) stop(); signal?.addEventListener('abort', stop, { once: true }); c.on('render-process-gone', () => { if (!over) no(Object.assign(new Error('stuck'), { stuck: true })); }); });
    const pictures = [], look = async () => {
      await c.loadURL('golem://creation/page'); await wait(1200); const a = await c.executeJavaScript(LOOK), empty = blank(); pictures.push(shot()); if (empty || (!a.text && !a.things)) say('Nothing can be seen: the page is one plain colour.'); if (a.wide > 4) say(`It is ${Math.round(a.wide)} pixels too wide for a window of ${WIDTH}, so it scrolls sideways.`); if (creation.kind !== 'page') return '';
      const pressed = await c.executeJavaScript(PRESS); for (const k of ['Space', 'Right', 'Down']) { c.sendInputEvent({ type: 'keyDown', keyCode: k }); await wait(60); c.sendInputEvent({ type: 'keyUp', keyCode: k }); } await wait(900); await c.executeJavaScript('1'); pictures.push(shot()); return String(pressed);
    };
    try { const pressed = await Promise.race([look(), stopped]); return { errors, pressed, pictures: pictures.filter(Boolean) }; }
    catch (e) { if (e.name === 'AbortError') throw e; say(e.stuck ? 'The page stopped answering. There is probably a loop that never ends.' : 'The page could not be opened: ' + e.message); return { errors, pressed: '', pictures: pictures.filter(Boolean) }; }
    finally { over = true; clearTimeout(timer); stopped.catch(() => {}); try { if (!c.isDestroyed()) c.forcefullyCrashRenderer(); } catch { /* already gone */ } if (!win.isDestroyed()) win.destroy(); try { ses.protocol.unhandle('golem'); } catch { /* gone with it */ } }
  };
}
module.exports = { makeTryOut };
