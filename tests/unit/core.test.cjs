'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { protector, tmp, world, diskHas } = require('./helpers.cjs');
const { openKeyring } = require('../../src/main/core/keyring.cjs'), { Store } = require('../../src/main/core/store.cjs'), { Backups } = require('../../src/main/core/backup.cjs');
const { migrate22, removeOldFiles } = require('../../src/main/core/migrate.cjs'), { Ipc, trustedSender } = require('../../src/main/core/ipc.cjs');
const { s, ValidationError } = require('../../src/main/core/schema.cjs'), { redact } = require('../../src/main/core/redact.cjs'), { Memory } = require('../../src/main/knowledge/memory.cjs');
const FAKE_KEY = 'AI' + 'zaTEST' + 'x'.repeat(33);

test('schema: accepts good input, rejects unknown fields, wrong types and oversize text', () => {
  const x = s.obj({ a: s.str({ max: 5 }), n: s.num({ int: true, min: 1, optional: true }), l: s.arr(s.str(), { max: 2, default: [] }) });
  assert.deepEqual(x.check({ a: ' hi ' }), { a: 'hi', l: [] });
  for (const bad of [{}, { a: 'toolong' }, { a: 'x', b: 1 }, { a: 1 }, { a: 'x', n: 1.5 }, { a: 'x', l: ['1', '2', '3'] }, [], { a: 'x', __proto__x: 1 }]) assert.throws(() => x.check(bad), ValidationError);
  assert.deepEqual(x.json().required, ['a', 'l'].filter(k => !x.fields[k].optional));
});
test('keyring: same key comes back, another account cannot open it, a lost key is never replaced', () => {
  const dir = tmp(), k = openKeyring(dir, protector());
  assert.ok(openKeyring(dir, protector()).equals(k));
  assert.ok(!fs.readFileSync(path.join(dir, 'keyring.json'), 'utf8').includes(k.toString('base64')));
  assert.throws(() => openKeyring(dir, protector('other pc')), e => e.code === 'locked');
  const st = new Store({ dir, key: k }); st.set('x', 1); st.flush(); fs.rmSync(path.join(dir, 'keyring.json'));
  assert.throws(() => openKeyring(dir, protector()), e => e.code === 'missing');
  assert.throws(() => openKeyring(tmp(), { ...protector(), available: () => false }), e => e.code === 'no-protection');
});
test('store: encrypted, survives restart, recovers from a damaged file, runs upgrades', () => {
  const w = world(); w.store.set('notes', ['PRIVATE-WORDS']); w.store.flush(); w.store.set('notes', ['PRIVATE-WORDS', 'two']); w.store.flush();
  assert.ok(!diskHas(w.dir, 'PRIVATE-WORDS'));
  assert.deepEqual(new Store({ dir: w.dir, key: w.key }).get('notes'), ['PRIVATE-WORDS', 'two']);
  const f = path.join(w.dir, 'data', 'notes.gdb'); fs.writeFileSync(f, 'broken');
  const again = new Store({ dir: w.dir, key: w.key }); assert.deepEqual(again.get('notes'), ['PRIVATE-WORDS']); assert.ok(again.problems.length >= 1);
  assert.ok(fs.readdirSync(path.join(w.dir, 'data')).some(n => n.includes('damaged')));
  again.flush();
  const up = new Store({ dir: w.dir, key: w.key, migrations: { notes: [v => v.map(t => ({ t }))] } }); assert.deepEqual(up.get('notes'), [{ t: 'PRIVATE-WORDS' }]); up.flush();
  assert.throws(() => new Store({ dir: w.dir, key: w.key }).get('notes'), /newer/);
  assert.throws(() => w.store.get('../x'), /Bad collection/);
});
test('store: a file Windows holds for a moment is still saved at once, and a stuck one never loses the newest copy', () => {
  const w = world(), real = fs.renameSync, held = code => Object.assign(new Error(code), { code }); w.store.set('notes', ['old']); w.store.flush();
  try {
    let n = 0; fs.renameSync = (a, b) => { if (n++ % 3 !== 2) throw held('EPERM'); return real(a, b); };
    w.store.set('notes', ['new']); assert.equal(w.store.flush(), true); assert.deepEqual(world({ dir: w.dir, key: w.key }).store.get('notes'), ['new']);
    // The last move never works, and then Golem is killed.
    fs.renameSync = (a, b) => { if (a.endsWith('.tmp')) throw held('EBUSY'); return real(a, b); };
    w.store.set('notes', ['newest']); assert.equal(w.store.flush(), false);
  } finally { fs.renameSync = real; clearTimeout(w.store.timer); }
  const again = world({ dir: w.dir, key: w.key }); assert.deepEqual(again.store.get('notes'), ['newest']); assert.equal(again.store.flush(), true); assert.deepEqual(world({ dir: w.dir, key: w.key }).store.get('notes'), ['newest']);
  again.store.delete('notes'); assert.deepEqual(fs.readdirSync(path.join(w.dir, 'data')).filter(f => f.startsWith('notes')), []);
});
test('store: a file cannot be swapped for another collection', () => {
  const w = world(); w.store.set('a', 1); w.store.set('b', 2); w.store.flush();
  fs.copyFileSync(path.join(w.dir, 'data', 'a.gdb'), path.join(w.dir, 'data', 'b.gdb'));
  assert.equal(new Store({ dir: w.dir, key: w.key }).get('b', 'none'), 'none');
});
test('vault: secret never on disk in plain text, and gone after delete', () => {
  const w = world(); w.vault.set('gemini', FAKE_KEY); assert.equal(w.vault.get('gemini'), FAKE_KEY); assert.ok(!diskHas(w.dir, FAKE_KEY));
  assert.ok(!JSON.stringify(w.vault.list()).includes(FAKE_KEY)); w.vault.delete('gemini'); assert.equal(w.vault.get('gemini'), '');
});
test('redaction hides keys, tokens and passwords', () => {
  for (const t of [FAKE_KEY, 'Bearer ' + 'a'.repeat(40), 'sk-' + 'b'.repeat(40), 'password: hunter2222']) assert.ok(!redact('x ' + t + ' y').includes(t.split(/[ ]/).pop()), t);
});
test('backups: verified, restorable, passphrase protected, no secrets inside', async () => {
  const w = world(), b = new Backups({ store: w.store, key: w.key, dir: w.dir }); w.vault.set('gemini', FAKE_KEY); w.store.set('notes', ['one']); w.store.flush();
  const name = b.auto('daily'); w.store.set('notes', []); assert.ok(!JSON.stringify(b.readAuto(name)).includes('vault'));
  b.restore(b.readAuto(name)); assert.deepEqual(w.store.get('notes'), ['one']); assert.equal(w.vault.get('gemini'), FAKE_KEY);
  const file = await b.exportTo('a long passphrase'); assert.ok(!file.includes('one'));
  await assert.rejects(b.readExport(file, 'wrong passphrase'), /Wrong passphrase/); await assert.rejects(b.exportTo('short'));
  const other = world(), ob = new Backups({ store: other.store, key: other.key, dir: other.dir }); ob.restore(await ob.readExport(file, 'a long passphrase')); assert.deepEqual(other.store.get('notes'), ['one']);
  assert.throws(() => b.readAuto('../../x'), /Unknown/);
  const cut = Buffer.from(file); cut[cut.length - 3] ^= 1; await assert.rejects(b.readExport(cut, 'a long passphrase'));
});
const golem22 = () => ({ 'golem.v1': JSON.stringify({ settings: { nick: 'Boss', geminiKey: '' }, chats: [{ title: 'Hello', last: 1700000000000, msgs: [{ r: 'user', c: 'hi', t: 1700000000000 }, { r: 'golem', c: 'hey' }] }], food: [{ n: 'cake' }] }),
  'golem.gemini.key': FAKE_KEY, 'golem.gemini.model': 'gemini-x', 'golem.memory': 'Main sport: Lacrosse\nLikes baking', 'golem.system.memory': 'Be brief', 'golem.memory.pending.v1': '["Maybe likes chess"]', 'golem.penthouse.v1': '{"on":true}', 'golem.studio.v1': '{"n":1}', other: 'not golem' });
test('migration: data moves, key is sealed, Penthouse settings are dropped, old text files wait for the owner', () => {
  const w = world(), b = new Backups({ store: w.store, key: w.key, dir: w.dir }); fs.writeFileSync(path.join(w.dir, 'memory.txt'), 'Main sport: Lacrosse\nLikes baking\nNewer line');
  const r = migrate22({ dir: w.dir, entries: Object.entries(golem22()), store: w.store, vault: w.vault, backups: b, audit: w.audit });
  assert.equal(r.found, true); assert.equal(r.key, true); assert.equal(w.vault.get('gemini'), FAKE_KEY); assert.deepEqual(r.removeKeysNow, ['golem.gemini.key']);
  const m = w.store.get('memory'); assert.equal(m.filter(x => x.status === 'active').length, 4); assert.equal(m.filter(x => x.status === 'pending').length, 1);
  assert.equal(w.store.get('chats').length, 1); assert.equal(w.store.get('chat-' + w.store.get('chats')[0].id).messages[1].text, 'hey');
  const legacy = w.store.get('legacy'); assert.ok(!Object.keys(legacy).some(k => /penthouse|key/i.test(k))); assert.ok(!('other' in legacy)); assert.ok(legacy['golem.studio.v1']); assert.equal(w.store.get('app').food[0].n, 'cake'); assert.equal(w.store.get('app').settings.geminiKey, undefined);
  assert.ok(!diskHas(w.dir, FAKE_KEY)); assert.ok(!JSON.stringify(b.readAuto(w.store.get('meta').migrated22.backup)).includes(FAKE_KEY));
  assert.ok(fs.existsSync(path.join(w.dir, 'memory.txt'))); assert.deepEqual(removeOldFiles(w.dir), ['memory.txt']); assert.ok(!diskHas(w.dir, 'Newer line'));
});
test('migration: a failed write leaves the old install alone', () => {
  const w = world(), b = new Backups({ store: w.store, key: w.key, dir: w.dir }); w.store.write = () => { throw new Error('disk full'); };
  assert.throws(() => migrate22({ dir: w.dir, entries: Object.entries(golem22()).filter(([k]) => k !== 'golem.gemini.key'), store: w.store, vault: w.vault, backups: b, audit: w.audit }), /untouched/);
  assert.equal(w.store.get('meta', {}).migrated22, undefined); clearTimeout(w.store.timer);
});
test('memory: suggestions wait for approval, edits keep history, conflicts are flagged, recall finds the right fact', () => {
  const w = world(), m = new Memory(w.store, w.audit);
  const a = m.add('Main sport: Lacrosse'); m.add('Bakes sourdough bread on weekends'); m.add('Main sport: Basketball');
  const sug = m.suggest('Likes jazz'); assert.equal(m.recall('jazz').length, 0); m.accept(sug.id); assert.equal(m.recall('jazz')[0].text, 'Likes jazz');
  assert.equal(m.recall('what bread does he bake')[0].text, 'Bakes sourdough bread on weekends');
  assert.ok(m.review().some(r => r.type === 'conflict')); m.edit(a.id, { text: 'Main sport: Golf' }); assert.equal(m.all().find(x => x.id === a.id).versions[0].text, 'Main sport: Lacrosse');
  m.remove(a.id); assert.ok(!m.text('personal').includes('Golf')); m.restore(a.id); assert.ok(m.text('personal').includes('Golf'));
  m.saveLines('personal', m.text('personal').replace('Main sport: Golf', 'Main sport: Tennis')); assert.equal(m.all().find(x => x.id === a.id).text, 'Main sport: Tennis');
});
const act = (w, level, o = {}) => w.actions.add({ id: 'do_it', title: 'Do it', about: 'x', scope: 'golem', level, input: s.obj({ n: s.num() }), run: i => ({ got: i.n }), ...o });
test('permissions: levels decide, pause blocks, level 4 always asks, outside content forces a question', async () => {
  const w = world(); act(w, 3); const a = w.actions.get('do_it');
  assert.equal(w.permissions.decide(a, { actor: 'chat' }).verdict, 'ask'); w.permissions.setLevel('golem', 3);
  assert.equal(w.permissions.decide(a, { actor: 'chat' }).verdict, 'allow'); assert.equal(w.permissions.decide(a, { actor: 'chat', tainted: true }).verdict, 'ask');
  assert.equal(w.permissions.decide(a, { actor: 'automation', levels: { golem: 1 } }).verdict, 'ask'); assert.equal(w.permissions.decide({ ...a, level: 4 }, { actor: 'chat' }).verdict, 'ask');
  assert.equal(w.permissions.decide({ ...a, scope: 'computer', level: 1 }, { actor: 'automation' }).verdict, 'deny');
  w.permissions.setPaused(true); assert.equal(w.permissions.decide(a, { actor: 'chat' }).verdict, 'deny'); assert.throws(() => w.permissions.setLevel('mail', 4));
});
test('approvals: run once, only for the exact input, denied and expired never run', async () => {
  let t = 1e12, ran = 0; const w = world({ now: () => t }); act(w, 4, { run: () => { ran++; return {}; } });
  let row; const go = ctx => w.actions.execute('do_it', { n: 1 }, { actor: 'chat', onApproval: r => { row = r; }, ...ctx });
  const p = go(); await new Promise(r => setImmediate(r)); assert.equal(ran, 0); w.permissions.answer(row.id, true); assert.equal((await p).status, 'done'); assert.equal(ran, 1);
  await assert.rejects(w.actions.runApproved(w.permissions.saved().find(a => a.id === row.id)), /does not match/);
  const q = go(); await new Promise(r => setImmediate(r)); w.permissions.answer(row.id, false); assert.equal((await q).status, 'denied'); assert.equal(ran, 1);
  const d = await go({ defer: true }); assert.equal(d.status, 'waiting'); w.permissions.answer(d.approvalId, true);
  await assert.rejects(w.actions.runApproved({ ...w.permissions.saved().find(a => a.id === d.approvalId), input: { n: 2 } }), /does not match/); assert.equal(ran, 1);
  const e = await go({ defer: true }); t += 16 * 60e3; assert.throws(() => w.permissions.answer(e.approvalId, true), /expired/); assert.equal(ran, 1);
  assert.ok(w.audit.list().some(x => x.outcome === 'denied'));
});
test('actions reject unknown names and bad input', async () => {
  const w = world(); act(w, 1); await assert.rejects(w.actions.execute('nope', {}), /no action/); await assert.rejects(w.actions.execute('do_it', { n: 'x' }), ValidationError); await assert.rejects(w.actions.execute('do_it', { n: 1, cmd: 'rm' }), ValidationError);
});
test('ipc: only the shell page may call, errors are cleaned', async () => {
  const h = {}, ipc = new Ipc({ handle: (c, f) => { h[c] = f; } }); ipc.on('a', s.obj({ x: s.str() }), v => { if (v.x === 'boom') throw new Error('key ' + FAKE_KEY); return v.x; });
  const ok = { senderFrame: { url: 'golem://app/shell/index.html#x', parent: null } };
  assert.deepEqual(await h.a(ok, { x: 'hi' }), { ok: true, value: 'hi' }); assert.equal((await h.a(ok, { x: 1 })).ok, false); assert.ok(!(await h.a(ok, { x: 'boom' })).error.includes(FAKE_KEY));
  for (const url of ['https://evil.test/shell/index.html', 'golem://app/legacy/index.html', 'file:///x']) assert.equal(trustedSender({ senderFrame: { url, parent: null } }), false);
  assert.equal(trustedSender({ senderFrame: { url: ok.senderFrame.url, parent: {} } }), false); await assert.rejects(h.a({ senderFrame: null }, {}), /unknown sender/);
});
test('store: killed while Windows held the old file: the finished newer copy counts, a cut-off or older one does not', () => {
  const fs = require('node:fs'), path = require('node:path'), { Store } = require('../../src/main/core/store.cjs'), dir = tmp(), key = Buffer.alloc(32, 7), at = n => path.join(dir, 'data', n), make = () => new Store({ dir, key });
  let s = make(); s.set('app', { n: 1 }); s.flush(); const real = fs.renameSync; s.set('app', { n: 2 }); fs.renameSync = () => { throw Object.assign(new Error('held'), { code: 'EBUSY' }); }; try { s.flush(); } finally { fs.renameSync = real; clearTimeout(s.timer); } assert.ok(fs.existsSync(at('app.gdb.tmp')) && fs.existsSync(at('app.gdb')));
  const cut = fs.readFileSync(at('app.gdb.tmp')), old = fs.readFileSync(at('app.gdb')); s = make(); assert.equal(s.get('app').n, 2, 'nothing is lost'); s.flush(); assert.equal(fs.existsSync(at('app.gdb.tmp')), false); assert.equal(make().get('app').n, 2);
  fs.writeFileSync(at('app.gdb.tmp'), cut.subarray(0, cut.length - 9)); assert.equal(make().get('app').n, 2, 'a copy that was cut off is left alone'); assert.ok(!fs.readdirSync(path.join(dir, 'data')).some(f => f.includes('damaged'))); fs.writeFileSync(at('app.gdb.tmp'), old); assert.equal(make().get('app').n, 2, 'an older copy never wins');
});
test('only data from the first seconds is put aside without asking', () => {
  const { onlyFirstSeconds, putAside } = require('../../src/main/core/aside.cjs'), fs = require('node:fs'), path = require('node:path'), dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'golem-aside-')), t = Date.now() / 1000;
  assert.equal(onlyFirstSeconds(dir), false); fs.mkdirSync(path.join(dir, 'data')); const f = path.join(dir, 'data', 'a.gdb'); fs.writeFileSync(f, 'x'); fs.writeFileSync(path.join(dir, 'keyring.json'), JSON.stringify({ created: new Date().toISOString() }));
  assert.equal(onlyFirstSeconds(dir), true); fs.utimesSync(f, t + 60, t + 60); assert.equal(onlyFirstSeconds(dir), false, 'used for longer: ask');
  const to = putAside(dir); assert.ok(fs.existsSync(path.join(to, 'data', 'a.gdb'))); assert.ok(!fs.existsSync(path.join(dir, 'keyring.json')));
});
