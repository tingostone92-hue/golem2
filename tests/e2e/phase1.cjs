'use strict';
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const H = require('./harness.cjs');
const has = (dir, text) => fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter(f => f.isFile() && fs.readFileSync(path.join(f.parentPath, f.name)).includes(text)).map(f => f.name);

module.exports = {
  async 'chat: approve, undo, stop, private, restart'() {
    let mode = 'task';
    const ai = await H.fakeAI(b => { const last = b.messages.at(-1); if (mode === 'slow') return { text: 'word '.repeat(400), delay: 15 }; if (last.role === 'tool') return { text: 'All **done**.' }; if (mode === 'task') return { tools: [{ name: 'add_task', args: { title: 'Pack gear', date: '2031-01-02', time: '07:00' } }] }; return { text: 'Hello <img src=x onerror=alert(1)> [x](javascript:alert(1))' }; });
    const g = await H.launch(); const { page } = g; await H.ready(g, ai); await page.click('.maker.second');
    const say = async t => { await page.fill('.composer textarea', t); await page.keyboard.press('Enter'); };
    await say('pack gear tomorrow'); await page.click('.approval .primary'); await page.waitForSelector('.md strong');
    const tasks = async () => (await g.call('planner:get', {})).tasks; assert.equal((await tasks())[0].title, 'Pack gear');
    await page.click('.step .link'); await page.waitForSelector('text=Undone'); assert.equal((await tasks()).length, 0);
    mode = 'html'; await say('hi'); await page.waitForSelector('.md >> text=Hello'); assert.equal(await page.locator('.md img, .md a').count(), 0, 'text from the model never becomes markup');
    mode = 'slow'; await say('long'); await page.waitForSelector('.send.busy'); await page.waitForTimeout(150); await page.click('.send.busy'); await page.waitForSelector('text=You stopped this reply.');
    mode = 'html'; await page.keyboard.press('Control+n'); await page.click('.composer [aria-label=Add]'); await page.click('text=Private chat'); await say('SECRETPHRASE my favourite sport is golf'); await page.waitForSelector('.md >> text=Hello');
    assert.equal((await g.call('chats:list')).length, 1); await g.close(); assert.deepEqual(has(g.dir, 'SECRETPHRASE'), []); assert.deepEqual(has(g.dir, 'Pack gear'), [], 'lists are encrypted on disk');
    const again = await H.launch({ dir: g.dir }); await again.page.waitForSelector('.chatrow'); await again.page.click('.chatrow button'); await again.page.waitForSelector('text=You stopped this reply.');
    assert.deepEqual([...g.errors, ...again.errors], []); await again.close(); ai.close();
  },
  async 'upgrade from 2.2: everything moves, the key leaves plain storage, old copies go only after a yes'() {
    const dir = H.folder(), KEY = 'AIzaFAKEKEYfake1234567890', app = { settings: { nick: 'Boss', geminiKey: KEY, homeStyle: 'penthouse' }, plan: [{ id: 'p1', title: 'Old plan item', date: '2031-01-01', status: 'todo' }], chats: [{ title: 'Old chat', msgs: [{ r: 'user', c: 'hello from 2.2', t: 1.76e12 }, { r: 'golem', c: 'hi', t: 1.76e12 }] }] };
    H.seed22(dir, { storage: { 'golem.v1': JSON.stringify(app), 'golem.gemini.key': KEY, 'golem.memory': 'Main sport: lacrosse', 'golem.penthouse.v1': '{"x":1}' }, files: { 'memory.txt': 'Main sport: lacrosse\nGym: UNIQUEGYM', 'system-memory.txt': 'Keep it short' } });
    let g = await H.launch({ dir }); await g.page.waitForSelector('text=Your Golem 2.2 data is here'); await H.ready(g);
    assert.equal((await g.call('planner:get', {})).tasks[0].title, 'Old plan item'); assert.match(JSON.stringify(await g.call('memory:list')), /UNIQUEGYM/); const d = JSON.stringify(await g.call('app:state')); assert.ok(!d.includes(KEY)); assert.ok(!/penthouse/i.test(d));
    const ai = await g.call('ai:describe'); assert.equal(ai.providers.find(p => p.id === 'gemini').hasKey, true); assert.equal((await g.call('chats:list'))[0].title, 'Old chat');
    assert.ok(fs.existsSync(path.join(dir, 'memory.txt')), 'old copies stay until the owner agrees');
    await g.page.click('text=Remove old copies'); await g.page.click('dialog >> text=Remove them'); await g.page.waitForSelector('text=Removed.'); assert.ok(!fs.existsSync(path.join(dir, 'memory.txt'))); await g.close();
    g = await H.launch({ dir }); assert.equal((await g.call('planner:get', {})).tasks.length, 1); await g.close();
    assert.deepEqual(has(dir, KEY), [], 'the key is nowhere on disk in plain text'); assert.deepEqual(has(dir, 'UNIQUEGYM'), []); assert.deepEqual(g.errors, []);
  },
  async 'sentry lock: hides everything until the PIN'() {
    const g = await H.launch(), { page } = g; await H.ready(g); await g.call('sentry:pin', { pin: '7391' }); await page.reload(); await page.waitForSelector('#rail button');
    await page.keyboard.press('Control+Shift+L'); await page.waitForSelector('#lock form'); await assert.rejects(g.call('chats:list'), /locked/i); await assert.rejects(g.call('memory:list'), /locked/i);
    await page.fill('#lock input', '0000'); await page.keyboard.press('Enter'); await page.waitForSelector('text=That is not the PIN.'); await page.fill('#lock input', '7391'); await page.keyboard.press('Enter'); await page.waitForSelector('#rail button');
    assert.deepEqual(g.errors, []); await g.close();
  },
  async 'window is sealed: no node, no internet, no stray navigation, only known channels'() {
    const g = await H.launch(), { page } = g; await H.ready(g);
    const r = await page.evaluate(async () => { const out = { node: typeof window.require + typeof window.process, keys: Object.keys(window.golem) }; out.net = await fetch('https://example.com').then(() => 'open', () => 'blocked'); out.file = await fetch('file:///etc/hostname').then(() => 'open', () => 'blocked'); out.up = (await fetch('golem://app/shell/..%2f..%2fmain/main.cjs')).status; out.main = (await fetch('golem://app/main/main.cjs')).status; out.bad = await window.golem.call('shell:run', {}).then(() => 'open', e => e.message); out.extra = await window.golem.call('chats:get', { id: 'x', evil: 1 }); try { out.eval = new Function('return 1')(); } catch { out.eval = 'blocked'; } location.href = 'https://example.com'; return out; });
    assert.equal(r.node, 'undefinedundefined'); assert.deepEqual(r.keys.sort(), ['call', 'on']); assert.equal(r.net, 'blocked'); assert.equal(r.file, 'blocked'); assert.ok([403, 404].includes(r.up)); assert.equal(r.main, 404); assert.match(r.bad, /Unknown channel/); assert.equal(r.extra.ok, false); assert.equal(r.eval, 'blocked');
    await page.waitForTimeout(200); assert.match(page.url(), /^golem:\/\/app\/shell/); await g.close();
  },
  async 'every section and page opens without an error, old links still lead somewhere'() {
    const g = await H.launch(), { page } = g; await H.ready(g); const at = () => page.evaluate(async () => (await import('/shell/js/state.js')).nav.current());
    assert.equal(await at(), 'chat', 'Golem opens on a new chat'); assert.deepEqual(await page.locator('#rail button > span:last-child').allTextContents(), ['Chats', 'Systems', 'Modules', 'Email', 'Call', 'Browser', 'URC', 'Develop', 'Productivity', 'Anansi']);
    for (const s of ['Chats', 'Systems', 'Modules', 'Email', 'Call', 'Browser', 'URC', 'Develop', 'Productivity', 'Anansi']) { await page.click(`#rail >> text=${s}`); assert.equal(await page.locator('#rail .on').textContent().then(x => x.includes(s)), true); const n = await page.locator('#sidebar .links .nav, #sidebar .side-scroll > .nav:not(.quiet)').count(); assert.ok(n >= (['Chats', 'Call', 'Browser', 'Anansi'].includes(s) ? 1 : 3), s + ' has a list'); for (let i = 0; i < n; i++) { if (await page.locator('#app.side-off').count()) await page.keyboard.press('Control+b'); /* the browser tucks the menu away */ await page.locator('#sidebar .links .nav, #sidebar .side-scroll > .nav:not(.quiet)').nth(i).click(); await page.waitForTimeout(100); assert.ok((await page.textContent('#main')).length > 3); } }
    for (const [old, now] of [['tab/school', 'school'], ['tab/lacrosse', 'chat'], ['command', 'inbox'], ['email', 'inbox'], ['nonsense', 'chat'], ['inbox/drafts', 'email/drafts']]) { await H.open(g, old); assert.equal(await at(), now, old); }
    assert.ok(!/undefined|\[object/.test(await page.textContent('body'))); assert.deepEqual(g.errors, []); await g.close();
  },
  async 'backups: restore brings data back, look survives restart'() {
    const g = await H.launch(); await H.ready(g); await g.call('memory:add', { text: 'Jersey: 12' }); await g.call('prefs:set', { theme: 'light', accent: 'ice' }); const name = await g.call('backups:now');
    const m = (await g.call('memory:list')).items[0]; await g.call('memory:act', { id: m.id, act: 'remove' }); await g.call('backups:restore', { name }).catch(() => {}); await g.page.waitForSelector('#rail button'); assert.equal((await g.call('memory:list')).items[0].status, 'active');
    assert.equal(await g.page.evaluate(() => document.documentElement.dataset.theme + document.documentElement.dataset.accent), 'lightice'); assert.deepEqual(g.errors, []); await g.close();
  }
};
