'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path');
const { world } = require('./helpers.cjs'), { Helper } = require('../../src/main/computer/helper.cjs'), { ComputerSession } = require('../../src/main/computer/session.cjs'), { STEPS, weigh } = require('../../src/main/computer/steps.cjs');
// replies: list of answers; a function gets (prompt text) and returns one
function build(replies) {
  const w = world(), helper = new Helper({ file: process.execPath, args: [path.join(__dirname, '../fake-helper.cjs')] }), seen = [];
  const ai = { from() { return this; }, ready: () => true, json: async (msgs, o) => { seen.push(msgs); o.signal?.throwIfAborted(); const r = replies.shift(), text = msgs.at(-1).content; if (!r) throw new Error('No reply left'); const v = typeof r === 'function' ? await r(text, o) : r; return v; } };
  const pc = new ComputerSession({ helper, ai, actions: w.actions, permissions: w.permissions, audit: w.audit, store: w.store, prefs: { get: () => ({}) }, now: (t => () => ++t)(1e12) }); pc.setConfig({ speed: 'fast' });
  return { ...w, pc, helper, seen, peek: () => helper.call('peek'), until: async (f, ms = 6000) => { const end = Date.now() + ms; while (!await f()) { if (Date.now() > end) throw new Error('Waited too long, state ' + pc.s?.state + '\n' + pc.s?.log.map(l => l.status + ' ' + l.text + ' ' + l.detail).join('\n')); await new Promise(r => setTimeout(r, 10)); } } };
}
const plan = (...steps) => ({ understood: 'ok', steps }), ref = (text, name) => new RegExp(`(e\\d+_\\d+) \\w+ "${name}"`).exec(text)[1];
const allow = (b, yes) => { const a = b.permissions.pending()[0]; b.permissions.answer(a.id, yes); return a; };

test('a whole task: plan, approve, act, check, done', async t => {
  const b = build([plan('Write hello'), x => ({ plan_step: 1, seen: 's', do: 'type', args: { ref: ref(x, 'Text editor'), text: 'hello' } }), { plan_step: 1, do: 'done', args: { summary: 'Wrote hello', evidence: 'text' } }, x => ({ reached: /= "hello"/.test(x), evidence: 'The editor says hello' })]); t.after(() => b.pc.dispose());
  await assert.rejects(b.pc.tell('x'), /Start a session/); await b.pc.start(); await b.pc.tell('Write hello'); assert.equal(b.pc.s.state, 'approve'); assert.equal((await b.peek()).note, '', 'nothing happens before the plan is approved');
  await b.pc.go(); assert.equal((await b.peek()).note, 'hello'); assert.equal(b.pc.s.result.ok, true); assert.equal(b.pc.s.state, 'idle'); assert.equal(b.permissions.pending().length, 0);
  assert.ok(b.audit.list({}).some(r => r.action === 'Type on this PC' && r.why === 'You approved this plan')); b.pc.end(); assert.equal(b.pc.s.image, ''); assert.ok(!JSON.stringify(b.store.get('computer')).includes('base64'));
});
test('sending always asks, and no means no', async t => {
  const click = x => ({ do: 'click', args: { ref: ref(x, 'Send'), target: 'the picture of a cat' } }); // the label Windows reports wins over what the model says
  const b = build([plan('Send it'), { do: 'open_app', args: { name: 'Mail' } }, click, click, { do: 'give_up', args: { reason: 'no' } }]); t.after(() => b.pc.dispose());
  await b.pc.start(); await b.pc.tell('Send the mail'); const run = b.pc.go(); await b.until(() => b.permissions.pending().length); assert.equal(b.pc.s.state, 'waiting'); assert.equal((await b.peek()).sent, 0); assert.match(allow(b, false).reason, /send/);
  await b.until(() => b.permissions.pending().length); assert.equal((await b.peek()).sent, 0); allow(b, true); await run; assert.equal((await b.peek()).sent, 1); assert.equal(b.pc.s.result.ok, false);
});
test('a claim of done is not believed without proof', async t => {
  const done = { do: 'done', args: { summary: 'Finished', evidence: 'trust me' } }, no = { reached: false, evidence: 'The editor is empty' }, b = build([plan('a'), done, no, done, no, done, no, done, no]); t.after(() => b.pc.dispose());
  await b.pc.start(); await b.pc.tell('Write hello'); await b.pc.go(); assert.equal(b.pc.s.result.ok, false); assert.match(b.pc.s.result.text, /could not confirm/);
});
test('touching the mouse pauses at once, cancels approvals, and resume looks again', async t => {
  const b = build([plan('a'), { do: 'open_app', args: { name: 'Mail' } }, x => ({ do: 'click', args: { ref: ref(x, 'Send') } }), x => { assert.match(x, /used the PC themselves/); return { do: 'give_up', args: { reason: 'ok' } }; }]); t.after(() => b.pc.dispose());
  await b.pc.start(); await b.pc.tell('go'); const run = b.pc.go(); await b.until(() => b.permissions.pending().length); await b.helper.call('human'); await b.until(() => b.pc.s.state === 'paused'); assert.equal(b.permissions.pending().length, 0); assert.equal((await b.peek()).sent, 0); b.pc.resume(); await run; assert.equal((await b.peek()).sent, 0);
});
test('stop works while the AI is thinking, and saying stop does too', async t => {
  const hang = (_x, o) => new Promise((_, no) => o.signal.addEventListener('abort', () => no(new Error('aborted')))), b = build([plan('a'), hang, plan('b'), hang]); t.after(() => b.pc.dispose()); await b.pc.start();
  await b.pc.tell('go'); let run = b.pc.go(); await b.until(() => b.seen.length === 2); b.pc.stopTask(); await run; assert.equal(b.pc.s.state, 'idle'); await b.pc.tell('again'); run = b.pc.go(); await b.until(() => b.seen.length === 4); await b.pc.tell('Stop!'); await run; assert.equal(b.pc.s.state, 'idle'); assert.equal(b.pc.grant, false);
});
test('new directions while it works reach the next step', async t => {
  let let_go; const b = build([plan('a'), () => new Promise(r => { let_go = () => r({ do: 'keys', args: { keys: 'ctrl+b' } }); }), x => { assert.match(x, /The owner now says: use blue/); return { do: 'give_up', args: { reason: 'ok' } }; }]); t.after(() => b.pc.dispose());
  await b.pc.start(); await b.pc.tell('go'); const run = b.pc.go(); await b.until(() => let_go); await b.pc.tell('use blue'); let_go(); await run; assert.ok(!(await b.peek()).calls.includes('keys'), 'the outdated step was dropped');
});
test('passwords are left to the owner', async t => {
  const b = build([plan('a'), { do: 'open_app', args: { name: 'Mail' } }, x => { assert.match(x, /password field, do not use/); return { do: 'type', args: { ref: ref(x, 'Password'), text: 'guess' } }; }, { do: 'give_up', args: { reason: 'ok' } }]); t.after(() => b.pc.dispose());
  await b.pc.start(); await b.pc.tell('sign in'); const run = b.pc.go(); await b.until(() => b.pc.s.state === 'question'); assert.match(b.pc.s.asking.text, /yourself/); await b.pc.tell('ok'); await run; assert.ok(!(await b.peek()).calls.includes('type'));
});
test('unclear goals lead to a question first; refusals are shown', async t => {
  const b = build([{ understood: 'x', steps: ['a'], question: 'Which Sam?' }, x => { assert.match(x, /Which Sam\? The tall one/); return plan('b'); }, { understood: '', steps: [], refuse: 'That is a graded quiz.' }]); t.after(() => b.pc.dispose());
  await b.pc.start(); await b.pc.tell('Message Sam'); assert.equal(b.pc.s.state, 'clarify'); assert.throws(() => b.pc.go()); await b.pc.answerPlan('The tall one'); assert.equal(b.pc.s.state, 'approve'); b.pc.set('idle'); await b.pc.tell('Do my quiz'); assert.equal(b.pc.s.state, 'idle'); assert.match(b.pc.s.result.text, /graded/);
});
test('asking before every step, limits, and a helper that dies', async t => {
  const b = build([plan('a'), { do: 'keys', args: { keys: 'ctrl+b' } }, ...Array(9).fill({ do: 'wait', args: { seconds: 0.5 } })]); t.after(() => b.pc.dispose()); b.pc.setConfig({ asks: 'step', maxSteps: 5 });
  await b.pc.start(); await b.pc.tell('go'); const run = b.pc.go(); await b.until(() => b.permissions.pending().length); allow(b, true); await b.until(() => b.pc.s.state === 'idle'); await run; assert.match(b.pc.s.result.text, /5 steps/);
  b.helper.proc.kill(); await b.until(() => b.pc.s.state === 'ended'); await b.pc.start(); assert.equal(b.pc.s.state, 'idle');
});
test('steps only accept what is on the list', () => {
  assert.equal(Object.keys(STEPS).some(k => /run|shell|exec|command|script/.test(k)), false); for (const k of ['win+r', 'meta+l', 'ctrl+alt+delete+x', 'f13', 'ctrl++']) assert.throws(() => STEPS.keys.check({ keys: k }), undefined, k); STEPS.keys.check({ keys: 'ctrl+shift+t' });
  for (const url of ['http://a.com', 'file:///c:/x', 'https://a@b.com', 'javascript:1']) assert.throws(() => STEPS.open_url.check({ url })); assert.throws(() => STEPS.click.check({ ref: 'e1_1', extra: 1 }));
  const lvl = (k, a, o) => weigh(k, a, o).level; for (const name of ['Send', 'Place your order', 'Turn in', 'Delete chat', 'Log out', 'Pay now', 'I agree']) assert.equal(lvl('click', { ref: 'a' }, { control: { name } }), 4, name); assert.equal(lvl('click', { ref: 'a' }, { control: { name: 'Bold' } }), 3); assert.equal(lvl('click', { x: 1, y: 1 }, {}), 4, 'unknown buttons ask');
  assert.equal(lvl('type', { text: 'hi', enter: true }, { front: { app: 'Discord', title: '' } }), 4); assert.equal(lvl('keys', { keys: 'enter' }, { front: { app: 'chrome', title: 'Inbox - Gmail' } }), 4); assert.equal(lvl('keys', { keys: 'enter' }, { front: { app: 'notepad', title: 'x' } }), 3);
});
test('no session means no control, and the level cannot be raised past reversible', async () => {
  const b = build([]); assert.throws(() => b.permissions.setLevel('computer', 4)); const r = await b.actions.execute('computer_scroll', { amount: 1 }, { actor: 'chat' , defer: true}); assert.equal(r.status, 'waiting'); assert.equal((await b.actions.execute('computer_scroll', { amount: 1 }, { actor: 'automation' })).status, 'blocked'); assert.ok(!b.actions.tools('chat').some(x => x.name.startsWith('computer_')));
});
test('the helper can be asked for again while it is starting or closing', async t => {
  const h = new Helper({ file: process.execPath, args: [path.join(__dirname, '../fake-helper.cjs')] }); t.after(() => h.stop()); let gone = 0; h.on('gone', () => gone++);
  const [a, b] = await Promise.all([h.start(), h.start()]); assert.equal(a.speech, true); assert.equal(b, a, 'both wait for the same start');
  h.stop(); assert.equal((await h.use(() => h.call('screens'))).length, 1, 'a closing helper is never reused'); assert.equal(h.proc, null, 'closed when nothing needs it');
  let on = false; h.keep = () => on; await Promise.all([h.use(async () => { await h.call('screens'); on = true; }), h.use(() => h.call('screens'))]); assert.equal((await h.call('screens')).length, 1, 'one user finishing does not close it for another'); assert.equal(gone, 0);
});
