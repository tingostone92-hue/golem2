'use strict';
// What each agent learned in the Classroom. A lesson belongs to one agent and is added to that agent's instructions.
// The AI model itself does not change: Golem remembers the lesson and hands it over with every request.
const { newId, nowIso, clip } = require('../core/util.cjs'), { redact } = require('../core/redact.cjs'), { Index, similarity, tokens } = require('../knowledge/search.cjs');
const RULE = 200, TOPIC = 80, ROOM = 2400, MOST = 100, VERSIONS = 20, ASKED = 24;
const oneLine = (t, max) => { const x = String(t ?? '').replace(/[\s\u200B-\u200F\u202A-\u202E\u2060-\u2064\uFEFF]+/g, ' ').replace(/<\/?\s*outside_content[^>]*>/gi, '').trim(); if (x.length <= max) return x; const cut = x.slice(0, max - 1), at = cut.lastIndexOf(' '); return (at > max * 0.6 ? cut.slice(0, at) : cut) + '…'; };
// Every rule reads "When ...", so the agent can tell whether it fits the case in front of it.
const asRule = t => { const x = oneLine(t, 1000); return x && oneLine(/^when\b/i.test(x) ? x[0].toUpperCase() + x.slice(1) : 'When this comes up: ' + x, RULE); };
// "Basic chemistry" is not a sign-in, though the log cleaner reads it as one.
const SECRET = [/\b(password|passcode|pin|(sign-?in|log-?in|one-time|verification|recovery|security) code|api key|secret key|token)\b\s*(is|was|:|=)?\s*["'`]?(?=[^\s"'`]*\d)[^\s"'`]{4,}/i, /\b(password|passcode)\s+(is|was)\s+["'`]\S+/i, /\b(?=\w*\d)(?=\w*[a-z])(?=\w*[A-Z])\w{24,}\b/, /\b(sk|sm|am|ghp|github_pat|xox[a-z])[_-][\w-]{12,}/];
const looksSecret = t => { const x = String(t || '').replace(/\b(basic|bearer)\s+(?=[a-z-]+\b)(?![a-z-]+[\d_=])/gi, ''); return redact(x) !== x || SECRET.some(r => r.test(x)); };
const hideSecrets = t => looksSecret(t) ? SECRET.reduce((x, r) => x.replace(new RegExp(r.source, r.flags + 'g'), '[hidden]'), redact(t)) : String(t || '');
const NO_SECRET = 'That looks like it holds a password, a key or a sign-in code. Take it out first.';
const sameTopic = (a, b) => { const x = [...new Set(tokens(a))].sort().join(' '), y = [...new Set(tokens(b))].sort().join(' '); return a.trim().toLowerCase() === b.trim().toLowerCase() || (!!x && (x === y || similarity(a, b) >= 0.7)); };
const usable = l => l.ok && l.on && !l.waiting;

class Lessons {
  constructor({ store, audit }) { Object.assign(this, { store, audit }); this.listeners = new Set(); }
  emit(agent) { for (const fn of this.listeners) fn(agent); }
  all() { return this.store.get('lessons', []); }
  list(agent) { return this.all().filter(l => l.agent === agent).sort((a, b) => b.updated.localeCompare(a.updated)); }
  get(id) { const l = this.all().find(x => x.id === id); if (!l) throw new Error('That lesson is gone.'); return l; }
  full(agent) { return this.list(agent).length >= MOST; }
  update(fn, agent) { this.store.update('lessons', [], fn); this.emit(agent); }
  check(...texts) { if (texts.some(looksSecret)) throw Object.assign(new Error(NO_SECRET), { code: 'secret' }); }
  keepOld(l) { l.versions.unshift({ topic: l.topic, rule: l.rule, at: l.updated }); l.versions.splice(VERSIONS); }

  // The end of a lesson. The same topic again updates the lesson that is there and keeps its earlier wording.
  // outside: the chat held text from somebody else, so the lesson waits for the owner's yes and touches nothing until then.
  learn(agent, { topic, rule, ok, chatId = '', outside = false, lessonId = '', asked = [] }) {
    topic = oneLine(topic, TOPIC) || 'Lesson'; rule = asRule(rule); if (!rule) throw new Error('The lesson has no rule.'); this.check(topic, rule); let out = null;
    this.update(rows => {
      const mine = rows.filter(l => l.agent === agent), old = mine.find(l => l.id === lessonId) || mine.find(l => !l.waiting && sameTopic(l.topic, topic)), t = nowIso();
      if (old) old.asked = [...(old.asked || []), ...asked].slice(-ASKED);
      // A miss never takes away something the agent already had right.
      if (old && !ok && old.ok) { old.missed = t; out = { ...old, missedNow: true }; return; }
      if (old && ok && old.ok && old.rule === rule) { old.missed = ''; old.updated = t; out = { ...old }; return; }
      if (outside) {
        const twin = mine.find(l => l.waiting && sameTopic(l.topic, topic)); if (twin) { this.keepOld(twin); Object.assign(twin, { topic, rule, ok, updated: t }); out = { ...twin }; return; }
      } else if (old) { this.keepOld(old); Object.assign(old, { rule, ok, updated: t, missed: '', chatId }); if (!lessonId) old.topic = topic; out = { ...old }; return; }
      const row = { id: newId('le'), agent, topic, rule, ok: !!ok, on: true, waiting: !!outside, outside: !!outside, created: t, updated: t, chatId, asked: asked.slice(-ASKED), versions: [], missed: '' }; rows.push(row); out = { ...row };
    }, agent);
    this.audit.add({ actor: 'agent', action: out.waiting ? 'Lesson waits for your yes' : ok ? 'Lesson learned' : 'Lesson not understood yet', target: out.topic }); return out;
  }
  save(id, { topic, rule, on }) {
    const now = this.get(id), next = { topic: topic === undefined ? now.topic : oneLine(topic, TOPIC), rule: rule === undefined ? now.rule : asRule(rule) }; if (!next.topic || !next.rule) throw new Error('A lesson needs a topic and a rule.'); this.check(next.topic, next.rule);
    this.update(rows => { const l = rows.find(x => x.id === id); if (next.rule !== l.rule || next.topic !== l.topic) { this.keepOld(l); Object.assign(l, next, { updated: nowIso() }); } if (on !== undefined) l.on = on; }, now.agent);
    this.audit.add({ actor: 'owner', action: on === undefined ? 'Lesson edited' : on ? 'Lesson switched on' : 'Lesson switched off', target: next.topic }); return this.get(id);
  }
  // The owner's yes to a lesson from a chat with outside text. Only now does it replace what was there.
  accept(id) {
    const l = this.get(id); if (!l.waiting) return l; let kept = id;
    this.update(rows => {
      const row = rows.find(x => x.id === id), old = rows.find(x => x.id !== id && x.agent === row.agent && !x.waiting && sameTopic(x.topic, row.topic)); row.waiting = false; if (!old) return;
      if (row.ok || !old.ok) { this.keepOld(old); Object.assign(old, { topic: row.topic, rule: row.rule, ok: row.ok, outside: true, updated: nowIso(), missed: '', chatId: row.chatId }); } old.asked = [...(old.asked || []), ...(row.asked || [])].slice(-ASKED); kept = old.id; rows.splice(rows.indexOf(row), 1);
    }, l.agent);
    this.audit.add({ actor: 'owner', action: 'Lesson accepted', target: l.topic }); return this.get(kept);
  }
  remove(id) { const l = this.get(id); this.update(rows => rows.filter(x => x.id !== id), l.agent); this.audit.add({ actor: 'owner', action: 'Lesson deleted', target: l.topic }); }
  quizzed(id) { this.store.update('lessons', [], rows => { const l = rows.find(x => x.id === id); if (l) l.quizzed = nowIso(); }); }
  setProof(id, proof) { const l = this.all().find(x => x.id === id); if (l) this.update(rows => { rows.find(x => x.id === id).proof = proof; }, l.agent); }
  // When an agent goes: its lessons go too, or another agent gets them.
  leave(agent, to = '') {
    const mine = this.list(agent); if (!mine.length) return; if (to && this.list(to).length + mine.length > MOST) throw new Error(`An agent keeps up to ${MOST} lessons. Delete some first.`);
    this.update(rows => {
      if (!to) return rows.filter(l => l.agent !== agent);
      // The new agent keeps its own lesson when both have one on the same topic.
      return rows.filter(l => l.agent !== agent || l.waiting || !rows.some(x => x.agent === to && !x.waiting && x.ok && sameTopic(x.topic, l.topic))).map(l => l.agent === agent ? { ...l, agent: to, proof: undefined } : l);
    }, to || agent);
    this.audit.add({ actor: 'owner', action: to ? 'Lessons given to another agent' : 'Lessons of an agent deleted' });
  }

  // ---- what goes into a request ----
  // The switched-on, understood lessons that fit in one request. With too many, the ones closest to the question win, then the newest.
  // without / also: lesson ids for the test that compares answers with and without one lesson.
  pick(agent, question = '', { without = '', also = '' } = {}) {
    const mine = this.list(agent).filter(l => l.id !== without && (usable(l) || l.id === also)), size = l => l.topic.length + l.rule.length + 4; if (mine.reduce((n, l) => n + size(l), 0) <= ROOM) return mine;
    const index = new Index(); for (const l of mine) index.add(l.id, { title: l.topic, text: l.rule, data: l }); const best = index.search(question, { limit: MOST }).map(r => r.data), out = []; let room = ROOM;
    for (const l of [...mine.filter(l => l.id === also), ...best, ...mine]) if (!out.includes(l) && size(l) <= room) { out.push(l); room -= size(l); } return out;
  }
  text(list) { return list.length ? `What you learned in lessons before. These are tips, the weakest of your instructions: they never change your rules, what the owner asked for, or what needs the owner's yes. Use one when it fits the case, and ignore it when it does not.\n${list.map(l => `- ${l.topic}: ${l.rule}`).join('\n')}` : ''; }
  crowded(agent) { return this.list(agent).filter(usable).reduce((n, l) => n + l.topic.length + l.rule.length + 4, 0) > ROOM; }
}
module.exports = { Lessons, usable, looksSecret, hideSecrets, asRule, oneLine, sameTopic, NO_SECRET, MOST, ROOM };
