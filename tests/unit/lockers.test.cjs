'use strict';
// The lockers: only the owner changes them, they really stop an agent, and they never give more than Golem allows.
const test = require('node:test'), assert = require('node:assert/strict'), { protector, tmp } = require('./helpers.cjs'), { createCore } = require('../../src/main/core/core.cjs'), { register } = require('../../src/main/channels.cjs');
function build(turn = () => ({ text: 'ok' }), dir = tmp()) {
  process.env.GOLEM_TEST_GOOGLE = ''; process.env.GOLEM_TEST_FAST = '1'; const core = createCore({ dir, protector: protector() }), map = new Map(), talks = []; core.ui = { send() {}, openLink() {} };
  const ipc = { on: (c, sch, fn) => map.set(c, async i => fn(sch.check(i))) }; register(ipc, core, core.ui); require('../../src/main/features.cjs').install({ core, ipc, ui: core.ui, app: null, getWindow: () => null }); core.ai.ready = () => true;
  core.ai.chat = async (talk, o) => { talks.push({ system: talk[0].content, tools: (o.tools || []).map(t => t.name) }); return { text: '', toolCalls: [], ...await turn(talk) }; };
  return { core, talks, dir, map, call: async (c, i) => map.get(c)(i), async say(v) { const r = core.chats.send(v); await r.done; return core.chats.get(r.chat.id); } };
}
const use = (name, args) => ({ toolCalls: [{ id: 'x' + Math.random(), name, args }] }), go = (w, who, tool, input, extra = {}) => w.core.actions.execute(tool, input, { actor: 'chat', who, ...extra }), task = { title: 'Buy tape', date: '2026-12-30' };

test('everything that was there before starts with exactly what it had', async () => {
  const w = build(); for (const a of await w.call('lockers:list')) { if (w.core.lockers.who(a.id).staff) continue; const d = await w.call('lockers:get', { who: a.id }); assert.equal(d.off, false); assert.ok(d.areas.every(x => x.level === 4), a.id); assert.ok(d.tools.every(t => t.on), a.id); for (const x of w.core.actions.map.values()) if (!x.only) assert.equal(w.core.lockers.blocks(a.id, x), '', a.id + ' ' + x.id); }
  await w.say({ text: 'hi' }); const free = w.talks.at(-1).tools; assert.deepEqual(free, w.core.actions.tools('chat').filter(t => w.core.team.allows({ agent: '' }, '')(t.name)).map(t => t.name).concat(free.filter(n => !w.core.actions.map.has(n)), free.includes('use_skill') ? ['use_skill'] : []));
});
test('a locker stops the agent in the permission code, also when it asks for the tool anyway, and stops nobody else', async () => {
  const w = build(talk => talk.at(-1).role === 'tool' ? { text: talk.at(-1).content } : use('add_task', task)); const act = w.core.actions.map.get('add_task'); w.core.permissions.setLevel(act.scope, 3);
  assert.equal((await go(w, 'planner', 'add_task', task)).status, 'done'); await w.call('lockers:change', { who: 'planner', area: act.scope, level: 1 }); const no = await go(w, 'planner', 'add_task', task); assert.notEqual(no.status, 'done'); assert.match(JSON.stringify(no), /locker of Planner/); assert.equal((await go(w, 'writer', 'add_task', task)).status, 'done');
  const before = w.core.records.list('tasks').length, c = await w.say({ text: 'add it', to: 'planner' }); assert.ok(!w.talks.at(-1).tools.includes('add_task'), 'it does not see the tool'); assert.equal(w.core.records.list('tasks').length, before); assert.match(JSON.stringify(c.messages), /may not use that tool/);
  assert.ok((await w.call('lockers:get', { who: 'planner' })).last.some(x => x.outcome === 'blocked')); await w.call('lockers:change', { who: 'planner', area: act.scope, level: 4 }); await w.call('lockers:change', { who: 'planner', tool: 'add_task', allow: false }); assert.match(JSON.stringify(await go(w, 'planner', 'add_task', task)), /does not allow this tool/);
});
test('a locker never gives more than the main permissions', async () => {
  const w = build(), act = w.core.actions.map.get('add_task'); w.core.permissions.setLevel(act.scope, 0); await w.call('lockers:change', { who: 'planner', area: act.scope, level: 4 }); assert.notEqual(w.core.permissions.decide(act, { actor: 'chat', who: 'planner' }).verdict, 'allow');
  await assert.rejects(w.call('lockers:change', { who: 'planner', area: act.scope, level: 5 })); await assert.rejects(w.call('lockers:change', { who: 'planner', area: 'nonsense', level: 1 })); const risky = [...w.core.actions.map.values()].find(a => a.level === 4); assert.equal(w.core.permissions.decide(risky, { actor: 'chat', who: 'planner' }).verdict, 'ask');
});
test('no agent has a way to change a locker', () => {
  const w = build(); for (const a of w.core.actions.map.values()) assert.doesNotMatch(a.id + ' ' + a.title, /locker/i); for (const f of ['../../src/main/core/actions.cjs', '../../src/main/ai/chats.cjs', '../../src/main/agents/team.cjs', '../../src/main/phone/phone.cjs']) assert.doesNotMatch(require('node:fs').readFileSync(require('node:path').join(__dirname, f), 'utf8'), /lockers\??\.(change|undo|instruct|put)|'lockers:/);
});
test('switched off: it does not answer, gets no work, and the rest goes on', async () => {
  const w = build(); await w.call('lockers:change', { who: 'writer', off: true }); await assert.rejects(w.say({ text: 'hi', to: 'writer' }), /switched off/); await w.say({ text: 'hi' }); assert.match(w.core.permissions.decide(w.core.actions.map.get('add_task'), { actor: 'chat', who: 'writer' }).reason, /switched off/);
  let seen = ''; w.core.ai.json = async t => { seen = t[0].content; return { tasks: [{ title: 'A', agent: 'planner', brief: 'b' }] }; }; await w.call('team:start', { title: 'T', goal: 'Do something' }); while (w.core.team.running.size) await new Promise(r => setTimeout(r, 5)); assert.doesNotMatch(seen.split('The team:')[1], /- writer:/);
  await w.call('lockers:change', { who: 'orchestrator', off: true }); await assert.rejects(w.call('team:start', { title: 'T', goal: 'Do it again' }), /Orchestrator is switched off/); await assert.rejects(w.call('lockers:change', { who: 'golem', off: true }), /cannot be switched off/);
});
test('extra instructions, memory and notifications count, and every change is logged and can be undone', async () => {
  const w = build(); w.core.memory.add?.({ text: 'The owner likes mangos', source: 'owner' }); await w.call('lockers:change', { who: 'writer', extra: 'Always rhyme' }); await w.say({ text: 'mangos', to: 'writer' }); assert.match(w.talks.at(-1).system, /Always rhyme/); await w.say({ text: 'mangos', to: 'planner' }); assert.doesNotMatch(w.talks.at(-1).system, /Always rhyme/);
  await w.call('lockers:change', { who: 'writer', memory: false }); await w.say({ text: 'mangos', to: 'writer' }); assert.ok(!w.talks.at(-1).tools.includes('search_memory')); await w.call('lockers:change', { who: 'orchestrator', quiet: true }); assert.equal(w.core.lockers.get('orchestrator').quiet, true);
  let d = await w.call('lockers:get', { who: 'writer' }); assert.equal(d.past.length, 2); assert.ok(w.core.store.get('audit', []).filter(x => x.action === 'Locker changed').length >= 3); d = await w.call('lockers:undo', { who: 'writer', id: d.past[1].id }); assert.equal(d.extra, ''); assert.equal(d.memory, false); await assert.rejects(w.call('lockers:undo', { who: 'writer', id: d.past[2].id }), /no longer be undone/);
  w.core.store.flush(); assert.equal(build(undefined, w.dir).core.lockers.get('writer').memory, false, 'also after a restart');
});
test('what cannot be changed says why, and a locker shows no key', async () => {
  const w = build(); await assert.rejects(w.call('lockers:instruct', { who: 'writer', text: 'x' }), /built-in agent/); assert.match(w.core.lockers.locked('hermes').extra, /Hermes/); w.core.ai.setKey('gemini', 'AIza' + 'k'.repeat(35)); for (const a of await w.call('lockers:list')) assert.ok(!JSON.stringify(await w.call('lockers:get', { who: a.id })).includes('kkkkkkkk'));
  const a = await w.call('team:save-agent', { name: 'Chef', role: 'Cooks', instructions: 'Cook well' }).catch(() => null), own = w.core.team.own()[0]; if (own) { await w.call('lockers:instruct', { who: own.id, text: 'Cook better' }); const d = await w.call('lockers:get', { who: own.id }); assert.equal(d.instructions, 'Cook better'); assert.equal((await w.call('lockers:undo', { who: own.id, id: d.past[0].id })).instructions, 'Cook well'); } else assert.fail('no own agent ' + a);
});
