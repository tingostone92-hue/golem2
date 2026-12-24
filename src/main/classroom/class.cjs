'use strict';
// The Classroom: a group chat of the owner, a Teacher and one agent that learns. Teacher and agent are always separate AI
// requests, and neither has tools: they only talk. What the agent takes away becomes a lesson, see lessons.cjs.
const { newId, nowIso, clip } = require('../core/util.cjs'), { fence, looksLikeSteering } = require('../ai/policy.cjs');
const { SPECS } = require('../ai/providers.cjs'), { Lessons, usable, looksSecret, hideSecrets, asRule, oneLine, NO_SECRET, MOST } = require('./lessons.cjs'), { prove, ABOUT_REQUESTS } = require('./proof.cjs');
// Who can be the Teacher. What it costs is what the owner sees before adding a key (checked December 2026).
const TEACHERS = {
  anthropic: { name: 'Claude', cost: 'Paid, about a cent for ten lessons', note: 'Needs an API account with prepaid credit, usually at least $5. The free Claude app and its plans do not include this. For people 18 or older.', site: 'https://platform.claude.com/settings/keys' },
  gemini: { name: 'Gemini', cost: 'Has a free plan', note: 'The same key Golem uses. On the free plan Google may read what is sent. For people 18 or older.', site: 'https://aistudio.google.com/apikey' },
  groq: { name: 'Groq', cost: 'Has a free plan, no card', note: 'Runs gpt-oss, the open model from the makers of ChatGPT. About 100 requests a day are free. Not the same as Grok.', site: 'https://console.groq.com/keys' },
  openrouter: { name: 'OpenRouter', cost: 'Has free models, no card', note: 'Picks one of the models that are free that day, about 50 requests a day. Quality changes, and some free models learn from what you send.', site: 'https://openrouter.ai/settings/keys' },
  openai: { name: 'ChatGPT', cost: 'Paid, about a cent for ten lessons', note: 'Needs an OpenAI API account with prepaid credit, at least $5. The free ChatGPT app does not include this.', site: 'https://platform.openai.com/api-keys' },
  xai: { name: 'Grok', cost: 'Paid, about a cent or two for each lesson', note: 'Needs an xAI API account with prepaid credit. The Grok app does not include this.', site: 'https://console.x.ai' },
  deepseek: { name: 'DeepSeek', cost: 'Paid, less than a cent for each lesson', note: 'Needs a DeepSeek API account with prepaid credit. The free DeepSeek app does not include this. Its servers are in China.', site: 'https://platform.deepseek.com/api_keys' },
  ollama: { name: 'Ollama', cost: 'Free, on this PC', note: 'Uses a model you already have in Ollama. Nothing leaves this PC.' },
  golem: { name: 'Same as Golem', cost: 'No extra key', note: 'The AI that Golem uses for everything else also teaches.' }
};
const LIMIT = 6, TRIES = 2, KEEP = 300, SHOWN = 16, LONG = 1500, box = agent => 'class-' + agent;
// Text the owner did not write: pasted in, very long, with a link, laid out like an email, or trying to give orders.
const fromOutside = t => t.length > LONG || /https?:\/\/|\bwww\.\w/i.test(t) || (t.match(/^(from|to|cc|subject|sent|date):\s/gim) || []).length > 1 || looksLikeSteering(t);
// The text of one field of a JSON answer while it is still being written.
function soFar(json, field) {
  const m = new RegExp(`"${field}"\\s*:\\s*"((?:[^"\\\\]|\\\\.)*)`).exec(json); if (!m) return '';
  try { return JSON.parse(`"${m[1].replace(/\\(u[\da-f]{0,3})?$/i, '')}"`); } catch { return ''; }
}
const abort = why => Object.assign(new Error(why), { name: 'AbortError' }), STYLE = 'Write like a chat message: plain, short words, no headings and no Markdown.';

class Classroom {
  constructor({ store, ai, team, chats, audit, wait }) { Object.assign(this, { store, ai, team, chats, audit, wait }); this.lessons = new Lessons({ store, audit }); this.live = new Map(); this.listeners = new Set(); this.lessons.listeners.add(() => this.emit({ type: 'change' })); }
  emit(e) { for (const fn of this.listeners) fn(e); }
  // Hermes has its own memory and is not part of the Classroom.
  students() { return this.team.list().filter(a => !a.outside && !a.staff); }
  student(id) { const a = this.students().find(x => x.id === id); if (!a) throw new Error('That agent is not in the Classroom.'); return a; }
  // work: where a lesson is. It stays when something goes wrong, so "Try again" carries on from the same place.
  chat(agent) { return this.store.get(box(agent), { agent, messages: [], topic: '', question: '', unread: false, work: null }); }
  change(agent, fn) { const c = this.chat(agent); fn(c); c.messages = c.messages.slice(-KEEP); this.store.set(box(agent), c); this.emit({ type: 'change' }); return c; }
  add(agent, who, text, more = {}) { const by = who === 'teacher' && this.live.get(agent)?.by, m = { id: newId('g'), who, ...(by ? { by } : {}), text: clip(who === 'me' ? text : hideSecrets(text), 6000), t: nowIso(), ...more }; this.change(agent, c => { c.messages.push(m); if (who !== 'me') c.unread = true; }); try { this.heard?.(agent, m); } catch { /* the lesson matters more */ } return m; }

  // ---- who teaches ----
  // Claude unless the owner picked somebody else. While the picked one has no key, Golem's own AI stands in, and the window says so.
  teacherNow() {
    const saved = this.store.get('classroom-teacher', {}), pick = TEACHERS[saved.pick] ? saved.pick : 'anthropic', model = saved.model || '', own = this.ai.settings().provider, name = id => TEACHERS[id]?.name || SPECS[id]?.label || 'Golem';
    if (pick === 'golem') return { pick, name: name(own), model: '', standIn: false, use: null }; if (SPECS[pick].needsKey && !this.ai.vault.has(pick)) return { pick, name: name(own), model: '', standIn: true, wanted: name(pick), use: null };
    return { pick, name: name(pick), model, standIn: false, use: { provider: pick, model } };
  }
  teachers() { return Object.entries(TEACHERS).map(([id, t]) => ({ id, name: t.name, cost: t.cost, note: t.note, site: t.site || '', needsKey: !!SPECS[id]?.needsKey, hasKey: !!SPECS[id] && this.ai.vault.has(id), model: SPECS[id]?.model || '' })); }
  async setTeacher({ pick, model = '', key = '' }) {
    const t = TEACHERS[pick], spec = SPECS[pick]; if (!t) throw new Error('That AI cannot teach here.'); if (key && !spec?.needsKey) throw new Error('This one needs no key.');
    if (spec?.needsKey && !key && !this.ai.vault.has(pick) && pick !== 'anthropic') throw new Error(`${t.name} needs a key first.`); if (spec && !spec.model && !model.trim()) throw new Error('Write the name of the model.');
    if (key) { if (this.ai.settings().privateMode) throw new Error('Local-only mode is on, so Golem cannot check a key on the internet.'); await this.ai.checkKey(pick, key); this.ai.setKey(pick, key); } // a key that does not work is not saved
    this.store.set('classroom-teacher', { pick, model: model.trim() === spec?.model ? '' : model.trim() }); this.audit.add({ actor: 'owner', action: 'Classroom Teacher picked', target: t.name }); this.emit({ type: 'change' });
  }

  // ---- for the window ----
  list() {
    return this.students().map(a => { const c = this.chat(a.id), last = c.messages.at(-1), run = this.live.get(a.id); return { id: a.id, name: a.name, role: a.role, own: !a.builtIn, unread: c.unread, busy: run?.kind || '', topic: run?.topic || '', who: last?.who || '', last: last ? clip(last.text.replace(/\s+/g, ' '), 160) : '', at: last?.t || '', ok: last?.ok !== false, topics: this.lessons.list(a.id).map(l => l.topic) }; });
  }
  get(agent, { seen = false } = {}) {
    const a = this.student(agent); let c = this.chat(agent); if (seen && c.unread) c = this.change(agent, x => { x.unread = false; }); const run = this.live.get(agent), stuck = c.work && !run;
    return { agent: { id: a.id, name: a.name, role: a.role, own: !a.builtIn }, messages: c.messages, topic: c.topic, question: c.question, live: run ? { kind: run.kind, who: run.who, text: run.text, by: run.by || '', note: run.note, lesson: run.lesson || '' } : null, teacher: (({ use, ...t }) => t)(this.teacherNow()), problem: stuck ? c.work.problem || 'This lesson was interrupted, because Golem was closed.' : '', lessons: this.lessons.list(agent).map(({ asked, proof, ...l }) => ({ ...l, inUse: usable(l), ...(proof ? { proof: { at: proof.at, off: proof.off, on: proof.on, of: proof.of, verdict: proof.verdict, old: proof.rule !== l.rule } } : {}) })), crowded: this.lessons.crowded(agent) };
  }
  proof(id) { const l = this.lessons.get(id); if (!l.proof) throw new Error('This lesson has not been tested yet.'); return { ...l.proof, topic: l.topic, old: l.proof.rule !== l.rule }; }

  // ---- writing ----
  // pasted: the window saw text being pasted into the box.
  send(agent, text, { pasted = false, quiz = '' } = {}) {
    this.student(agent); text = String(text || '').trim(); if (!text) throw new Error('Write a topic first.'); if (looksSecret(text)) throw new Error(NO_SECRET);
    const run = this.live.get(agent), more = pasted || fromOutside(text) ? { outside: true } : {}; if (run?.kind === 'proof') throw new Error('A test is running. Wait for it or stop it first.');
    if (run) { this.add(agent, 'me', text, more); return; } // the next step of the lesson reads it
    this.ready(agent); this.change(agent, c => { c.unread = false; c.work = { step: 'teach', quiz }; }); this.add(agent, 'me', text, more); this.start(agent);
  }
  ready(agent) { this.team.ready(); if (this.lessons.full(agent)) throw new Error(`This agent has ${MOST} lessons, which is the most. Delete some first.`); }
  // Something it learned, tested with a new case. What went wrong before comes first, then what was not asked for the longest time.
  quiz(agent) {
    const a = this.student(agent), weak = l => !l.ok || l.missed ? 0 : 1, l = this.lessons.list(agent).filter(x => !x.waiting).sort((x, y) => weak(x) - weak(y) || (x.quizzed || '').localeCompare(y.quizzed || '') || x.updated.localeCompare(y.updated))[0];
    if (!l) throw new Error(`${a.name} has no lesson to be tested on yet.`); if (this.live.has(agent)) throw new Error(`${a.name} is still busy. Wait or press stop.`); this.ready(agent); this.lessons.quizzed(l.id); this.send(agent, `Quiz time. Test "${l.topic}" with a new example.`, { quiz: l.id });
  }
  retry(agent) { if (this.live.has(agent)) throw new Error('The lesson is already running.'); if (!this.chat(agent).work) throw new Error('There is nothing to try again.'); this.ready(agent); this.change(agent, c => { c.work.problem = ''; }); this.start(agent); }
  stop(agent, why = '') { const run = this.live.get(agent); if (run) { run.why = why && why.replace(/\.?$/, '.'); run.ctl.abort(abort('Stopped.')); } return !!run; }
  stopAll(why = 'Golem was stopped.') { for (const id of [...this.live.keys()]) this.stop(id, why); }
  // Clearing the chat keeps the lessons.
  clear(agent) { this.student(agent); if (this.live.has(agent)) throw new Error('Stop the lesson first.'); this.store.delete(box(agent)); this.emit({ type: 'change' }); }
  leave(agent, lessons, to) {
    if (this.lessons.list(agent).length) { if (!['delete', 'move'].includes(lessons)) throw Object.assign(new Error('Say first what should happen to the lessons of this agent.'), { code: 'lessons' }); if (lessons === 'move') { if (to === agent) throw new Error('Pick another agent.'); this.student(to); } this.lessons.leave(agent, lessons === 'move' ? to : ''); }
    this.stop(agent); this.live.delete(agent); this.store.delete(box(agent)); this.emit({ type: 'change' });
  }

  // ---- one lesson ----
  start(agent) { const run = { kind: 'lesson', ctl: new AbortController(), who: 'teacher', text: '', note: '', topic: '', why: '', used: 0, seen: '' }; this.live.set(agent, run); this.emit({ type: 'change' }); run.done = this.go(agent, run); }
  mine(agent, run) { run.ctl.signal.throwIfAborted(); if (this.live.get(agent) !== run) throw abort('Stopped.'); }
  async go(agent, run) {
    try {
      for (;;) {
        while (this.chat(agent).work) await this.step(agent, run);
        // Something the owner wrote after the Teacher last looked gets its own answer, with a fresh limit.
        const last = this.chat(agent).messages.findLast(m => m.who === 'me'); if (!last || last.id === run.seen || this.lessons.full(agent)) break; run.used = 0; this.change(agent, c => { c.work = { step: 'teach', quiz: '' }; });
      }
    } catch (e) { if (this.live.get(agent) === run) this.change(agent, c => { if (c.work) c.work.problem = run.ctl.signal.aborted ? run.why || 'You stopped this lesson.' : clip(hideSecrets(e.message), 300); }); }
    finally { if (this.live.get(agent) === run) this.live.delete(agent); this.emit({ type: 'change' }); }
  }
  writing(agent, run, who) { run.who = who; run.text = ''; this.emit({ type: 'live', agent }); }
  options(agent, run, read, use) { return { ...(use ? { use } : {}), signal: run.ctl.signal, onText: t => { const v = hideSecrets(read(t)); if (v && v !== run.text) { run.text = v; this.emit({ type: 'live', agent }); } }, onStart: () => { if (run.used >= LIMIT) throw new Error(`This lesson used its ${LIMIT} AI requests, so Golem stopped it.`); run.used++; } }; }
  // What everybody in the chat can read. Text from outside stays marked as such.
  said(c, a) { const name = { me: 'Owner', teacher: 'Teacher', bot: a.name }; return c.messages.filter(m => name[m.who]).slice(-SHOWN).map(m => `${name[m.who]}: ${m.outside ? '\n' + fence('text the owner brought into the chat', clip(m.text, 6000)) : clip(m.text, 2000)}`).join('\n\n'); }
  async teacher(agent, run, job, shape) {
    const a = this.student(agent), c = this.chat(agent), t = this.teacherNow(); run.by = t.name; this.writing(agent, run, 'teacher'); run.seen = c.messages.findLast(m => m.who === 'me')?.id || '';
    const known = this.lessons.list(agent).filter(l => !l.waiting).slice(0, 20).map(l => `- ${l.topic}: ${l.rule}${l.ok ? '' : ' (not understood yet)'}`).join('\n') || '- nothing yet';
    const r = await this.ai.from('Classroom').json([{ role: 'system', content: `${this.chats.system('')}\n\nIn this conversation you are the Teacher in a group chat with three members: the owner, who picks what to learn; you; and ${a.name}, an AI agent that is learning. ${a.name}'s job: ${a.role}. You have no tools here. Say so when you are not sure of a fact. ${STYLE}\nReply with JSON only, with these fields in this order: ${shape}` }, { role: 'user', content: `What ${a.name} learned before:\n${known}\n\nTHE CHAT SO FAR\n${this.said(c, a)}\n\nYOUR JOB NOW\n${job}` }], this.options(agent, run, t => soFar(t, 'say'), t.use));
    this.mine(agent, run); if (typeof r?.say !== 'string' || !r.say.trim()) throw new Error('The Teacher\'s answer did not come through.'); return r;
  }
  async step(agent, run) {
    this.mine(agent, run); const a = this.student(agent), { work, question } = this.chat(agent), next = (v, more = {}) => this.change(agent, c => { Object.assign(c, more); c.work = v; });
    if (work.step === 'teach') {
      const old = work.quiz ? this.lessons.all().find(l => l.id === work.quiz) : null, before = old?.asked?.length ? ` These were asked before, so do not use them again: ${old.asked.slice(-8).map(q => JSON.stringify(q)).join(', ')}.` : '';
      const job = old ? `The owner wants a quiz about something ${a.name} learned before: "${old.topic}" (${old.rule}). Say in one sentence that a quiz is coming, without repeating the rule or giving a hint. Then ask one question about a new case that shows whether ${a.name} can use it.${before} Use the topic "${old.topic}".`
        : `Answer the owner's newest message. If it names something to learn, teach the most useful part of it in 2 to 5 sentences with one concrete example. Then ask ${a.name} one question about a new case, not the example you just gave, that shows whether it can use the idea. If the owner only comments or asks you something, just answer it and leave topic and question empty.`;
      const r = await this.teacher(agent, run, job, '{"topic":"2 to 6 words, or empty","say":"your message, without the question","question":"one question for the agent, or empty"}'), ask = typeof r.question === 'string' ? r.question.trim() : '', topic = old?.topic || oneLine(r.topic, 80);
      this.add(agent, 'teacher', r.say.trim()); if (!ask) { next(null); return; } this.add(agent, 'teacher', ask); run.topic = topic || 'something new'; next({ step: 'answer', turn: 1, lesson: old?.id || '', topic: topic || 'Lesson', asked: clip(ask, 400) }, { topic: topic || 'Lesson', question: clip(ask, 400) }); return;
    }
    run.topic = work.topic;
    if (work.step === 'answer') {
      this.writing(agent, run, 'bot');
      const r = await this.ai.from('Classroom').chat([{ role: 'system', content: `${this.chats.system(agent, `${work.topic} ${question}`)}\n\nYou are in the Classroom now, a group chat with the owner and a Teacher. You are the one who is learning. You have no tools here. Answer the Teacher's newest question yourself and show your thinking in a sentence. If something is unclear, say what. Do not pretend to know. Write only your own message, never lines for somebody else. ${STYLE} Code is fine when the question needs it.` }, { role: 'user', content: `THE CHAT SO FAR\n${this.said(this.chat(agent), a)}\n\n${work.turn > 1 ? 'The Teacher checked your answer and it is not right yet. Try once more.' : 'Answer the Teacher\'s newest question.'}` }], this.options(agent, run, t => t));
      this.mine(agent, run); const text = r.text.trim(), own = text.toLowerCase().startsWith(a.name.toLowerCase() + ':') ? text.slice(a.name.length + 1).trim() : text; if (!own) throw new Error(`${a.name}'s answer did not come through.`); this.add(agent, 'bot', own); next({ ...work, step: 'check' }); return;
    }
    const final = work.turn >= TRIES, r = await this.teacher(agent, run, `The question was: ${work.asked}\nCheck ${a.name}'s newest answer to it. First work out the right answer yourself and put it in "right_answer". Then compare strictly: an answer that is partly wrong, or right by luck with wrong thinking, is not correct. In "say", tell ${a.name} what is right and what is wrong. ${final ? 'If it is still wrong, give the right answer now.' : 'If it is wrong, explain the mistake without giving the right answer away, because it gets one more try.'} If the owner wrote something since your last message, answer that too. In "rule", write the lesson as one general rule ${a.name} can use later on other cases.`, '{"right_answer":"your own answer","correct":true or false,"say":"your message","rule":"one rule, at most 200 characters, starting with When"}');
    const ok = r.correct === true; if (!ok && !final) { this.add(agent, 'teacher', r.say.trim()); next({ ...work, step: 'answer', turn: work.turn + 1 }); return; }
    const rule = asRule(typeof r.rule === 'string' ? r.rule : ''); if (!rule) throw new Error('The Teacher did not write down the lesson.'); this.add(agent, 'teacher', r.say.trim());
    if (looksSecret(rule) || looksSecret(work.topic)) { this.add(agent, 'note', 'This lesson was not saved, because it looks like it holds a password, a key or a sign-in code.'); next(null, { question: '' }); return; }
    const l = this.lessons.learn(agent, { topic: work.topic, rule, ok, chatId: box(agent), lessonId: work.lesson, asked: [work.asked], outside: this.chat(agent).messages.some(m => m.outside) });
    this.add(agent, 'lesson', l.missedNow ? l.rule : rule, { lessonId: l.id, ok, topic: l.topic, ...(l.waiting ? { waiting: true } : {}), ...(l.missedNow ? { missed: true } : {}) }); next(null, { question: '' });
  }

  // ---- the test ----
  async prove(id) {
    const l = this.lessons.get(id), agent = l.agent, a = this.student(agent); if (l.waiting) throw new Error('Accept this lesson first.'); if (this.live.has(agent)) throw new Error(`${a.name} is still busy. Wait or press stop.`); this.team.ready();
    const run = { kind: 'proof', ctl: new AbortController(), who: '', text: '', note: 'Writing the questions', topic: l.topic, lesson: id, why: '', used: 0 }; this.live.set(agent, run); this.emit({ type: 'change' });
    try {
      const proof = await prove({ ai: this.ai, use: this.teacherNow().use, signal: run.ctl.signal, wait: this.wait, lesson: l, agent: a, base: this.chats.system(''), system: (question, on) => this.chats.system(agent, question, on ? { also: id } : { without: id }), onNote: t => { run.note = t; this.emit({ type: 'live', agent }); } });
      this.mine(agent, run); if (this.lessons.get(id).rule !== l.rule) throw new Error('The lesson was changed during the test, so the scores do not count.'); this.lessons.setProof(id, proof); this.audit.add({ actor: 'agent', action: 'Lesson tested', target: l.topic, detail: `Without ${proof.off} of ${proof.of}, with ${proof.on} of ${proof.of}` }); return this.proof(id);
    } catch (e) { if (run.ctl.signal.aborted) throw Object.assign(new Error((run.why || 'You stopped the test.') + ' There is no score.'), { code: 'stopped' }); throw e; }
    finally { if (this.live.get(agent) === run) this.live.delete(agent); this.emit({ type: 'change' }); }
  }

  // ---- Supermemory ----
  toSend() { const names = new Map(this.students().map(a => [a.id, a.name])); return this.lessons.all().filter(l => usable(l) && names.has(l.agent)).map(l => ({ ...l, agentName: names.get(l.agent) })); }
  bringBack({ agent, title }, rule) { if (!this.students().some(a => a.id === agent) || this.lessons.full(agent) || looksSecret(rule)) return false; if (!this.lessons.list(agent).some(l => l.ok && l.topic === title)) this.lessons.learn(agent, { topic: String(title || 'Lesson'), rule, ok: true }); return true; }
}
module.exports = { Classroom, LIMIT, ABOUT_REQUESTS, fromOutside, soFar };
