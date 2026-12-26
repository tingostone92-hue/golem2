'use strict';
// Starts the real app with a throwaway data folder and a pretend AI server.
const { _electron } = require('playwright-core'), http = require('node:http'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { execFile, execFileSync } = require('node:child_process');
const ROOT = path.join(__dirname, '..', '..'), ELECTRON = require('electron');
// Linux: CI containers run as root. Windows: several test windows share one screen, and Windows tells a covered window to stop drawing, which leaves clicks and waits hanging.
const extra = process.platform === 'linux' ? ['--no-sandbox'] : ['--disable-features=CalculateNativeWinOcclusion', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding'];
const { AsyncLocalStorage } = require('node:async_hooks'), current = new AsyncLocalStorage();
// Says how far a long test is, for the report when it fails.
const step = text => { const s = current.getStore(); if (s) s.step = text; };
// Ends an app with every process it started. On Windows, ending the first one can leave the others running, and one busy leftover slows down all later tests.
const endAll = p => { if (process.platform === 'win32') try { execFileSync('taskkill', ['/T', '/F', '/PID', String(p.pid)], { stdio: 'ignore', timeout: 15000 }); return; } catch { /* already gone */ } p.kill(); };
// Runs one test. When it fails, says what its windows were doing and ends its apps, so they cannot disturb the next test.
async function guarded(fn, ms) {
  const apps = []; let timer;
  try { await Promise.race([current.run(apps, fn), new Promise((_, no) => { timer = setTimeout(() => no(new Error(`Took longer than ${ms / 1000} seconds`)), ms); })]); }
  catch (e) {
    for (const app of apps) {
      const look = Promise.all(app.windows().map(w => w.evaluate(() => `${location.pathname} ${document.visibilityState}`).catch(() => 'gone')));
      if (apps.step) e.stack += '\n    last step: ' + apps.step; e.stack += '\n    windows: ' + await Promise.race([look, new Promise(r => setTimeout(r, 2000, 'no answer'))]); let p = null; try { p = app.process(); } catch { /* it had closed already, and asking then would hide the real error */ } if (p) endAll(p);
    }
    throw e;
  } finally { clearTimeout(timer); }
}
const folder = () => fs.mkdtempSync(path.join(os.tmpdir(), 'golem-e2e-'));

// reply(body) returns { text, tools: [{ name, args }], delay }. Speaks the Ollama protocol.
async function fakeAI(reply, { briefing = false } = {}) {
  const seen = [], server = http.createServer(async (req, res) => {
    let raw = ''; for await (const c of req) raw += c;
    if (req.url === '/api/tags') { res.end(JSON.stringify({ models: [{ name: 'test-model' }] })); return; }
    const body = JSON.parse(raw), own = !briefing && /source="briefing"/.test(body.messages.at(-1).content); if (!own) seen.push(body); // the morning briefing asks for a sentence by itself, at an hour of its own, and would be counted as one of the test's questions; briefing: true lets it through
    const r = own ? { text: '{}' } : await reply(body, seen.length);
    if (r.status) { res.writeHead(r.status); res.end(JSON.stringify({ error: r.text })); return; }
    res.writeHead(200, { 'Content-Type': 'application/x-ndjson' });
    for (const word of (r.text || '').split(/(?<= )/)) { if (res.destroyed) return; res.write(JSON.stringify({ message: { role: 'assistant', content: word }, done: false }) + '\n'); if (r.delay) await new Promise(k => setTimeout(k, r.delay)); }
    res.end(JSON.stringify({ message: { role: 'assistant', content: '', ...(r.tools ? { tool_calls: r.tools.map(t => ({ function: { name: t.name, arguments: t.args } })) } : {}) }, done: true, done_reason: 'stop', ...(r.use || {}) }) + '\n');
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  return { url: `http://127.0.0.1:${server.address().port}`, seen, close: () => server.close() };
}
async function launch({ dir = folder(), env = {}, app: entry = ROOT, exe } = {}) {
  const app = await _electron.launch({ executablePath: exe || ELECTRON, args: [...extra, ...(exe ? [] : [entry]), `--user-data-dir=${dir}`], env: { ...process.env, GOLEM_TEST_KEY: 'e2e', GOLEM_TEST_BROWSER: 'http://127.0.0.1:9/', ...env } }); current.getStore()?.push(app);
  let page = null; for (let i = 0; i < 100 && !page; i++) { page = app.windows().find(w => w.url() === 'golem://app/shell/index.html'); if (!page) await new Promise(r => setTimeout(r, 100)); }
  if (!page) throw new Error('The Golem window did not open.');
  const errors = []; page.on('pageerror', e => errors.push('page: ' + e.message)); page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.setDefaultTimeout(15000);   await page.waitForSelector('#app:not([hidden]), #lock:not([hidden]), .setup', { state: 'attached' });
  return { app, page, dir, errors, call: (c, i) => page.evaluate(async ([c2, i2]) => { const r = await window.golem.call(c2, i2); if (!r.ok) throw new Error(r.error); return r.value; }, [c, i]), close: () => app.close() };
}
async function ready(g, ai) { // skips first-run questions
  if (ai) await g.call('ai:save', { provider: 'ollama', base: ai.url, model: 'test-model' });
  await g.call('app:setup-done'); await g.page.reload(); await g.page.waitForSelector('#rail button');
}
const open = (g, to) => g.page.evaluate(async t => (await import('/shell/js/state.js')).nav.go(t), to); // opens a page of the app by its name
function seed22(dir, seed) { const f = path.join(dir, 'seed.json'); fs.writeFileSync(f, JSON.stringify(seed)); execFileSync(ELECTRON, [...extra, path.join(__dirname, 'seed22'), `--user-data-dir=${dir}`], { env: { ...process.env, GOLEM_SEED: f }, stdio: 'ignore', timeout: 30000 }); fs.rmSync(f); }
// Clicks a button that only shows while the mouse is over its row. When the list is drawn again in between, Windows can forget where the mouse is until it moves, so this moves it again, as a person would.
async function hoverClick(page, row, button) {
  for (let i = 0; ; i++) { await page.mouse.move(2, 2 + i); await page.hover(row); try { await page.click(`${row} ${button}`, { timeout: 3000 }); return; } catch (e) { if (i === 4) throw e; } }
}
// Buttons under a part of the window that drags it. Windows moves the window there instead of clicking, and pretend clicks do not notice.
const undraggable = page => page.evaluate(() => {
  const areas = [], inside = (r, x, y) => x >= r.left && x < r.right && y >= r.top && y < r.bottom;
  for (const e of document.querySelectorAll('body *')) { const m = getComputedStyle(e).getPropertyValue('-webkit-app-region'), r = e.getBoundingClientRect(); if ((m === 'drag' || m === 'no-drag') && r.width && r.height) areas.push([m === 'drag', r]); } // later ones win, as in Chromium
  if (!areas.some(a => a[0])) return ['no drag area found'];
  return [...document.querySelectorAll('button, input, select, textarea, a, summary')].filter(e => { const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2; if (!r.width || !e.contains(document.elementFromPoint(x, y))) return false; let drag = false; for (const [d, a] of areas) if (inside(a, x, y)) drag = d; return drag; }).map(e => e.getAttribute('aria-label') || e.textContent.trim().slice(0, 40) || e.tagName);
});
// What Windows itself says is at the middle of each element: 1 is the page, 2 is the title bar. One PowerShell answers for all of them, because starting it can take half a minute on a busy test machine.
async function windowsSees(g, selectors) {
  const points = []; for (const sel of selectors) { const box = await g.page.locator(sel).boundingBox(); points.push(await g.app.evaluate(({ BrowserWindow, screen }, b) => { const w = BrowserWindow.getAllWindows().find(x => x.webContents.getURL() === 'golem://app/shell/index.html'), c = w.getContentBounds(), p = screen.dipToScreenPoint({ x: Math.round(c.x + b.x + b.width / 2), y: Math.round(c.y + b.y + b.height / 2) }); return { ...p, hwnd: w.getNativeWindowHandle().readBigUInt64LE().toString() }; }, box)); }
  const asks = points.map(at => `[W]::SendMessageW([IntPtr]${at.hwnd}, 0x84, [IntPtr]::Zero, [IntPtr]${((at.y & 0xffff) * 65536) + (at.x & 0xffff)}).ToInt64()`).join('; ');
  const code = `Add-Type -TypeDefinition 'using System; using System.Runtime.InteropServices; public class W { [DllImport("user32.dll")] public static extern bool SetProcessDPIAware(); [DllImport("user32.dll")] public static extern IntPtr SendMessageW(IntPtr h, uint m, IntPtr w, IntPtr l); }'; [void][W]::SetProcessDPIAware(); ${asks}`;
  return (await new Promise((ok, no) => execFile('powershell', ['-NoProfile', '-Command', code], { timeout: 60000 }, (e, out) => e ? no(e) : ok(out.trim())))).split(/\s+/).map(Number);
}
module.exports = { step, hoverClick, open, undraggable, windowsSees, fakeAI, launch, ready, seed22, folder, guarded };
