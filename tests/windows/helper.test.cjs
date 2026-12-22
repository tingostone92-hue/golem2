'use strict';
// Runs on real Windows: the real helper against real Notepad.
const test = require('node:test'), assert = require('node:assert/strict'), { spawn, execFileSync } = require('node:child_process'), path = require('node:path');
const { Helper } = require('../../src/main/computer/helper.cjs');
const EXE = path.join(__dirname, '../../helper/bin/GolemControl.exe'), h = new Helper({ file: EXE, args: [] }), wait = ms => new Promise(r => setTimeout(r, ms)); let took = 0;
h.on('input', () => { took++; });
const until = async (f, info) => { for (let i = 0; i < 40; i++) { const v = await f(); if (v) return v; await wait(250); } throw new Error('Waited too long: ' + JSON.stringify(await info?.())); };
const seen = async () => (await h.call('windows')).map(x => `${x.app}|${x.title}|${x.focused}`);
const front = async () => (await h.call('windows')).find(w => w.focused);
test('GolemControl on Windows', { timeout: 120000 }, async t => {
  await t.test('starts and sees the display', async () => { const i = await h.start(); assert.equal(i.version, '3.0.0'); console.log('speech recognition available:', i.speech); const s = await h.call('screens'); assert.ok(s.length >= 1 && s[0].w >= 640); console.log(JSON.stringify(s)); });
  await t.test('opens Notepad from the fixed list, reads it, types, and the text is really there', async () => {
    const apps = await h.call('apps'); assert.ok(apps.includes('Notepad')); assert.ok(!apps.some(a => /powershell|command prompt|registry/i.test(a)), apps.join()); await h.call('open_app', { name: 'Notepad' });
    const w = await until(async () => (await h.call('windows')).find(x => /^notepad$/i.test(x.app))); await h.call('focus', { window: w.id }); await h.call('watch', { on: true });
    const v = await until(async () => { const x = await h.call('look', { maxWidth: 1000 }); return x.elements.some(e => ['Edit', 'Document'].includes(e.role)) && x; }); assert.ok(v.image.length > 5000, 'a real picture'); assert.ok(Buffer.from(v.image, 'base64').subarray(0, 2).equals(Buffer.from([0xff, 0xd8]))); console.log(v.elements.slice(0, 15).map(e => e.role + ' ' + e.name).join(' | '));
    const box = v.elements.find(e => ['Edit', 'Document'].includes(e.role)); await h.call('press', { ref: box.ref, ms: 60 }); await h.call('type', { text: 'Hello from Golem é ✓\nLine 2', ms: 2 });
    const after = await until(async () => { const x = await h.call('look', { image: false }), e = x.elements.find(q => ['Edit', 'Document'].includes(q.role)); return e && /Hello from Golem é ✓/.test(e.value + e.name) && x; }, async () => [await seen(), (await h.call('look', { image: false })).elements.slice(0, 3)]); assert.ok(after); await h.call('keys', { keys: 'ctrl+a' }); await h.call('keys', { keys: 'delete' });
    const e2 = await h.call('look', { image: false }); assert.ok(!JSON.stringify(e2.elements).includes('Hello from Golem é'), 'keys work too'); assert.equal(took, 0, 'its own input is never mistaken for the owner');
    await assert.rejects(h.call('press', { ref: box.ref }), /older view/); await assert.rejects(h.call('click', { x: 99999, y: 5 }), /outside/);
  });
  await t.test('stop beats a running action', async () => { const typing = h.call('type', { text: 'x'.repeat(2000), ms: 10 }); await wait(200); const at = Date.now(); await h.call('halt'); await assert.rejects(typing, /Stopped/); assert.ok(Date.now() - at < 1000); await h.call('ready'); await h.call('keys', { keys: 'ctrl+a' }); await h.call('keys', { keys: 'delete' }); });
  await t.test('refuses command lines, odd links, the Windows key and unknown commands', async () => {
    spawn('cmd.exe', ['/c', 'start', 'golemtest', 'cmd.exe', '/k'], { stdio: 'ignore' });
    let con = null; try { const w = await until(async () => (await h.call('windows')).find(x => /^(cmd|conhost|WindowsTerminal|OpenConsole)$/i.test(x.app)), seen); con = w; assert.equal(w.blocked, true); assert.equal(w.title, '(hidden)'); await assert.rejects(h.call('focus', { window: w.id }), /does not control/); if ((await front())?.id === w.id) await assert.rejects(h.call('type', { text: 'dir' }), /does not control/); }
    finally { if (con) try { execFileSync('taskkill', ['/fi', 'WINDOWTITLE eq golemtest*', '/t', '/f'], { stdio: 'ignore' }); } catch { /* already gone */ } }
    for (const url of ['http://example.com', 'file:///c:/windows/system32/cmd.exe', 'ms-settings:', 'https://a:b@example.com']) await assert.rejects(h.call('open_url', { url }), /https/); await assert.rejects(h.call('open_app', { name: 'C:\\Windows\\System32\\cmd.exe' }), /no app/); await assert.rejects(h.call('run', { command: 'cmd' }), /Unknown/);
    const n = (await h.call('windows')).find(x => /^notepad$/i.test(x.app)); await h.call('focus', { window: n.id }); await assert.rejects(h.call('keys', { keys: 'win+r' }), /cannot press/); await h.call('block', { apps: ['notepad', 'Notepad'] }); await assert.rejects(h.call('type', { text: 'x' }), /does not control/); await h.call('block', { apps: [] });
  });
  await t.test('leaves when Golem closes', async () => { const p = h.proc, gone = new Promise(r => p.once('exit', r)); h.stop(); await gone; try { execFileSync('taskkill', ['/im', 'notepad.exe', '/f']); } catch { /* fine */ } });
});
