'use strict';
// Starts the real app with a throwaway data folder and a pretend AI server.
const { _electron } = require('playwright-core'), http = require('node:http'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { execFileSync } = require('node:child_process');
const ROOT = path.join(__dirname, '..', '..'), ELECTRON = require('electron');
// Linux: CI containers run as root. Windows: several test windows share one screen, and Windows tells a covered window to stop drawing, which leaves clicks and waits hanging.
const extra = process.platform === 'linux' ? ['--no-sandbox'] : ['--disable-features=CalculateNativeWinOcclusion', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding'];
const { AsyncLocalStorage } = require('node:async_hooks'), current = new AsyncLocalStorage();
// Runs one test. When it fails, says what its windows were doing and ends its apps, so they cannot disturb the next test.
async function guarded(fn, ms) {
  const apps = []; let timer;
  try { await Promise.race([current.run(apps, fn), new Promise((_, no) => { timer = setTimeout(() => no(new Error(`Took longer than ${ms / 1000} seconds`)), ms); })]); }
  catch (e) {
    for (const app of apps) {
      const look = Promise.all(app.windows().map(w => w.evaluate(() => `${location.pathname} ${document.visibilityState}`).catch(() => 'gone')));
      e.stack += '\n    windows: ' + await Promise.race([look, new Promise(r => setTimeout(r, 2000, 'no answer'))]); app.process().kill();
    }
    throw e;
  } finally { clearTimeout(timer); }
}
const folder = () => fs.mkdtempSync(path.join(os.tmpdir(), 'golem-e2e-'));

// reply(body) returns { text, tools: [{ name, args }], delay }. Speaks the Ollama protocol.
async function fakeAI(reply) {
  const seen = [], server = http.createServer(async (req, res) => {
    let raw = ''; for await (const c of req) raw += c;
    if (req.url === '/api/tags') { res.end(JSON.stringify({ models: [{ name: 'test-model' }] })); return; }
    const body = JSON.parse(raw); seen.push(body); const r = await reply(body, seen.length);
    if (r.status) { res.writeHead(r.status); res.end(JSON.stringify({ error: r.text })); return; }
    res.writeHead(200, { 'Content-Type': 'application/x-ndjson' });
    for (const word of (r.text || '').split(/(?<= )/)) { if (res.destroyed) return; res.write(JSON.stringify({ message: { role: 'assistant', content: word }, done: false }) + '\n'); if (r.delay) await new Promise(k => setTimeout(k, r.delay)); }
    res.end(JSON.stringify({ message: { role: 'assistant', content: '', ...(r.tools ? { tool_calls: r.tools.map(t => ({ function: { name: t.name, arguments: t.args } })) } : {}) }, done: true, done_reason: 'stop' }) + '\n');
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  return { url: `http://127.0.0.1:${server.address().port}`, seen, close: () => server.close() };
}
async function launch({ dir = folder(), env = {}, app: entry = ROOT, exe } = {}) {
  const app = await _electron.launch({ executablePath: exe || ELECTRON, args: [...extra, ...(exe ? [] : [entry]), `--user-data-dir=${dir}`], env: { ...process.env, GOLEM_TEST_KEY: 'e2e', ...env } }); current.getStore()?.push(app);
  let page = null; for (let i = 0; i < 100 && !page; i++) { page = app.windows().find(w => w.url() === 'golem://app/shell/index.html'); if (!page) await new Promise(r => setTimeout(r, 100)); }
  if (!page) throw new Error('The Golem window did not open.');
  const errors = []; page.on('pageerror', e => errors.push('page: ' + e.message)); page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.setDefaultTimeout(15000);   await page.waitForSelector('#app:not([hidden]), #lock:not([hidden]), .setup', { state: 'attached' });
  return { app, page, dir, errors, call: (c, i) => page.evaluate(async ([c2, i2]) => { const r = await window.golem.call(c2, i2); if (!r.ok) throw new Error(r.error); return r.value; }, [c, i]), close: () => app.close() };
}
async function ready(g, ai) { // skips first-run questions
  if (ai) await g.call('ai:save', { provider: 'ollama', base: ai.url, model: 'test-model' });
  await g.call('app:setup-done'); await g.page.reload(); await g.page.waitForSelector('.composer');
}
function seed22(dir, seed) { const f = path.join(dir, 'seed.json'); fs.writeFileSync(f, JSON.stringify(seed)); execFileSync(ELECTRON, [...extra, path.join(__dirname, 'seed22'), `--user-data-dir=${dir}`], { env: { ...process.env, GOLEM_SEED: f }, stdio: 'ignore', timeout: 30000 }); fs.rmSync(f); }
module.exports = { fakeAI, launch, ready, seed22, folder, guarded };
