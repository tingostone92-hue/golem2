// The Classroom: pick an agent, type a topic, and watch the Teacher and the agent work on it. On the right is what the agent keeps.
// Everything the AI writes is put in as text, never as HTML.
import { h, fill, icon, iconBtn, call, run, toast, dialog, menu, confirmBox, toggle, badge, clock, plural, stamp } from './lib.js';
import { state, nav, scope } from './state.js';
import { contact, editAgent, removeAgent } from './team.js';
import { loader } from './loaders.js';

// ---- faces ----
const SHAPE = { round: 'M24 3a21 21 0 1 1 0 42a21 21 0 0 1 0-42', drop: 'M24 2C32 13 41 20 41 30a17 17 0 0 1-34 0C7 20 16 13 24 2', cloud: 'M14 41a11 11 0 0 1-4-21a14 14 0 0 1 28 0a11 11 0 0 1-4 21z', egg: 'M24 3c10 0 17 14 17 25a17 17 0 0 1-34 0C7 17 14 3 24 3', pill: 'M16 10h16a14 14 0 0 1 0 28H16a14 14 0 0 1 0-28', tri: 'M20 6q4-6 8 0l17 29q3 8-5 8H8q-8 0-5-8z', box: 'M13 3h22a10 10 0 0 1 10 10v22a10 10 0 0 1-10 10H13A10 10 0 0 1 3 35V13A10 10 0 0 1 13 3', gem: 'M20 4q4-3 8 0l15 16q3 4 0 8L28 44q-4 3-8 0L5 28q-3-4 0-8z' };
const EYES = 'M27 13q3-1 3.500 3t-1 5q-3 0-3.500-4t1-4M35 13q3-1 3.500 3t-1 5q-3 0-3.500-4t1-4', TEACHER = { id: 'teacher', name: 'Teacher' };
const FACES = { teacher: ['gem', '#3b3b98'], coach: ['round', '#8b5cf6'], orchestrator: ['drop', '#2b8ff5'], titan: ['box', '#b7791f'], researcher: ['cloud', '#08c472'], writer: ['egg', '#ff6f0f'], planner: ['tri', '#ef5da8'], operator: ['pill', '#f8414f'], reviewer: ['round', '#96633d'], codebot: ['pill', '#0f9ba8'] };
const OWN = Object.keys(SHAPE).filter(k => k !== 'gem'), COLOURS = ['#6467f2', '#0ea5a4', '#d9480f', '#7048e8', '#2f9e44', '#c2255c', '#b7791f'];
// An agent the owner added always keeps the same face, because it comes from its id.
const looks = id => FACES[id] || (n => [OWN[n % OWN.length], COLOURS[Math.floor(n / OWN.length) % COLOURS.length]])([...id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7));
function face(id, size) {
  const [shape, colour] = looks(id), ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg');
  for (const [k, v] of Object.entries({ viewBox: '0 0 48 48', width: size, height: size, class: 'class-face', 'aria-hidden': 'true' })) svg.setAttribute(k, v);
  for (const [d, c] of [[SHAPE[shape], colour], [EYES, '#ffffffd9']]) { const p = document.createElementNS(ns, 'path'); p.setAttribute('d', d); p.setAttribute('fill', c); svg.append(p); } return svg;
}

const IDEAS = { coach: ['How to explain fractions', 'Planning for a big test'], orchestrator: ['When to ask before acting', 'Planning around due dates'], titan: ['Splitting a big job into tasks', 'Saying exactly what to hand back'], researcher: ['Spotting a bad source', 'What to do when sources disagree'], writer: ['Writing to a college coach', 'Cutting an email in half'], planner: ['Planning a tournament week', 'Leaving room for rest'], operator: ['Checking that something really worked', 'Safe steps before deleting'], reviewer: ['Finding what is missing', 'Giving useful feedback'] };
const ideasFor = a => IDEAS[a.id] || (/\b(cod(e|es|ing)|program|script|lua|roblox|bugs?|software)\b/i.test(`${a.name} ${a.role}`) ? ['Loops in Lua for Roblox', 'How to find a bug step by step'] : [`Common mistakes when it ${a.role[0].toLowerCase()}${a.role.slice(1, 60)}`, 'Checking its own work before it is done']);
const when = t => { if (!t) return ''; const d = new Date(t), n = new Date(); return d.toDateString() === n.toDateString() ? clock(d) : n - d < 6 * 864e5 ? d.toLocaleDateString('en-US', { weekday: 'long' }) : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }); };
const preview = a => a.busy === 'proof' ? `Testing ${a.topic}…` : a.busy ? `Learning ${a.topic || 'something new'}…` : !a.last ? a.role : (a.who === 'me' ? 'You: ' : a.who === 'teacher' ? 'Teacher: ' : a.who === 'lesson' ? a.ok ? 'Learned: ' : 'Not understood yet: ' : '') + a.last;
const HONEST = 'The AI model itself does not change. Golem remembers the lessons and gives them to this agent with your messages and tasks.';

// ---- the test ----
const RESULT = {
  helped: n => `The lesson helped: ${n} more right answers. Ten questions is a small test, so a bigger gap says more.`, same: () => 'No clear difference. One point more or less can be chance.',
  worse: () => 'It did worse with the lesson. Change the rule or switch the lesson off.', easy: () => 'This test was too easy to show anything. The agent already knew almost every answer without the lesson.'
};
const scores = p => `Without the lesson ${p.off}/${p.of}, with the lesson ${p.on}/${p.of}`;
const showProof = id => run(async () => {
  const p = await call('classroom:proof', { id }), side = (label, x) => h('div.answer', h('b', { class: x.ok ? 'oktext' : 'badtext' }, `${label}: ${x.ok ? 'right' : 'wrong'}`), h('p.plain.small', x.text || 'No answer.'), x.judged && h('p.muted.small', 'Checked by an AI that did not know which side this was.'));
  await dialog({ title: `Does "${p.topic}" help?`, wide: true, body: [h('div.scores', [['Without the lesson', p.off], ['With the lesson', p.on]].map(([t, n]) => h('div.card', h('span.muted', t), h('b', `${n}/${p.of}`)))), h('p.verdict', RESULT[p.verdict](p.on - p.off)), p.old && h('p.muted', 'The rule was changed after this test. Test it again to see how the new one does.'),
    h('details', h('summary', 'The questions and answers'), p.items.map((q, i) => h('section.tested', h('b', `Question ${i + 1}`), h('p.plain', q.question), h('p.small', h('span.muted', 'Right answer: '), q.answer), h('div.sides', side('Without', q.off), side('With', q.on))))), h('p.muted.small', `Tested ${stamp(p.at)} with ${plural(p.requests, 'AI request')}. ${HONEST}`)] });
})();
async function prove(l, agent) {
  const ok = await dialog({ title: `Test "${l.topic}"?`, body: [h('p', `Golem writes 10 new questions with fixed right answers. ${agent.name} answers all of them without this lesson, then the same ones with it.`), h('p', `This uses about ${about} AI requests, and a few more if something has to be asked again. On a free AI plan it can take several minutes. You can stop it at any time.`)], actions: [{ label: 'Cancel', value: false }, { label: 'Start the test', value: true, primary: true }] });
  if (!ok) return; if (!state.ai.ready) { needAI(); return; }
  try { await call('classroom:prove', { id: l.id }); } catch (e) { toast(e.message, { bad: true }); return; }
  if (nav.current().startsWith('classroom')) showProof(l.id); else toast(`The test of "${l.topic}" is done.`, { action: 'See it', onaction: () => showProof(l.id), ms: 12000 });
}
const needAI = () => { nav.go('settings/ai'); toast('Choose an AI provider first.'); };

// ---- who teaches ----
async function pickTeacher(now) {
  const all = await call('classroom:teachers'); let pick = now.pick;
  const cards = h('div.cards.teachers', { role: 'radiogroup', 'aria-label': 'Teacher' }), more = h('div.teacher-more'), key = h('input.input', { type: 'password', autocomplete: 'off' }), model = h('input.input', { maxLength: 120 });
  const draw = () => {
    const t = all.find(x => x.id === pick); fill(cards, all.map(x => h('button.card.pick', { class: x.id === pick ? 'on' : '', role: 'radio', 'aria-checked': String(x.id === pick), data: { id: x.id }, onclick: () => { pick = x.id; key.value = ''; model.value = x.id === now.pick ? now.model : ''; draw(); cards.querySelector('.on').focus(); } }, h('b', x.name), h('span.small', x.cost), x.needsKey && x.hasKey && badge('Key saved', 'ok'))));
    key.placeholder = t.hasKey ? 'A key is saved. Paste a new one to replace it.' : 'Paste the key here'; model.placeholder = t.model || 'Name of the model';
    fill(more, h('p', t.note), t.needsKey && [h('label.field', h('span', t.name + ' key'), key), h('div.row', t.site && h('button.link', { onclick: run(() => call('app:open', { url: t.site })) }, 'Get a key'), h('span.muted.small', 'Paste it only here, never in a chat. Golem locks it with Windows.'))],
      t.id !== 'golem' && h('details', { open: !t.model }, h('summary', 'Model'), h('label.field', h('span', t.model ? `Leave empty for ${t.model}` : 'For example the name that Ollama shows'), model)), t.id !== 'golem' && t.id !== 'ollama' && h('p.muted.small', `${t.name} gets the Classroom chat, the lessons of that agent and your rules under "How Golem should work". Not your other chats, email or files.`));
  }; model.value = now.model; draw();
  const ok = await dialog({ title: 'Who is the Teacher?', wide: true, body: [h('p.muted', 'The agent that learns keeps using Golem\'s own AI.'), cards, more], actions: [{ label: 'Cancel', value: null }, { label: 'Use as Teacher', primary: true, value: async () => { try { await call('classroom:teacher', { pick, model: model.value.trim(), ...(key.value.trim() ? { key: key.value.trim() } : {}) }); return true; } catch (e) { toast(e.message, { bad: true }); return undefined; } } }] });
  if (ok) state.ai = await call('ai:describe');
}

// ---- lessons ----
const editLesson = l => run(async () => {
  const topic = h('input.input', { value: l.topic, maxLength: 80 }), rule = h('textarea.input', { value: l.rule, rows: 4, maxLength: 200 });
  await dialog({ title: 'Change this lesson', wide: true, body: [h('label.field', 'Topic', topic), h('label.field', 'Rule, starting with When', rule), l.versions.length > 0 && h('details', h('summary', plural(l.versions.length, 'earlier version')), l.versions.map(v => h('div.item', h('div.grow', h('b', v.topic), h('p.small', v.rule), h('div.muted.small', stamp(v.at))), h('button.btn.sm', { onclick: () => { topic.value = v.topic; rule.value = v.rule; rule.focus(); } }, 'Use this one'))))],
    actions: [{ label: 'Cancel', value: null }, { label: 'Save', primary: true, value: async () => { try { await call('classroom:lesson-save', { id: l.id, topic: topic.value.trim(), rule: rule.value.trim() }); return true; } catch (e) { toast(e.message, { bad: true }); return undefined; } } }], onopen: () => rule.focus() });
});
const dropLesson = l => run(async () => { if (await confirmBox('Delete this lesson?', `"${l.topic}" and its earlier versions are gone for good.`, 'Delete', true)) { await call('classroom:lesson-remove', { id: l.id }); toast('Deleted.'); } });
const accept = l => run(async () => { await call('classroom:lesson-accept', { id: l.id }); toast('Accepted.'); });
const yesOrNo = l => h('div.row', h('button.btn.sm.primary', { onclick: accept(l), data: { k: 'yes' + l.id } }, 'Use this lesson'), h('button.btn.sm', { onclick: dropLesson(l), data: { k: 'no' + l.id } }, 'Delete'));
function lessonRow(l, c) {
  const testing = c.live?.kind === 'proof' && c.live.lesson === l.id, good = l.ok && !l.waiting;
  return h('li.lesson', { class: l.inUse ? 'used-now' : '' }, h('span', { class: good ? 'oktext' : 'muted' }, icon(good ? 'check' : 'clock', 18)), h('div.grow', h('b', l.topic), h('p.small', l.rule),
    l.waiting ? [h('p.small.warntext', 'Not used yet. This chat had text from outside in it, so read the rule first.'), yesOrNo(l)] : !l.ok ? h('p.small.badtext', 'Not understood yet. Kept for practice, never used.') : !l.on ? h('p.small.muted', 'Switched off') : l.missed && h('p.small.muted', 'Missed in the last quiz'),
    l.proof && h('button.link.small', { onclick: () => showProof(l.id), data: { k: 'seen' + l.id } }, scores(l.proof) + (l.proof.old ? ' (older rule)' : '')),
    testing ? h('div.testing', { role: 'status' }, h('span.spin'), h('span.small.grow', c.live.note + '.'), h('button.btn.sm', { onclick: run(() => call('classroom:stop', { agent: c.agent.id })), data: { k: 'halt' } }, 'Stop')) : !l.waiting && h('div.lesson-do', h('button.btn.sm', { disabled: !!c.live, onclick: () => prove(l, c.agent), data: { k: 'prove' + l.id }, 'aria-label': `Prove it: ${l.topic}` }, 'Prove it'), h('span.grow'), iconBtn('edit', `Change ${l.topic}`, editLesson(l)), iconBtn('trash', `Delete ${l.topic}`, dropLesson(l)), l.ok && toggle(l.on, v => run(() => call('classroom:lesson-save', { id: l.id, on: v }))(), `Use ${l.topic}`))));
}

// ---- the page ----
let lastAgent = '', about = 22; const drafts = new Map(), pastes = new Set();
function classroomView(root, id) {
  const sc = scope(); let rows = null, c = null, sel = id || lastAgent, view = id ? 'chat' : 'list', find = '', gone = false, infoWas = '', shown = '', seq = 0;
  const listEl = h('div.class-agents', { role: 'list' }), title = h('div.class-title'), log = h('div.class-log', { role: 'log', tabIndex: 0, 'aria-label': 'Lesson' }), info = h('div.class-notes');
  const text = h('textarea', { rows: 1, maxLength: 6000, 'aria-label': 'Message', oninput: () => { drafts.set(sel, text.value); if (!text.value.trim()) pastes.delete(sel); size(); drawGo(); }, onkeydown: e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(text.value); } }, onpaste: e => { if (e.clipboardData.getData('text').trim()) pastes.add(sel); }, ondrop: e => { if (e.dataTransfer.getData('text').trim()) pastes.add(sel); } });
  const go = h('button.send', { onclick: () => c?.live ? run(() => call('classroom:stop', { agent: sel }))() : send(text.value) }), size = () => { text.style.height = 'auto'; text.style.height = Math.min(text.scrollHeight, 150) + 'px'; };
  const grid = h('div.class-in', h('nav.class-list', { 'aria-label': 'Agents in the Classroom' }, h('div.class-bar', h('h1.grow', 'Classroom'), iconBtn('plus', 'Add an agent', run(async () => { const made = await editAgent(); if (made && !gone) pick(made); }))), h('input.input.class-find', { type: 'search', placeholder: 'Search', 'aria-label': 'Search agents and lessons', oninput: e => { find = e.target.value; drawList(); } }), listEl),
    h('section.class-chat', { 'aria-label': 'Group chat' }, h('header.class-bar', iconBtn('back', 'All agents', () => look('list'), 'to-list'), title, iconBtn('more', 'More', e => more(e.currentTarget)), iconBtn('school', 'What it is learning', () => look('info'), 'to-info')), log, h('div.composer.class-send', text, go)),
    h('aside.class-info', { 'aria-label': 'What it is learning' }, h('div.class-bar', iconBtn('back', 'Back to the chat', () => look('chat'), 'to-chat'), h('h2', 'Learning')), info));
  root.append(h('div.classroom', grid)); grid.dataset.view = view;

  const visible = el => el.offsetParent !== null, seen = () => document.hasFocus() && visible(log);
  // Redrawing keeps the keyboard where it was.
  const redraw = (el, ...kids) => { const a = document.activeElement, mine = el.contains(a), k = mine && (a.dataset.k || a.getAttribute('aria-label')); fill(el, ...kids); if (k) [...el.querySelectorAll('button,input')].find(b => (b.dataset.k || b.getAttribute('aria-label')) === k)?.focus({ preventScroll: true }); };
  const look = v => { view = v; grid.dataset.view = v; if (v === 'chat') { if (c?.agent.id === sel) toEnd(); load(); text.focus(); } else if (v === 'info') grid.querySelector('.class-info button')?.focus(); else listEl.querySelector('[aria-current=true]')?.focus(); };
  const toEnd = () => { log.scrollTop = log.scrollHeight; }, atEnd = () => log.scrollHeight - log.scrollTop - log.clientHeight < 110;
  function pick(agent) { sel = lastAgent = agent; c = null; infoWas = ''; nav.go('classroom/' + agent, { quiet: true }); text.value = drafts.get(agent) || ''; look('chat'); size(); drawList(); }
  // Only the newest answer counts when several were asked for.
  async function load() {
    const n = ++seq, agent = sel; if (!agent) return;
    try { const r = await call('classroom:get', { agent, seen: seen() }); if (gone || n !== seq || agent !== sel) return; c = r; draw(); }
    catch (e) { if (gone || n !== seq) return; if (rows?.some(a => a.id === agent)) toast(e.message, { bad: true }); }
  }
  async function send(t) {
    t = t.trim(); const agent = sel; if (!t || !agent) return; if (!state.ai.ready) { needAI(); return; } const pasted = pastes.has(agent);
    const mine = text.value; text.value = ''; drafts.delete(agent); pastes.delete(agent); size(); drawGo();
    try { await call('classroom:send', { agent, text: t, ...(pasted ? { pasted: true } : {}) }); if (agent === sel) { await load(); toEnd(); } }
    catch (e) { toast(e.message, { bad: true }); drafts.set(agent, mine); if (pasted) pastes.add(agent); if (agent === sel && !text.value) { text.value = mine; size(); drawGo(); } }
  }
  const act = channel => run(async () => { if (!state.ai.ready) { needAI(); return; } await call(channel, { agent: sel }); look('chat'); });
  const own = () => state.team.agents.find(a => a.id === sel);
  const more = at => c && menu(at, [{ label: 'Message ' + c.agent.name, icon: 'chats', run: () => contact(sel) }, c.agent.own && own() && { label: 'Change this agent', icon: 'edit', run: run(() => editAgent(own())) }, c.agent.own && own() && { label: 'Remove this agent', icon: 'trash', danger: true, run: run(() => removeAgent(own())) }]);

  function drawList() {
    if (!rows) return; const w = find.trim().toLowerCase(), hits = rows.filter(a => !w || `${a.name} ${a.role} ${a.topics.join(' ')}`.toLowerCase().includes(w));
    redraw(listEl, hits.length ? hits.map(a => h('div', { role: 'listitem' }, h('button.class-agent', { 'aria-current': String(a.id === sel), data: { k: a.id }, onclick: () => pick(a.id) }, face(a.id, 44), h('div.grow', h('div.class-line', h('b.grow', a.name), h('span.muted.small', when(a.at))), h('div.class-line', h('span.grow.muted.small', preview(a)), a.unread && h('i.class-dot', { role: 'img', 'aria-label': 'New messages' })))))) : h('p.muted.pad', 'No agent fits that.'));
  }
  function bubble(m, before) {
    if (m.who === 'me') return h('div.class-me', h('div.plain', m.text), m.outside && h('span.small', 'Holds text from outside'));
    if (m.who === 'note') return h('p.class-note', m.text);
    if (m.who === 'lesson') { const l = m.waiting && c.lessons.find(x => x.id === m.lessonId && x.waiting); return h('div.class-card', h('b', { class: m.ok ? 'oktext' : 'badtext' }, m.missed ? 'Missed this time' : !m.ok ? 'Not understood yet' : m.waiting ? `${c.agent.name} could learn this` : `${c.agent.name} learned this`), h('p', m.text), m.missed && h('p.muted.small', 'It keeps the rule it already had.'), l && [h('p.small.muted', 'This chat had text from outside in it. Golem uses the lesson only after your yes.'), yesOrNo(l)]); }
    const who = m.who === 'teacher' ? TEACHER : c.agent, same = before?.who === m.who && (before.by || '') === (m.by || '');
    return h('div.class-msg', { class: same ? 'same' : '' }, !same && h('span.who', who.name, m.by && h('span.by', ' · ' + m.by)), !same && face(who.id, 28), h('div.class-bub.plain', m.dots ? who === TEACHER ? h('span.thinking', { role: 'status', 'aria-label': who.name + ' is writing' }, h('i'), h('i'), h('i')) : h('span.thinking', loader(who.id, { size: 22, label: who.name + ' is writing' })) : m.text));
  }
  function drawLog() {
    const low = shown !== sel || atEnd(), at = log.scrollTop, out = []; shown = sel; let day = 0;
    c.messages.forEach((m, i) => { const t = Date.parse(m.t); if (t - day > 3 * 3600e3) out.push(h('p.class-note', stamp(m.t))); day = t; out.push(bubble(m, c.messages[i - 1])); });
    if (!c.messages.length && !c.live) out.push(h('div.class-empty', face(sel, 84), h('h2', `What should ${c.agent.name} learn?`), h('p.muted', 'Type a topic. The Teacher explains it, the agent answers, and you can step in at any time.'), h('div.chips', ideasFor(c.agent).map(t => h('button.chip', { onclick: () => send(t) }, t)))));
    if (c.live?.who) { const el = bubble({ who: c.live.who, by: c.live.who === 'teacher' ? c.live.by : '', dots: !c.live.text, text: c.live.text }, c.messages.at(-1)); el.id = 'class-now'; out.push(el); }
    if (c.problem) out.push(h('div.class-note.class-problem', { role: 'status' }, h('p', c.problem), h('button.btn', { onclick: act('classroom:retry'), data: { k: 'retry' } }, icon('retry', 15), 'Try again')));
    redraw(log, out); log.scrollTop = low ? log.scrollHeight : at;
  }
  function drawInfo() {
    const now = JSON.stringify([c.agent, c.teacher, c.topic, c.question, c.lessons, c.live && [c.live.kind, c.live.note, c.live.lesson], c.crowded, !!c.messages.length]); if (now === infoWas) return; infoWas = now;
    const t = c.teacher, provable = c.lessons.filter(l => !l.waiting), name = c.agent.name;
    redraw(info, h('figure', h('div.board', h('b', c.topic || 'Nothing on the board yet'), h('span', c.question || (c.topic && c.lessons.find(l => l.topic === c.topic)?.rule) || 'Give a topic in the chat.')), h('figcaption.muted.small', `${name}'s board`)),
      h('section.teacher', h('h3', 'Teacher'), h('div.row', face('teacher', 28), h('div.grow', h('b', t.standIn ? t.wanted : t.name), h('p.small.muted', t.standIn ? `${t.wanted} has no key yet, so ${t.name} teaches for now.` : t.model || (t.pick === 'golem' ? 'The same AI as Golem' : 'Teaches every agent'))), h('button.btn.sm', { disabled: !!c.live, data: { k: 'teacher' }, onclick: run(() => pickTeacher(t)) }, t.standIn ? 'Set up' : 'Change'))),
      h('section', h('h3', 'What it has learned'), c.lessons.length ? h('ul', c.lessons.map(l => lessonRow(l, c))) : h('p.muted', 'No lessons yet.'), c.crowded && h('p.muted.small', `${name} knows more than fits in one request. Golem picks the lessons that suit each question best, so not all are used every time.`)),
      h('div.class-do', h('button.btn', { disabled: !provable.length || !!c.live, onclick: act('classroom:quiz'), data: { k: 'quiz' } }, `Quiz ${name}`), h('button.btn', { disabled: !provable.length || !!c.live, data: { k: 'prove' }, onclick: e => provable.length === 1 ? prove(provable[0], c.agent) : menu(e.currentTarget, provable.map(l => ({ label: l.topic, run: () => prove(l, c.agent) }))) }, 'Prove it'),
        h('button.btn', { disabled: !c.messages.length || !!c.live, data: { k: 'clear' }, onclick: run(async () => { if (await confirmBox('Clear this chat?', `The messages are gone for good. What ${name} learned stays.`, 'Clear the chat', true)) await call('classroom:clear', { agent: sel }); }) }, 'Clear the chat')), h('p.muted.small', HONEST));
  }
  function drawGo() { const busy = !!c?.live; fill(go, icon(busy ? 'stop' : 'send', 18)); go.classList.toggle('busy', busy); const label = busy ? c.live.kind === 'proof' ? 'Stop the test' : 'Stop the lesson' : 'Send'; go.title = label; go.setAttribute('aria-label', label); go.disabled = !busy && !text.value.trim(); text.placeholder = !c ? '' : c.live?.kind === 'proof' ? 'A test is running' : busy ? 'Say something, it counts in the next step' : `Topic for ${c.agent.name}`; }
  function draw() {
    fill(title, face(sel, 32), h('div.grow', h('h2', c.agent.name), h('p.muted.small', `You, Teacher and ${c.agent.name}`))); drawLog(); drawInfo(); drawGo();
  }
  const take = list => { rows = list; if (!rows.some(a => a.id === sel)) { sel = rows[0]?.id || ''; c = null; infoWas = ''; view = grid.dataset.view = 'list'; text.value = drafts.get(sel) || ''; } lastAgent = sel; drawList(); load(); };
  const refresh = () => call('classroom:list').then(r => { if (!gone) { about = r.requests; take(r.agents); } }).catch(e => { if (!gone) toast(e.message, { bad: true }); });
  sc.on('classroom', take);
  sc.on('classroom-live', e => { if (e.agent !== sel || !c) return; if (!c.live) { load(); return; } const was = c.live; c.live = { ...was, ...e }; if (e.kind === 'proof') { drawInfo(); return; } const el = log.querySelector('#class-now'), low = atEnd(); if (!el || was.who !== e.who || !was.text !== !e.text) drawLog(); else { el.querySelector('.class-bub').textContent = e.text; if (low) toEnd(); } });
  const back = () => { if (rows?.find(a => a.id === sel)?.unread && seen()) load(); }; addEventListener('focus', back); sc.add(() => removeEventListener('focus', back));
  text.value = drafts.get(sel) || ''; drawGo(); refresh(); setTimeout(() => { if (visible(text)) { text.focus(); size(); } }, 30);
  return () => { gone = true; sc.end(); };
}
export function installClassroom(addView) { addView('classroom', classroomView); }
