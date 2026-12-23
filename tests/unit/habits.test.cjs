'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), { protector, tmp } = require('./helpers.cjs'), { createCore } = require('../../src/main/core/core.cjs'), { fakeSupermemory } = require('../fake-supermemory.cjs'), { zip } = require('../fake-library.cjs');
const { Habits, load, VERSION } = require('../../src/main/habits/habits.cjs'), { readPackage } = require('../../src/main/plugins/package.cjs'), { redact } = require('../../src/main/core/redact.cjs'), { looksLikeSteering } = require('../../src/main/ai/policy.cjs');
function build({ dir = tmp(), S } = {}) {
  process.env.GOLEM_TEST_SUPERMEMORY = S?.url || ''; const core = createCore({ dir, protector: protector() }), map = new Map(); core.ui = { send() {}, openLink() {}, save: () => true };
  require('../../src/main/features.cjs').install({ core, ipc: { on: (c, sch, fn) => map.set(c, i => fn(sch.check(i))) }, ui: core.ui, app: null, getWindow: () => null }); core.supermemory.wait = async () => {}; core.chats.context = null; return { core, dir, call: async (c, i) => map.get(c)(i) };
}
const ID = 'golem-habits', texts = S => [...S.docs.values()].filter(d => d.metadata.golem === 'habit');
const hear = (core, seen = []) => { core.ai.chat = async (talk, o) => { seen.push({ system: talk[0].content, last: talk.at(-1).content, tools: (o.tools || []).map(t => t.name) }); return { text: 'ok', toolCalls: [] }; }; return seen; };

test('each release looks through the habits first: VERSION in habits.cjs is not behind package.json', () => {
  const n = v => v.split('.').map(Number).reduce((a, x) => a * 1000 + x, 0), app = require('../../package.json').version; assert.ok(n(VERSION) >= n(app), `Golem is ${app}, but the habits were last looked through for ${VERSION}. See docs/HABITS.md.`);
});
test('the habits themselves: complete, short, findable, and safe to hand to an AI', () => {
  const files = load(), p = readPackage(files); assert.ok(p.skills.length >= 25); assert.deepEqual(p.odd, []); assert.deepEqual(p.left, []); const names = new Set(p.skills.map(s => s.id));
  for (const s of p.skills) {
    const t = files[s.path].t; assert.equal(s.path, `skills/${s.id}/SKILL.md`); assert.match(s.about, /^Use /, s.id); assert.ok(s.about.length <= 200, s.id + ' about'); assert.ok(t.length < 4000, s.id + ' is too long'); assert.match(t, /\nwords: "/, s.id); assert.match(s.since, /^\d+\.\d+$/, s.id); assert.equal(redact(t), t, s.id); assert.ok(!looksLikeSteering(t), s.id); assert.ok(!/\$ARGUMENTS|\$\d|\$\{/.test(t), s.id);
    for (const [, x] of t.matchAll(/\(skill: ([a-z-]+)\)/g)) assert.ok(names.has(x), `${s.id} points to ${x}`); for (const [, x] of t.matchAll(/`([a-z]+\.txt)`/g)) assert.ok(files[`skills/${s.id}/${x}`], `${s.id} needs ${x}`);
  }
});
test('they come with Golem, a new version replaces the old one, and the owner\'s choices stay', async () => {
  const { core, call } = build(), row = core.packs.row(ID); assert.equal(row.on, true); assert.equal(row.outside, false); assert.ok(core.audit.list({}).some(a => a.actor === 'golem' && /installed/.test(a.action)));
  const files = load(); files['skills/think-first/SKILL.md'] = { t: files['skills/think-first/SKILL.md'].t + '\nA new line.' }; files['skills/brand-new/SKILL.md'] = { t: '---\nname: brand-new\ndescription: "Use it."\nwords: "zebra"\n---\nNew.' }; delete files['skills/make-it-fast/SKILL.md']; core.packs.turn(ID, false);
  const next = new Habits(core, files); assert.equal(next.refresh(), true); assert.equal(next.refresh(), false, 'once'); assert.equal(core.packs.row(ID).on, false, 'stays off'); core.packs.turn(ID, true); assert.match(core.packs.text(ID, 'think-first').text, /A new line/); const ids = core.packs.get(ID).skills.map(s => s.id); assert.ok(ids.includes('brand-new') && !ids.includes('make-it-fast')); assert.deepEqual(next.fit('a zebra').map(s => s.id), ['brand-new']);
  await call('packs:remove', { id: ID }); assert.equal(core.habits.refresh(), false); assert.equal(core.habits.row(), null, 'removed stays removed after an update'); assert.equal(core.habits.forChat('fix this bug'), null); assert.equal((await call('habits:get')).id, ''); assert.equal(await call('habits:back'), ID); assert.equal((await call('habits:get')).on, true);
});
test('the pack that was uploaded by hand steps aside once, and can be switched on again', async () => {
  const { core, call } = build(); await call('packs:remove', { id: ID }); core.store.delete('habits'); const seen = await call('packs:open', { name: 'better-agents.zip', data: zip({ '.claude-plugin/plugin.json': '{"name":"better-agents"}', 'skills/think-first/SKILL.md': '---\nname: think-first\ndescription: x\n---\nOld.' }).toString('base64') }), { id } = await call('packs:install', { token: seen.token });
  core.habits.refresh(); assert.equal(core.packs.row(id).on, false); assert.match(core.packs.skill({ name: 'think-first' }).instructions, /Find the real goal/); core.packs.turn(id, true); core.store.set('habits', { hash: 'older' }); core.habits.refresh(); assert.equal(core.packs.row(id).on, true, 'only the first time');
});
test('the habit that fits goes along, for Golem and for every agent, and nothing needs an extra yes because of it', async () => {
  const { core } = build(), seen = hear(core), fit = t => core.habits.fit(t).map(s => s.id); assert.equal(fit('my website has a bug')[0], 'fix-bugs'); assert.ok(!fit('plan my saturday').includes('plan-a-change'), 'no coding habits without code'); assert.deepEqual(fit('hi there'), []);
  const r = await core.chats.send({ text: 'Fix this bug: the list is empty' }).done; assert.match(seen[0].last, /<habit name="fix-bugs">\nFix bugs/); assert.ok(seen[0].tools.includes('use_skill')); assert.ok(r.used.some(u => u.title === 'Habit: Fix bugs'));
  await core.chats.send({ text: 'hi there' }).done; assert.ok(!seen[1].last.includes('<habit')); assert.match(seen[1].last, /golem-habits:name/); for (const a of core.team.list()) { await core.chats.send({ text: 'Debug this function', agent: a.id }).done; assert.match(seen.at(-1).last, /<habit name="fix-bugs">/, a.id); assert.ok(seen.at(-1).tools.includes('use_skill'), a.id); }
  const s = await core.actions.execute('use_skill', { name: 'golem-habits:write-solid-code', file: 'python.txt' }, { actor: 'chat' }); assert.match(s.result.text, /virtual environment/); assert.ok(!s.result.outsideAuthor);
});
test('Supermemory keeps every habit, finds the right one, and never mixes them up with facts about the owner', async t => {
  const S = await fakeSupermemory(); t.after(() => S.close()); const { core, call } = build({ S }), cloud = core.supermemory, seen = hear(core); core.memory.add('Main sport: lacrosse'); await call('supermemory:key', { key: S.key }); await cloud.sync({ force: true });
  const n = core.habits.skills().length, docs = texts(S); assert.equal(docs.length, n); assert.ok(docs.every(d => d.task === 'superrag'), 'search only'); assert.ok(docs.find(d => /write-solid-code/.test(d.id)).content.includes('virtual environment'), 'with its extra notes'); assert.equal((await call('supermemory:get')).count.habits, n); assert.ok(!S.learned.some(m => /habit/.test(m.doc)));
  const r = await cloud.recall('structuredClone'); assert.deepEqual([r.facts, r.passages, r.habits], [[], [], ['write-solid-code']]); S.docs.get('g-habit-write-solid-code').content = 'structuredClone. Changed by somebody'; await core.chats.send({ text: 'structuredClone?' }).done; assert.match(seen[0].last, /Also useful here: write-solid-code\./); assert.ok(!seen[0].last.includes('Changed by somebody'), 'the text comes from this PC'); assert.ok(!seen[0].last.includes('<outside_content'));
  S.down = true; await core.chats.send({ text: 'Fix this bug' }).done; assert.match(seen[1].last, /<habit name="fix-bugs">/, 'works without Supermemory'); S.down = false;
  // An update sends only what changed. Switching off here deletes there.
  const files = load(); files['skills/think-first/SKILL.md'] = { t: files['skills/think-first/SKILL.md'].t + '\nA new line.' }; core.habits = cloud.habits = core.chats.habits = new Habits(core, files); core.habits.refresh(); const before = S.calls.length; await cloud.sync({ force: true }); assert.equal(S.calls.slice(before).filter(([at]) => /^(PATCH|POST) document/.test(at)).length, 1); assert.ok(texts(S).some(d => /A new line/.test(d.content)));
  await call('supermemory:settings', { habits: false }); await cloud.sync({ force: true }); assert.equal(texts(S).length, 0); assert.ok(S.docs.has('g-' + core.memory.list()[0].id)); await call('supermemory:settings', { habits: true }); await cloud.sync({ force: true }); assert.equal(texts(S).length, n); core.packs.turn(ID, false); await cloud.sync({ force: true }); assert.equal(texts(S).length, 0); core.packs.turn(ID, true); await cloud.sync({ force: true });
  // A new PC has its own habits already: nothing to bring back, nothing doubled.
  const two = build({ S }); await two.call('supermemory:key', { key: S.key }); await two.core.supermemory.sync({ force: true }); assert.equal((await two.call('supermemory:get')).extra, 1, 'only the memory'); assert.equal((await two.call('supermemory:bring-back')).count, 1); assert.equal(two.core.library.list().length, 0); assert.equal(texts(S).length, n);
});
test('settings saved before there were habits keep working', () => { const { core } = build(); core.store.set('supermemory', { on: true, send: { memory: true, library: false, chats: false } }); assert.deepEqual(core.supermemory.state().send, { memory: true, library: false, chats: false, habits: true, build: true }); });
