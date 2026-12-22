'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), { EventEmitter } = require('node:events');
const { world, diskHas } = require('./helpers.cjs'), { fakeGitHub } = require('../fake-github.cjs'), { Updates, newer } = require('../../src/main/updates/updates.cjs');
const KEY = 'github_pat_' + 'a1B2'.repeat(12), FILE = Buffer.alloc(300000, 'golem');
async function build(t, o = {}) {
  const w = world(), hub = await fakeGitHub({ version: '3.1.0', file: FILE, ...o }), ran = []; t.after(() => hub.close());
  const run = (file, args) => { ran.push({ file, args }); const p = new EventEmitter(); p.unref = () => {}; setImmediate(() => p.emit(o.blocked ? 'error' : 'spawn', new Error('no'))); return p; };
  return { ...w, hub, ran, up: new Updates({ version: '3.0.9', feed: hub.url, dir: w.dir, vault: w.vault, store: w.store, audit: w.audit, run }) };
}
test('versions are compared as numbers', () => { assert.ok(newer('v3.0.10', '3.0.9')); assert.ok(!newer('3.0.9', '3.0.9')); assert.ok(!newer('2.9.9', '3.0.0')); assert.ok(!newer('v4.0.0-beta', '3.0.0')); assert.ok(!newer('../4.0.0', '3.0.0')); });
test('finds, downloads, checks and starts an update, and only after a yes', async t => {
  const b = await build(t, { key: KEY }); let v = await b.up.check(); assert.equal(v.status, 'key'); assert.match(v.error, /private/);
  assert.throws(() => b.up.setKey('ghp_' + 'a'.repeat(36)), /all your repositories/); assert.throws(() => b.up.setKey('hello'), /github_pat_/); b.up.setKey(KEY); assert.ok(!diskHas(b.dir, KEY)); assert.ok(!JSON.stringify(b.up.view()).includes(KEY));
  const seen = []; b.up.listeners.add(x => seen.push(x.status)); v = await b.up.check(); assert.equal(v.status, 'ready'); assert.equal(v.version, '3.1.0'); assert.match(v.notes, /Better/); assert.ok(seen.includes('downloading')); assert.equal(b.ran.length, 0, 'nothing runs by itself');
  assert.equal(b.hub.seen.auth.at(-1), 'Bearer ' + KEY); assert.deepEqual(b.hub.seen.fileAuth, [''], 'the key stays with GitHub'); await b.up.check(); assert.equal(b.hub.seen.downloads, 1, 'downloaded once');
  await b.up.install(); assert.deepEqual(b.ran[0].args, ['/S', '/currentuser', '--updated', '--force-run']); assert.ok(fs.readFileSync(b.ran[0].file).equals(FILE)); assert.equal(path.basename(b.ran[0].file), 'Golem-Setup-3.1.0.exe');
});
test('a wrong, cut off or changed file is never started', async t => {
  const b = await build(t); b.hub.opts.bend = true; let v = await b.up.check(); assert.equal(v.status, 'error'); assert.match(v.error, /did not match/); assert.deepEqual(fs.readdirSync(b.up.dir), []); await assert.rejects(b.up.install(), /no update/);
  b.hub.opts.bend = false; b.hub.opts.cut = true; v = await b.up.check(); assert.equal(v.status, 'error'); assert.match(v.error, /cut off/); b.hub.opts.cut = false; v = await b.up.check(); assert.equal(v.status, 'ready');
  fs.appendFileSync(b.up.ready.file, 'x'); await assert.rejects(b.up.install(), /changed after/); assert.equal(b.ran.length, 0); assert.equal((await b.up.check()).status, 'ready', 'and it can be fetched again');
});
test('no news, a refused key, no internet and a blocked start are all explained', async t => {
  const b = await build(t, { key: KEY, blocked: true }); b.up.setKey(KEY + 'z'); assert.match((await b.up.check()).error, /new one/); b.up.setKey(KEY); await b.up.check(); await assert.rejects(b.up.install(), /Windows did not let/); assert.equal(b.up.view().status, 'ready');
  b.up.version = '3.1.0'; b.up.ready = null; assert.equal((await b.up.check()).status, 'current'); assert.deepEqual(fs.readdirSync(b.up.dir), [], 'old installers are cleaned up'); b.hub.close(); const v = await b.up.check(); assert.equal(v.status, 'error'); assert.match(v.error, /internet/);
});
