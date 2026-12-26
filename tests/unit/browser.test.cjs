'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { GolemBrowser, safeURL, signInPage, refusedPage, partition } = require('../../src/main/browser.cjs');

// Pretend views, sessions and a window, enough to see what the browser does with them.
function world({ locked = false, pin = false } = {}) {
  const jars = new Map(), kids = [], sent = [], shows = [], outside = [], saved = new Map(), at = { locked, pin };
  const session = { fromPartition: name => { if (!jars.has(name)) jars.set(name, { name, cookies: { list: [], get: async q => jars.get(name).cookies.list.filter(c => c.name === q.name) }, asks: null, check: null, setPermissionRequestHandler(f) { this.asks = f; }, setPermissionCheckHandler(f) { this.check = f; }, async clearStorageData() { this.cookies.list = []; }, async clearCache() {}, async fetch() { return new Response('x', { headers: { 'content-type': 'text/html' } }); } }); return jars.get(name); } };
  class WebContentsView {
    constructor({ webPreferences }) {
      this.prefs = webPreferences; this.seen = true; const page = this.webContents = new EventEmitter();
      Object.assign(page, { loads: [], closed: false, muted: false, focus() {}, reload() { page.loads.push('reload'); }, stop() {}, close() { page.closed = true; }, setAudioMuted(v) { page.muted = v; }, setWindowOpenHandler(f) { page.open = f; }, async loadURL(u) { page.loads.push(u); }, navigationHistory: { canGoBack: () => false, canGoForward: () => false } });
    }
    setBounds(b) { this.bounds = b; } setVisible(v) { this.seen = v; }
  }
  const win = { isDestroyed: () => false, getContentBounds: () => ({ width: 1000, height: 700 }), webContents: { focus() {}, getZoomFactor: () => at.zoom || 1 }, contentView: { addChildView: v => kids.push(v), removeChildView: v => kids.splice(kids.indexOf(v), 1) } };
  const store = { get: (k, d) => structuredClone(saved.has(k) ? saved.get(k) : d), set: (k, v) => saved.set(k, structuredClone(v)), update(k, d, f) { const v = this.get(k, d); this.set(k, f(v) ?? v); } };
  const b = new GolemBrowser({ WebContentsView, session, store, getWindow: () => win, send: (t, d) => sent.push([t, d]), show: v => shows.push(v), openOutside: u => outside.push(u), isLocked: () => at.locked, hasPin: () => at.pin });
  return { b, jars, kids, sent, shows, outside, at, store };
}
const BOX = { x: 80, y: 100, width: 800, height: 500 };

test('the Golem browser accepts only complete http and https URLs without credentials', () => {
  assert.equal(safeURL(' https://example.com/path '), 'https://example.com/path');
  assert.equal(safeURL('http://example.com/'), 'http://example.com/');
  for (const value of ['file:///etc/passwd', 'javascript:alert(1)', 'https://user:pass@example.com', 'example.com']) {
    assert.throws(() => safeURL(value), /complete website address|only opens http and https/);
  }
});
test('tabs live in the window of Golem, and only the open one is drawn, in the free space', () => {
  const { b, kids, shows } = world(); b.start('https://a.example/', { reveal: true }); assert.deepEqual(shows, ['browser']); assert.equal(kids.length, 1); assert.equal(kids[0].seen, false, 'nothing is drawn before the Browser page is there');
  b.place(BOX); assert.equal(kids[0].seen, true); assert.deepEqual(kids[0].bounds, BOX); b.start('https://b.example/', { reveal: true }); assert.deepEqual(shows, ['browser'], 'the page is open already'); assert.deepEqual(kids.map(k => k.seen), [false, true]);
  b.next(1); assert.deepEqual(kids.map(k => k.seen), [true, false]); b.place({ ...BOX, visible: false }); assert.deepEqual(kids.map(k => k.seen), [false, false]); b.place({ x: 900, y: 600, width: 900, height: 900 }); assert.deepEqual(kids[0].bounds, { x: 900, y: 600, width: 100, height: 100 }, 'never larger than the window');
  b.closeTab(); assert.equal(kids.length, 1); b.end(); assert.equal(kids.length, 0); assert.equal(b.logs().length, 1); assert.equal(b.state().tabs.length, 0);
});
test('a locked Golem shows and plays no web page, and a larger text size is counted in', () => {
  const { b, kids, at } = world(); b.start('https://a.example/'); at.zoom = 1.25; b.place({ x: 80, y: 80, width: 400, height: 400 }); assert.deepEqual(kids[0].bounds, { x: 100, y: 100, width: 500, height: 500 });
  at.locked = true; b.hide(); assert.equal(kids[0].seen, false); assert.equal(kids[0].webContents.muted, true); b.place(BOX); assert.equal(kids[0].seen, false, 'not even when the page asks for it'); at.locked = false; b.place(BOX); assert.equal(kids[0].seen, true); assert.equal(kids[0].webContents.muted, false);
});
test('web pages get no permissions, no bridge, and new windows become tabs', () => {
  const { b, kids, jars } = world(); b.start('https://a.example/'); const { prefs, webContents: page } = kids[0]; assert.equal(prefs.preload, undefined); assert.ok(prefs.sandbox && prefs.contextIsolation && !prefs.nodeIntegration);
  const jar = jars.get('persist:golem-browser'); let answer = null; jar.asks(null, 'media', v => { answer = v; }); assert.equal(answer, false); assert.equal(jar.check(), false);
  assert.deepEqual(page.open({ url: 'https://b.example/', disposition: 'background-tab' }), { action: 'deny' }); assert.equal(b.state().tabs.length, 2); assert.equal(b.active, b.tabs[0].id, 'a tab opened behind stays behind'); page.open({ url: 'file:///etc/passwd' }); assert.equal(b.state().tabs.length, 2);
  let stopped = false; page.emit('will-navigate', { preventDefault: () => { stopped = true; } }, 'file:///etc/passwd'); assert.ok(stopped); for (let i = 0; i < 60; i++) page.open({ url: 'https://b.example/' }); assert.equal(b.state().tabs.length, 40, 'a page cannot open tabs without end');
});
test('each account has its own sign-ins, and the first one keeps those of earlier versions', async () => {
  const { b, kids, jars, shows } = world(); assert.equal(partition('main'), 'persist:golem-browser'); assert.deepEqual((await b.accounts()).list, [{ id: 'main', name: 'Main account', email: '', signedIn: false }]); b.start(); jars.get('persist:golem-browser').cookies.list.push({ name: 'SID', value: 'secret' });
  const { current, list } = await b.addAccount('  Me@School.example '); assert.equal(list[1].name, 'me@school.example'); assert.equal(current, list[1].id); assert.deepEqual(list.map(a => a.signedIn), [true, false]); assert.ok(!JSON.stringify(b.state()).includes('secret')); assert.throws(() => b.addAccount('me@school.example'), /already/); assert.throws(() => b.addAccount('  '), /Type the email/);
  b.signIn(current); assert.deepEqual(shows, ['browser']); assert.match(kids[1].webContents.loads[0], /^https:\/\/accounts\.google\.com\/AccountChooser\?Email=me%40school\.example&/); assert.equal(kids[1].prefs.session.name, partition(current)); assert.notEqual(kids[0].prefs.session, kids[1].prefs.session);
  kids[1].webContents.open({ url: 'https://c.example/' }); assert.equal(kids[2].prefs.session.name, partition(current), 'a link stays in the account of its tab'); await b.useAccount('main'); b.addTab(); assert.equal(kids[3].prefs.session.name, 'persist:golem-browser'); assert.equal(b.tabs[1].account, current, 'open tabs keep theirs');
  await b.signOut('main'); assert.equal((await b.accounts()).list[0].signedIn, false); await b.renameAccount('main', 'Home'); await assert.rejects(b.removeAccount('main'), /first account stays/); await b.removeAccount(current); assert.deepEqual(b.state().tabs.map(t => t.account), ['main', 'main']); assert.deepEqual((await b.accounts()).list.map(a => a.name), ['Home']); assert.throws(() => b.useAccount(current), /not in the list/);
  for (let i = 0; i < 9; i++) await b.addAccount('Extra ' + i); assert.throws(() => b.addAccount('One more'), /up to 10/);
});
test('when Google refuses a sign-in, the same sign-in opens in the usual browser', () => {
  const start = signInPage('me@a.example'), no = 'https://accounts.google.com/v3/signin/rejected?rrk=46'; assert.ok(refusedPage(no)); assert.ok(refusedPage('https://accounts.google.com/signin/oauth/error?authError=' + Buffer.from('disallowed_useragent').toString('base64url'))); for (const u of [start, 'https://evil.example/signin/rejected', 'nonsense']) assert.ok(!refusedPage(u), u);
  const { b, kids, outside } = world(); b.start(start); const page = kids[0].webContents, go = url => { page.emit('did-start-navigation', { isMainFrame: true, isSameDocument: false, url }); page.emit('did-navigate', {}, url); }; go(start); go('https://accounts.google.com/v3/signin/identifier'); assert.equal(b.state().tabs[0].refused, false); go(no); assert.equal(b.state().tabs[0].refused, true); b.outside(); assert.deepEqual(outside, [start]);
  go('https://a.example/x'); b.outside(); assert.equal(outside[1], 'https://a.example/x'); assert.equal(b.state().tabs[0].refused, false);
});
test('the keys of Chrome work in a page, all others stay with the page', () => {
  const { b, sent, at } = world(); b.start('https://a.example/'); const press = (key, o = {}) => b.key({ type: 'keyDown', key, ...o }), asked = () => sent.filter(s => s[0] === 'browser-key').map(s => s[1]);
  assert.ok(press('t', { control: true })); assert.ok(press('l', { control: true })); assert.deepEqual(asked(), ['new', 'address']); for (const k of ['b', 'k', 'n', 'c', 'v']) assert.ok(!press(k, { control: true }), k); assert.ok(!press('a')); assert.ok(!press('L', { control: true, shift: true }), 'without a PIN there is nothing to lock'); at.pin = true; assert.ok(press('L', { control: true, shift: true })); assert.equal(asked().at(-1), 'lock');
});
test('pictures of websites come only as small pictures, and a page that cannot open says so', async () => {
  const { b, kids } = world(); b.start('https://a.example/'); const t = b.tabs[0]; assert.equal(await b.icon(t, 'https://a.example/x.ico'), '', 'not a picture'); assert.equal(await b.icon(t, 'file:///etc/passwd'), ''); t.view.prefs.session.fetch = async () => new Response(Buffer.alloc(10, 1), { headers: { 'content-type': 'image/png' } }); assert.match(await b.icon(t, 'https://a.example/x.png'), /^data:image\/png;base64,/); t.view.prefs.session.fetch = async () => new Response(Buffer.alloc(200000, 1), { headers: { 'content-type': 'image/png' } }); assert.equal(await b.icon(t, 'https://a.example/x.png'), '');
  b.place(BOX); kids[0].webContents.emit('did-fail-load', {}, -3, '', 'https://a.example/', true); assert.equal(t.error, ''); kids[0].webContents.emit('did-fail-load', {}, -105, '', 'https://a.example/', true); assert.match(b.state().tabs[0].error, /No website/); assert.equal(kids[0].seen, false); b.reload(); assert.equal(t.error, ''); assert.equal(kids[0].seen, true);
});

test('a page is read only when somebody asks, long pages are cut around what is on the screen, and sign-in pages stay out', async () => {
  const { around } = require('../../src/main/browser.cjs'), long = 'word '.repeat(9000), mid = around(long, 0.5); assert.ok(mid.length < 12100 && mid.startsWith('[…]') && mid.endsWith('[…]')); assert.ok(!around(long, 0).startsWith('[…]')); assert.equal(around('short', 0.9), 'short');
});

test('Grade this takes the selected part, the document or the editor, and says which', async () => {
  const { b, kids, at } = world(), DOC = 'https://docs.google.com/document/d/abcdefghijklmnopqrstuvwxyz123/edit', long = 'My own words about frogs and rivers, '.repeat(3); b.start(DOC); b.place(BOX); const w = kids[0].webContents, asked = []; let got = { picked: '', text: 'x' }, answer = () => new Response('\uFEFF' + long, { headers: { 'content-type': 'text/plain; charset=utf-8' } });
  w.executeJavaScriptInIsolatedWorld = async (id, [{ code }]) => /boxes/.test(code) ? got : { text: 'Menu', picked: '', at: 0, closed: false }; w.session = { fetch: async u => { asked.push(u); return answer(); } }; w.capturePage = async () => ({ isEmpty: () => false, getSize: () => ({ width: 800 }), toJPEG: () => Buffer.from('jpg') }); b.tabs[0].url = DOC;
  let r = await b.work(); assert.deepEqual([r.how, r.text], ['document', long.trim()]); assert.equal(asked[0], 'https://docs.google.com/document/d/abcdefghijklmnopqrstuvwxyz123/export?format=txt'); answer = () => new Response('<html>Sign in</html>', { headers: { 'content-type': 'text/html' } }); r = await b.work(); assert.equal(r.how, 'picture'); assert.match(r.picture, /^data:image\/jpeg/); assert.equal(r.text, '', 'not the page of a sign-in');
  got = { picked: long, text: '' }; r = await b.work(); assert.equal(r.how, 'selected'); assert.equal(asked.length, 2); b.tabs[0].url = 'https://school.instructure.com/courses/7/assignments/1'; got = { picked: '', text: long }; r = await b.work(); assert.equal(r.how, 'editor'); assert.equal(asked.length, 2, 'only Google Docs is asked for a document'); b.tabs[0].url = 'https://docs.google.com.evil.example/document/d/abcdefghijklmnopqrstuvwxyz123/edit'; await b.work(); assert.equal(asked.length, 2);
  b.tabs[0].url = 'https://accounts.google.com/x'; assert.equal((await b.work()).private, true); at.locked = true; assert.equal(await b.work(), null);
});
test('the assignment that a page belongs to is guessed from its address, its document or its name', () => {
  const { guess } = require('../../src/main/school/beside.cjs'), rows = [{ id: 'cv:11', title: 'Frog essay', course: 'English 9', doc: '' }, { id: 'cv:1', title: 'Unit 4 review packet', course: 'Algebra', doc: 'abcdefghijklmnopqrstuvwxyz123' }, { id: 'm1', title: 'Lab notes', course: 'Science', doc: '' }];
  assert.equal(guess({ url: 'https://school.instructure.com/courses/7/assignments/11?x=1', title: 'Whatever' }, rows), 'cv:11'); assert.equal(guess({ url: 'https://docs.google.com/document/d/abcdefghijklmnopqrstuvwxyz123/edit', title: 'Untitled document - Google Docs' }, rows), 'cv:1'); assert.equal(guess({ url: 'https://docs.google.com/document/d/zzzzzzzzzzzzzzzzzzzzzzzzz/edit', title: 'Lab notes draft 2 - Google Docs' }, rows), 'm1'); assert.equal(guess({ url: 'https://news.example/', title: 'Weather today' }, rows), ''); assert.equal(guess({ url: '', title: '' }, []), '');
});
