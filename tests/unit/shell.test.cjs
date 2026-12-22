'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { protector, tmp, diskHas } = require('./helpers.cjs'), { createCore } = require('../../src/main/core/core.cjs'), { register } = require('../../src/main/channels.cjs'), { Ipc } = require('../../src/main/core/ipc.cjs'), { handler, CSP } = require('../../src/main/protocol.cjs');
const SRC = path.join(__dirname, '../../src');
const ui = { about: () => ({}), openLink() {}, send() {}, reload() {}, openFolder() {}, save: async () => true, pick: async () => null, removeOldCopies() {} };
function build() { const map = new Map(), dir = tmp(), core = createCore({ dir, protector: protector() }), ipc = new Ipc({ handle: (c, f) => map.set(c, f) }, { isTrusted: () => true }); core.ui = ui; register(ipc, core, ui); require('../../src/main/features.cjs').install({ core, ipc, ui, app: null, getWindow: () => null }); return { core, ipc, dir, call: async (c, i) => { const r = await map.get(c)({}, i); if (!r.ok) throw new Error(r.error); return r.value; } }; }
test('the bridge allows exactly the channels that exist', () => { const { ipc } = build(), listed = [...fs.readFileSync(path.join(SRC, 'main/preload.cjs'), 'utf8').split('new Set([')[1].split('])')[0].matchAll(/'([a-z-]+:[a-z-]+)'/g)].map(m => m[1]).sort(); assert.deepEqual(listed, ipc.channels()); });
test('every channel the window uses exists', () => { const { ipc } = build(), known = new Set(ipc.channels()); for (const f of fs.readdirSync(path.join(SRC, 'renderer/shell/js'))) for (const m of fs.readFileSync(path.join(SRC, 'renderer/shell/js', f), 'utf8').matchAll(/call\('([a-z-]+:[a-z-]+)'/g)) assert.ok(known.has(m[1]), f + ' uses ' + m[1]); });
test('window code never builds markup from text', () => { for (const f of fs.readdirSync(path.join(SRC, 'renderer/shell/js'))) assert.ok(!/innerHTML|insertAdjacentHTML|document\.write|eval\(/.test(fs.readFileSync(path.join(SRC, 'renderer/shell/js', f), 'utf8')), f); });
test('files are encrypted, served by id only, and odd types never open as pages', async () => {
  const { core, dir } = build(), f = core.files.add({ name: 'a.png', data: Buffer.from('PLAINMARK') }), evil = core.files.add({ name: 'x.html', type: 'text/html', data: Buffer.from('<script>') }); assert.ok(!diskHas(dir, 'PLAINMARK')); assert.throws(() => core.files.read('../keyring'));
  const go = handler({ blobs: id => { const i = core.files.info(id); return { type: i.type, show: core.files.canShow(i.type), data: core.files.read(id) }; } }), get = (u, h) => go(new Request(u, { headers: h }));
  assert.equal(await (await get('golem://app/_blob/' + f.id)).text(), 'PLAINMARK'); const part = await get('golem://app/_blob/' + f.id, { range: 'bytes=0-4' }); assert.equal(part.status, 206); assert.equal(await part.text(), 'PLAIN');
  const e = await get('golem://app/_blob/' + evil.id); assert.equal(e.headers.get('content-type'), 'application/octet-stream'); assert.equal((await get('golem://app/_blob/nope')).status, 404); assert.equal((await get('golem://evil/shell/index.html')).status, 403);
  for (const u of ['golem://app/shell/../main/main.cjs', 'golem://app/shell/%2e%2e%2fmain%2fmain.cjs', 'golem://app/constructor/x.js', 'golem://app/main/preload.cjs', 'golem://app/shell/..%5cmain.js']) assert.equal((await get(u)).status, 404, u);
  assert.match((await get('golem://app/shell/index.html')).headers.get('content-security-policy'), /script-src 'self';/); assert.ok(!/unsafe-eval|https:/.test(CSP.shell + CSP.legacy) && !CSP.shell.includes('unsafe'));
});
test('while locked, private channels refuse and the state has no private data', async () => {
  const { core, call } = build(); core.memory.add('Jersey: 12'); await core.sentry.setPin('4321'); await call('sentry:lock'); await assert.rejects(call('memory:list'), /locked/); await assert.rejects(call('approvals:answer', { id: 'x', yes: true }), /locked/); const st = await call('app:state'); assert.deepEqual(Object.keys(st).sort(), ['app', 'locked', 'look', 'sentry']); assert.equal(await call('sentry:unlock', { pin: '4321' }), true); assert.equal((await call('memory:list')).items.length, 1);
});
test('exports carry files but never secrets', async () => {
  const { core } = build(); core.vault.set('gemini', 'SECRETKEY123'); const f = core.files.add({ name: 'a.txt', data: Buffer.from('note') }), box = await core.backups.exportTo('a long passphrase'); assert.ok(!box.includes('SECRETKEY123'));
  const other = build(), pack = await other.core.backups.readExport(box, 'a long passphrase'); assert.ok(!JSON.stringify(pack).includes('SECRETKEY123') && !pack.data.vault); other.core.backups.restore(pack); assert.equal(String(other.core.files.read(f.id)), 'note'); await assert.rejects(other.core.backups.readExport(box, 'wrong passphrase'), /Wrong/);
});
test('an approval answered after a restart still runs exactly once', async () => {
  const { core } = build(), r = await core.actions.execute('add_task', { title: 'Later', date: '2031-01-01' }, { actor: 'automation', defer: true }); assert.equal(r.status, 'waiting'); assert.equal((await core.answerApproval(r.approvalId, true)).status, 'done'); assert.equal(core.records.list('plan').length, 1); await assert.rejects(core.answerApproval(r.approvalId, true));
});
test('every action Golem offers is one Gemini accepts', () => {
  const { core } = build(), { bodyFor, resolve } = require('../../src/main/ai/providers.cjs'), KEYS = new Set(['type', 'description', 'enum', 'properties', 'required', 'items']);
  const walk = (v, at) => {
    for (const k of Object.keys(v)) assert.ok(KEYS.has(k), `${at} uses ${k}`); assert.ok(['string', 'number', 'integer', 'boolean', 'array', 'object'].includes(v.type), at);
    if (v.enum) { assert.equal(v.type, 'string', at); assert.ok(v.enum.length && v.enum.every(x => typeof x === 'string' && x), `${at} has an empty choice`); }
    if (v.type === 'array') walk(v.items, at + '[]');
    if (v.type === 'object') { const names = Object.keys(v.properties || {}); assert.ok(names.length, `${at} has no fields`); for (const r of v.required || []) assert.ok(names.includes(r), at); for (const n of names) walk(v.properties[n], `${at}.${n}`); }
  };
  for (const use of ['chat', 'automation']) {
    const tools = core.actions.tools(use), sent = bodyFor(resolve({ provider: 'gemini', key: 'k' }), {}, [{ role: 'user', content: 'hi' }], { tools }).body.tools[0].functionDeclarations;
    assert.ok(sent.length > 30); assert.equal(new Set(sent.map(t => t.name)).size, sent.length);
    for (const t of sent) { assert.match(t.name, /^[A-Za-z_][A-Za-z0-9_]{0,62}$/); assert.ok(t.description, t.name); if (t.parameters) walk(t.parameters, t.name); }
  }
});
