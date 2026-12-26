'use strict';
// Conversations. Each one is stored encrypted; private ones live only in memory. The tool loop runs here, and every
// tool goes through the permission check.
const { newId, nowIso, clip } = require('../core/util.cjs');
const { POLICY, fence, looksLikeSteering, persona, verifyPolicy } = require('./policy.cjs');
const { noticeFacts } = require('../knowledge/memory.cjs');
const { tokens } = require('../knowledge/search.cjs');
const { GUIDE } = require('./boost.cjs'), checking = require('../creations/checks.cjs');
const MAX_STEPS = 8, HISTORY = 24, ROUNDS = 2;
const tokenEstimate = text => Math.ceil(String(text || '').length / 4);

// Tools that open what is kept in Golem. An answer that leaves by email never uses them.
const MAIL_NO = new Set(['search_memory', 'search_knowledge', 'read_creation', 'list_creations', 'search_crew_memory', 'look_at_college', 'ask_hermes', 'loop_in_agent', 'give_tasks', 'ask_lead', 'search_group_chats', 'look_back', 'look_at_research_notes', 'save_research_note', 'offer_research']);
const topicOf = (...parts) => parts.filter(Boolean).join(' ').slice(0, 4000);
class Chats {
  // context: async query => [{ kind, title, text, ref, untrusted }] extra material picked for this question
  constructor({ store, ai, actions, memory, audit, prefs, now = () => new Date() }) {
    Object.assign(this, { store, ai, actions, memory, audit, prefs, now }); this.context = null; this.plugins = null; this.packs = null; this.team = null; this.creations = null; this.boost = null; this.fixes = null; this.tryOut = null; this.habits = null; this.lockers = null; this.streams = null; this.live = new Map(); this.secret = new Map(); this.listeners = new Set();
  }
  emit(e) { for (const fn of this.listeners) fn(e); }
  index() { return this.store.get('chats', []); }
  // Chats of a project are listed with that project, not here, and the one behind an open group chat on the Group Chat page. talks: also the conversations with the owner in projects.
  list({ all = false, talks = false } = {}) { return this.index().filter(c => all || (!c.project && !c.room) || (talks && c.talk)).sort((a, b) => (b.pinned - a.pinned) || b.updated.localeCompare(a.updated)); }
  get(id) { const c = this.secret.get(id) || this.store.get('chat-' + id); if (!c) throw new Error('That chat no longer exists.'); return { ...structuredClone(c), running: this.live.has(id), ...(this.live.get(id)?.partial ? { partial: structuredClone(this.live.get(id).partial) } : {}) }; }
  clean(id) { const c = this.get(id); delete c.running; delete c.partial; return c; }
  put(chat) {
    if (chat.private) { this.secret.set(chat.id, chat); return; }
    this.store.set('chat-' + chat.id, chat);
    this.store.update('chats', [], rows => { const i = rows.findIndex(c => c.id === chat.id), { messages, ...row } = chat; row.count = messages.length; row.tokens = messages.reduce((n, m) => n + tokenEstimate(m.text), 0); if (i < 0) rows.push(row); else rows[i] = row; });
  }
  create({ title = 'New chat', isPrivate = false, agent = '', project = '', source = 'normal', browserSessionId = '' } = {}) { const t = nowIso(); return { id: newId('c'), title, created: t, updated: t, pinned: false, private: isPrivate, source, ...(browserSessionId ? { browserSessionId } : {}), ...(agent ? { agent } : {}), ...(project ? { project } : {}), messages: [] }; }
  rename(id, title) { const c = this.clean(id); c.title = clip(title.trim() || 'Chat', 80); this.put(c); this.emit({ type: 'list' }); }
  pin(id, pinned) { const c = this.clean(id); c.pinned = !!pinned; this.put(c); this.emit({ type: 'list' }); }
  remove(id) { this.stop(id); if (this.secret.delete(id)) this.creations?.forgetChat(id); if (this.store.has('chat-' + id)) { this.store.delete('chat-' + id); this.store.update('chats', [], rows => rows.filter(c => c.id !== id)); this.audit.add({ actor: 'owner', action: 'Chat deleted' }); } this.emit({ type: 'list' }); }
  search(query) {
    const words = tokens(query); if (!words.length) return [];
    return this.list({ talks: true }).map(c => {
      const full = this.store.get('chat-' + c.id); if (!full) return null;
      const hit = full.messages.find(m => { const t = m.text.toLowerCase(); return words.every(w => t.includes(w)); }), inTitle = words.every(w => c.title.toLowerCase().includes(w));
      return hit || inTitle ? { ...c, snippet: hit ? clip(hit.text.slice(Math.max(0, hit.text.toLowerCase().indexOf(words[0]) - 40)), 140) : '' } : null;
    }).filter(Boolean).slice(0, 40);
  }
  stop(id) { const run = this.live.get(id); if (run) run.abort(Object.assign(new Error('Stopped.'), { name: 'AbortError' })); return !!run; }
  stopAll() { for (const id of this.live.keys()) this.stop(id); }
  // Starts a reply and returns the chat at once; progress arrives as events.
  // agent: who answers. to: which agent of a project should answer this one message. material: earlier results a project
  // hands over, always treated as outside text. outside: the text itself came from somebody else, so changes ask first.
  // only: that agent gets what was said between it and the owner, not the whole conversation.
  // glance: pictures for this one answer that are not kept. beside: the website that was open next to the chat.
  // via: who passed the owner's words on. mail: the answer leaves this PC by email, so nothing private goes into it.
  send({ chatId, text, images = [], isPrivate = false, agent = '', to = '', project = '', title = '', material = [], outside = false, only = false, again = false, via = '', mail = false, source = 'normal', browserSessionId = '', glance = [], beside = '' }) {
    text = String(text || '').trim(); if (!text && !images.length) throw new Error('Write a message first.');
    const chat = chatId ? this.clean(chatId) : this.create({ title: clip((title || text).replace(/\s+/g, ' ') || 'Picture', 48), isPrivate, agent: agent && this.team ? this.team.get(agent).id : '', project, source, browserSessionId });
    if (source === 'browser') { chat.source = source; if (browserSessionId) chat.browserSessionId = browserSessionId; }
    if (this.live.has(chat.id)) throw new Error('Golem is still answering. Stop it first.'); const asked = to === 'golem' ? 'golem' : to || chat.agent || 'golem'; if (this.lockers?.off(asked)) throw new Error(`${this.lockers.who(asked).name} is switched off. Switch it on in its locker, in the Group Chat.`); if (asked !== 'golem' && this.team?.list().find(a => a.id === asked)?.runs === 'scripts') throw new Error('This one works with scripts. Write to it in the Group Chat.');
    const mine = { id: newId('g'), role: 'user', text, t: nowIso(), ...(images.length ? { images } : {}), ...(to === 'golem' ? { to } : to && this.team ? { to: this.team.get(to).id } : {}), ...(only ? { only: true } : {}), ...(via ? { via } : {}), ...(mail ? { mail } : {}), ...(beside ? { beside: clip(beside, 100) } : {}) };
    chat.messages.push(mine); chat.updated = mine.t; this.put(chat); this.emit({ type: 'sent', chatId: chat.id, message: mine, ...(again ? { again } : {}) });
    const suggestions = [];
    if (!chat.private && !chat.project) for (const note of noticeFacts(text)) { const s = this.memory.suggest(note, { ref: chat.id }); if (s) suggestions.push(s.text); }
    const ctl = new AbortController(); this.live.set(chat.id, ctl);
    const done = this.answer(chat, ctl.signal, suggestions, material, outside, glance).finally(() => { this.live.delete(chat.id); this.emit({ type: 'end', chatId: chat.id }); });
    return { chat: { ...structuredClone(chat), running: true }, done };
  }
  retry(id) {
    const chat = this.clean(id); if (this.live.has(id)) throw new Error('Golem is still answering.');
    while (chat.messages.length && chat.messages.at(-1).role !== 'user') chat.messages.pop();
    const last = chat.messages.pop(); if (!last) throw new Error('There is nothing to try again.');
    this.put(chat); return this.send({ chatId: id, text: last.text, images: last.images || [], to: last.to || '', only: !!last.only, again: true });
  }
  // Something an agent has to say in a conversation without being asked just now, such as the finished result.
  // more: what else the owner should see with it, such as the test of a page and which AI wrote it.
  post(id, { agent = '', text, more = {} }) {
    const chat = this.clean(id), m = { id: newId('g'), role: 'assistant', ...(agent ? { agent } : {}), text, t: nowIso(), steps: [], ...more }; chat.messages.push(m); chat.updated = m.t; this.put(chat); this.emit({ type: 'add', chatId: id, message: m }); return m;
  }
  // question: what this request is about, for the lessons of the agent.
  system(agent, question = '', how) {
    const prefs = this.prefs(), rules = this.memory.list({ kind: 'system' }).slice(0, 40).map(m => '- ' + m.text).join('\n');
    return [POLICY, persona(prefs), agent && this.team?.brief(agent, question, how), this.lockers?.get(agent || 'golem').extra && 'What the owner added to your instructions:\n' + this.lockers.get(agent || 'golem').extra, rules && 'How the owner wants you to work (written by the owner):\n' + rules].filter(Boolean).join('\n\n');
  }
  // Hermes answers with its own brain and tools; Golem only carries the words and the questions.
  async viaHermes(chat, question, reply, push, signal) {
    const row = { id: newId('s'), action: 'ask_hermes', title: 'Hermes', status: 'running', detail: 'Hermes is working' }; reply.steps.push(row); push();
    const r = await this.team.hermes.ask(question.text, { session: chat.id, signal, onStep: t => { if (row.status === 'waiting') { row.status = 'running'; delete row.approvalId; } row.detail = t; push(); }, allow: step => this.team.hermesAllow(step, { signal, ref: { chatId: chat.id }, onApproval: a => { row.status = 'waiting'; row.detail = a.summary; row.approvalId = a.id; push(); } }) });
    row.status = 'done'; row.detail = r.question ? 'Hermes has a question' : ''; delete row.approvalId; reply.text = r.question ? r.question + (r.choices.length ? '\n\n' + r.choices.map(c => '- ' + c).join('\n') : '') : r.answer; push();
  }
  // Tries out what was just made, like a person would, and lets the AI fix what is wrong. For a page the AI first writes checks
  // from what the owner asked for, and Golem runs them. The creation is already saved, so a problem here never costs the answer.
  async polish({ chat, question, goal, talk, reply, steps, push, signal, ask, use, strong, taint }) {
    if (!this.tryOut || !this.creations) return; const seen = new Map(), said = [], add = c => { if (['page', 'picture'].includes(c?.kind)) seen.set(c.id, c.title); };
    for (const s of steps) if (s.status === 'done' && ['make_creation', 'change_creation'].includes(s.action)) add(s.creation); for (const c of reply.creations || []) add(c);
    const wish = clip(goal || question.text, 4000);
    for (const [id, title] of [...seen].slice(-3)) {
      const row = { id: newId('s'), action: 'test_creation', title: `Test "${clip(title, 60)}"`, status: 'running', detail: 'Opening it and pressing a few things' }; steps.push(row); push(); let checks = null, looks = [], missed = '', fixed = 0, best = null;
      const show = ran => { row.checks = ran.map(c => ({ name: c.name, ok: c.ok, why: c.ok ? '' : clip(c.why, 200) })); };
      const base = [...talk, ...(talk.at(-1).role === 'user' ? [] : reply.text && talk.at(-1).role === 'tool' ? [{ role: 'assistant', content: reply.text }] : [])];
      const send = async (start, pics, end, tools) => {
        const { text } = this.creations.at(id), code = text.length <= 60000 ? `Its text now:\n${fence(title, text)}\n` : '', body = images => ({ role: 'user', content: start + (images.length ? 'The pictures show it at the start' + (images.length > 1 ? ' and afterwards' : '') + '.\n' : '') + code + end, images });
        try { return await ask([...base, body(pics)], { signal, tools, from: 'Testing creations' }); } catch (e) { if (signal.aborted || !pics.length || e.code === 'limit') throw e; return ask([...base, body([])], { signal, tools, from: 'Testing creations' }); } // not every model can see
      };
      try {
        for (let round = 0; ; round++) {
          const at = this.creations.at(id), page = at.kind === 'page', r = await this.tryOut(at, { signal, checks: checks || [] }), head = `<app_notes>\nGolem opened the creation "${title}" (${id}, version ${at.version}) in a test window${r.pressed ? ` and pressed "${r.pressed}" and a few keys` : ''}.\n`; if (at.outside) taint();
          if (page && !checks) {
            row.detail = 'Working out what to check'; push(); let got = { checks: [], looks: [] };
            try { const a = await send(head, strong ? r.pictures : [], `The owner asked for: ${wish}\n${checking.HOW}\n</app_notes>`, [checking.TOOL]); got = checking.clean(a.toolCalls.find(c => c.name === checking.TOOL.name)?.args); } catch (e) { if (signal.aborted) throw e; missed = clip(e.message, 160); }
            checks = got.checks; looks = strong ? got.looks : []; if (checks.length) { row.detail = `Running ${checks.length === 1 ? '1 check' : checks.length + ' checks'}`; push(); const x = await this.tryOut(at, { signal, checks, only: true }); r.checks = x.checks; r.errors.push(...x.errors.filter(e => !r.errors.includes(e))); }
          }
          const ran = r.checks || [], failed = ran.filter(c => !c.ok), bad = [...r.errors, ...(page ? checking.lint(at.text) : []), ...(round ? [] : looks)], n = bad.length + failed.length; show(ran);
          const tell = (ran, bad) => { if (page) said.push(checking.report(title, ran) + (bad.length ? ' Still wrong: ' + bad.map(t => clip(t, 160)).join(' ') : '')); };
          // A change that broke more than it repaired is taken back.
          if (best && n > best.n) { this.creations.save(id, best.text, { by: 'golem', outside: !!at.outside }); show(best.ran); row.status = 'failed'; row.detail = 'The fix made it worse, so Golem went back to the version before.'; tell(best.ran, best.bad); break; }
          best = { n, text: at.text, ran, bad }; const all = ran.length ? `${ran.length - failed.length} of ${ran.length} checks passed` : '', first = clip(failed[0]?.name || bad[0] || '', 160);
          const end = () => { row.status = n ? 'failed' : 'done'; row.detail = [n ? `${n === 1 ? 'A problem is' : n + ' problems are'} left: ${first}` : fixed ? 'Fixed, and it works now' : 'It opened without errors', all, missed && 'Golem could not work out more checks: ' + missed].filter(Boolean).join('. '); tell(ran, bad); };
          if (round >= ROUNDS || (!n && (page || round > 0 || !strong))) { end(); break; }
          row.detail = n ? `Found ${n === 1 ? 'a problem' : n + ' problems'}: ${first}. Fixing it` : 'It opened without errors. Looking at it'; push();
          const list = [...bad, ...failed.map(c => `Check "${c.name}" failed: ${c.why}`)], a = await send(head + (n ? 'Problems:\n' + fence('Test of a creation', list.map(e => '- ' + e).join('\n')) : 'No errors.') + '\n', r.pictures, `Compare it with what the owner asked for: ${wish}\nFix real problems only: errors, checks that failed, parts that do not work, a blank or broken layout, text that cannot be read, something that is missing. Find the cause of each first. Use change_creation once with everything that has to change, and keep everything else as it is. When a check itself is wrong and the page is right, leave the page alone. If nothing is wrong, change nothing and answer only: OK\n</app_notes>`, [this.actions.tool('change_creation')]);
          const call = a.toolCalls.find(c => c.name === 'change_creation'); if (!call) { end(); if (!n) row.detail = 'It works, and nothing had to change'; break; }
          talk.push({ role: 'assistant', content: a.text, toolCalls: [call], raw: a.toolCalls.length === 1 ? a.raw : null, by: a.toolCalls.length === 1 ? a.by : 'mixed' }); await use({ ...call, args: { ...call.args, id } }); if (steps.at(-1).status !== 'done') { end(); row.status = 'failed'; row.detail = 'The fix did not fit. The version from before is kept.'; break; } fixed++;
        }
      } catch (e) { if (signal.aborted) throw e; row.status = 'failed'; row.detail = 'Could not finish the check: ' + clip(e.message, 160); said.push(`Golem could not finish testing "${title}".`); }
      try { row.tests = { id, version: this.creations.at(id).version }; } catch { /* deleted meanwhile */ } // which version this result is about
      push();
    }
    if (said.length) reply.tested = said.join('\n');
  }
  // A page that was typed into the answer becomes a creation at once, so it is tested like one, and the answer does not keep a
  // second copy that is out of date after the first fix. Notes with ids of creations that do not exist are taken out.
  keepCode(chat, reply, outside) {
    if (!reply.text || !this.creations) return; let { text } = reply; const made = this.creations.collect(chat, reply, { outside, onblock: (b, c) => { if (c.kind !== 'code') text = text.replace(b.raw, () => `*The code is in "${c.title}".*`); } }); if (made.length) reply.creations = made;
    const real = new Set(this.creations.list({ hidden: true }).map(c => c.id)), fake = t => [...t.matchAll(/\bcr_\w+/g)].some(m => !real.has(m[0])); reply.text = text.replace(/\*?\([^()\n]*\bcr_\w+[^()\n]*\)\*?/g, t => fake(t) ? '' : t).trim();
  }
  // Who a request counts for on the Usage page.
  sourceOf(chat, who) { let name = 'Golem chat'; if (who) try { name = this.team.get(who).name; } catch { /* removed since */ } return chat.project ? `${name}, in projects` : name; }
  async answer(chat, signal, suggestions, material = [], outside = false, glance = []) {
    const question = chat.messages.at(-1), used = [], steps = [];
    const main = question.to === 'golem', who = main ? '' : question.to || chat.agent || '', reply = { id: newId('g'), role: 'assistant', ...(main ? { agent: 'golem' } : who && (chat.talk || question.to) ? { agent: who } : {}), text: '', t: nowIso(), steps, used, ...(question.via ? { via: question.via } : {}), ...(question.mail ? { mail: true } : {}) };
    const run = this.live.get(chat.id), push = () => { run.partial = reply; this.emit({ type: 'delta', chatId: chat.id, message: { ...reply } }); };
    let tainted = outside;
    try {
      verifyPolicy(); if (who === 'hermes' && this.team?.hermes?.on()) await this.viaHermes(chat, question, reply, push, signal); else {
      const locker = this.lockers?.get(who || 'golem'), open = locker?.memory !== false && !question.mail, notes = open ? this.memory.recall(question.text, 8) : [];
      for (const m of notes) used.push({ kind: 'memory', title: m.text, ref: m.id });
      // The owner's Supermemory, when connected. A private chat never asks it. When it does not answer in time, the copy on this PC is enough.
      const far = open && this.cloud && !this.secret.has(chat.id) && !chat.private ? await this.cloud(question.text, { signal, known: notes.map(m => m.text) }) : { facts: [], passages: [], about: [], habits: [] };
      for (const f of [...far.about, ...far.facts]) used.push({ kind: 'memory', title: f.text, ref: '' });
      // High John also gets a few short pieces of what the owner said before, wherever that was. Only the owner's own words, so nobody else speaks here.
      let back = []; if (open && !who && !chat.project) try { back = this.streams?.few(question.text, { chatId: chat.id, known: [...notes.map(m => m.text), ...far.facts.map(f => f.text)] }) || []; } catch { /* the answer matters more */ } for (const b of back) used.push({ kind: 'memory', title: `${b.title}${b.date ? `, ${b.date}` : ''}`, ref: '' });
      const extra = [...far.passages.map(p => ({ kind: 'document', title: p.title, text: p.text, ref: p.ref, untrusted: !p.own })), ...(this.context && !question.mail ? (await this.context(question.text, { signal, chat })).filter(x => !far.passages.some(p => p.ref && p.ref === x.ref)) : []), ...material.map(m => ({ kind: m.kind || 'agent', title: m.title, text: m.text, untrusted: true })), ...(this.team?.about(chat) || []).filter(x => !question.mail || !x.untrusted), ...(question.mail ? [] : this.creations?.about(chat) || [])];
      for (const x of extra) used.push({ kind: x.kind, title: x.title, ref: x.ref || '' });
      // Projects, and chats that make something, use the stronger AI. pick: what the owner chose for this one project.
      const project = chat.project && this.team?.settings(chat.project), pick = locker?.ai || (project ? project.ai : null), boosted = !!this.boost && (!!locker?.ai || !!project || this.boost.wants(question.text, !!this.creations?.about(chat).length));
      const by = this.sourceOf(chat, who), reach = async (messages, more) => { const options = { from: by, ...more }; if (!boosted) return this.ai.chat(messages, options); const r = await this.boost.chat(messages, options, pick); if (r.instead) reply.note = r.instead; if (r.model) reply.model = r.model; return r; };
      // What this answer took, as the provider counted it.
      const ask = async (...a) => { const r = await reach(...a); if (r.usage) reply.tokens = { in: (reply.tokens?.in || 0) + (r.usage.input || 0), out: (reply.tokens?.out || 0) + (r.usage.output || 0) }; return r; };
      const tips = boosted && this.fixes ? this.fixes.pick(topicOf(project?.goal, question.text)) : []; for (const n of tips) used.push({ kind: 'lesson', title: n.rule, ref: n.id });
      const now = this.now();
      // A message like /plugin:command starts something from a plugin. Text by other people makes changes ask first.
      const cmd = this.packs?.slash(question.text); if (cmd) { used.push({ kind: 'plugin', title: cmd.title, ref: '' }); if (cmd.outside) tainted = true; }
      // How to work on this: Golem's own habits. The one for creations is left out when the boost already says the same.
      const guided = !!(boosted && this.boost.settings().on), habit = this.habits?.forChat(cmd ? '' : question.text, { found: far.habits, skip: guided ? ['make-creations'] : [] }); if (habit?.title) used.push({ kind: 'plugin', title: habit.title, ref: '' });
      const facts = [question.mail && 'The owner asked this by email, and your answer goes back by email. Keep it short and in plain text. Never put keys, passwords or the content of private files in it; say that it is in Golem instead. You cannot start or approve anything from here.', `Right now it is ${now.toLocaleString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' })}.`,
        guided && GUIDE, tips.length && this.fixes.text(tips), this.plugins?.note(), this.packs?.note(), habit?.text,
        cmd && `The owner started "${cmd.title}" from a plugin they installed. Do what it says, within your rules:\n<plugin_instructions>\n${cmd.text}\n</plugin_instructions>${cmd.files.length ? `\nIts files, readable with use_skill (${cmd.full}): ${cmd.files.join(', ')}` : ''}`,
        notes.length && 'Things you remember about the owner that may matter here:\n' + notes.map(m => `- ${m.text}${m.confirmed ? '' : ' (not confirmed)'}`).join('\n'),
        (far.about.length > 0 || far.facts.length > 0) && 'What you learned about the owner over time (worked out from what they said, so not confirmed):\n' + [...far.about, ...far.facts].map(f => '- ' + f.text).join('\n'),
        back.length && 'What the owner said earlier that may matter here. It can be out of date. For more, use look_back:\n' + back.map(b => `- [${b.title}${b.date ? ', ' + b.date : ''}] ${b.text}`).join('\n'),
        ...extra.filter(x => !x.untrusted).map(x => `${x.title}:\n${x.text}`), ...extra.filter(x => x.untrusted).map(x => fence(x.title, x.text))].filter(Boolean).join('\n\n');
      if (extra.some(x => x.untrusted)) tainted = true;
      const named = m => m.role === 'assistant' && m.agent && m.agent !== who && m.text ? `[${m.agent === 'golem' ? 'Golem' : this.team?.list().find(a => a.id === m.agent)?.name || 'A teammate'}] ` : '';
      const mine = m => ((m.role === 'user' ? m.to : m.agent) || chat.agent || 'golem') === (who || 'golem'), past = (question.only ? chat.messages.filter(m => mine(m) && (!question.mail || m.mail || m === question)) : chat.messages).slice(-HISTORY - 1, -1).map(m => ({ role: m.role, content: named(m) + m.text + (m.images?.length ? '\n[A picture was attached here]' : '') + (m.beside ? `\n[Asked next to a page of ${m.beside}]` : '') })).filter(m => m.content);
      while (past.length && past[0].role !== 'user') past.shift();
      const topic = [...past.filter(m => m.role === 'user').slice(-2).map(m => m.content), question.text].join(' '); for (const l of this.team?.learned(who, topic) || []) used.push({ kind: 'lesson', title: `${l.topic}: ${l.rule}`, ref: l.id });
      const talk = [{ role: 'system', content: this.system(who, topic) }, ...past, { role: 'user', content: `<app_notes>\n${facts}\n</app_notes>\n\n${question.text || 'Look at this picture.'}`, images: glance.length ? [...(question.images || []), ...glance] : question.images }];
      // Plugin tools that suit the question, and any the AI looked up on the way.
      const about = topic, found = new Set(), can = this.team?.allows(chat, who) || (() => true), may = name => can(name) && !(question.mail && ['files', 'mail'].includes(this.actions.map.get(name)?.scope)) && !(question.mail && MAIL_NO.has(name)) && !(this.lockers && this.actions.map.has(name) && this.lockers.blocks(who || 'golem', this.actions.map.get(name))), base = this.actions.tools('chat').filter(t => may(t.name)); let extras = true; const kit = () => [...base, ...(this.packs?.usable().length && may('use_skill') ? [this.actions.tool('use_skill')] : []), ...(extras && this.plugins ? this.plugins.pick(about, found).filter(t => may(t.name)) : [])];
      const use = async call => {
        signal.throwIfAborted();
        let spec = null; try { spec = this.actions.get(call.name); } catch { /* handled below */ }
        const row = { id: newId('s'), action: call.name, title: spec?.title || call.name, status: 'running', detail: '' }; steps.push(row); push();
        let out;
        try {
          if (spec && !may(call.name)) throw new Error('This agent may not use that tool.');
          if (spec && !(spec.use || ['chat']).some(u => u === 'chat' || u === 'plugin')) throw new Error('That action is not available in chat.');
          out = await this.actions.execute(call.name, call.args, { actor: 'chat', tainted, signal, ref: { chatId: chat.id }, who, onStep: t => { if (row.status === 'waiting') { row.status = 'running'; delete row.approvalId; } row.detail = t; push(); }, onApproval: a => { row.status = 'waiting'; row.detail = a.summary; row.approvalId = a.id; push(); } });
        } catch (e) { if (signal.aborted) throw e; out = { status: 'failed', message: e.message }; }
        row.status = out.status; delete row.approvalId;
        row.detail = clip(out.message || out.result?.note || row.detail || '', 300); if (out.result?.undo) row.undo = out.result.undo; if (out.result?.sources) row.sources = out.result.sources.slice(0, 12); if (out.result?.open) row.open = out.result.open; if (out.result?.creation) row.creation = out.result.creation;
        if (call.name === 'find_plugin_tools' && out.status === 'done') for (const t of out.result.tools) found.add(t.tool);
        if (out.outside) row.detail = clip(`${out.message} ${out.outside}`, 300);
        const plain = { ...out.result }; delete plain.outsideAuthor; delete plain.undo; delete plain.open;
        let content = out.status === 'done' ? JSON.stringify(plain) : `${out.status}: ${out.message || ''}`;
        content = clip(content, 30000);
        if (out.untrusted && out.status === 'done') { tainted = true; if (looksLikeSteering(content)) row.warning = 'This page or message contains text that tries to give Golem orders. Golem treats it as plain text.'; content = fence(row.title, content); }
        if (out.result?.outsideAuthor) tainted = true; // a skill somebody else wrote
        if (out.outside) { tainted = true; content += '\n' + fence(row.title, out.outside); }
        talk.push({ role: 'tool', name: call.name, toolCallId: call.id, content }); push();
      };
      push();
      for (let step = 0; ; step++) {
        const before = reply.text ? reply.text + '\n\n' : '';
        const tools = kit(), say = list => ask(talk, { signal, tools: step < MAX_STEPS ? list : [], onText: t => { reply.text = before + t; push(); } }); let r;
        // Not every model can see. The question matters more than the picture of the page next to it.
        if (glance.length && !step) try { r = await say(tools); } catch (e) { if (e.code !== 'request') throw e; const last = talk.at(-1); last.images = question.images; last.content += '\n\n[Your AI model could not look at the picture of the page. Say so.]'; r = null; } if (!r)
        // A provider refuses the whole message over one tool it dislikes. Plugins must never take the chat down with them.
        try { r = await say(tools); } catch (e) { if (e.code !== 'request' || !extras || !this.plugins?.pick(about, found).length || talk.some(m => m.role === 'tool')) throw e; extras = false; r = await say(kit()); reply.note = 'Your AI provider did not accept the plugin tools, so Golem answered without them.'; }
        reply.text = (before + r.text).trim(); if (r.cut) reply.cut = true;
        if (!r.toolCalls.length || step >= MAX_STEPS) break;
        talk.push({ role: 'assistant', content: r.text, toolCalls: r.toolCalls, raw: r.raw, by: r.by });
        for (const call of r.toolCalls) await use(call);
      }
      if (boosted) try { this.keepCode(chat, reply, tainted); push(); } catch { /* the answer matters more */ }
      if (boosted && this.boost.settings().test) await this.polish({ chat, question, goal: project?.goal ? (question.text.startsWith('Project: ') ? project.goal : `${project.goal}\n\nNow: ${question.text}`) : '', talk, reply, steps, push, signal, ask, use, strong: this.boost.strong(pick), taint: () => { tainted = true; } });
      }
    } catch (e) {
      reply.stopped = signal.aborted; if (!signal.aborted) { reply.error = e.message; reply.code = e.code || ''; }
      for (const s of steps) if (['running', 'waiting'].includes(s.status)) { s.status = signal.aborted ? 'stopped' : 'failed'; delete s.approvalId; }
    }
    if (tainted) reply.outside = true; if (suggestions.length) reply.remembered = suggestions;
    // Code that was only written into the answer is kept with the creations too.
    if (reply.text && this.creations) try { const made = this.creations.collect(chat, reply, { outside: tainted }); if (made.length) reply.creations = [...(reply.creations || []), ...made]; } catch { /* the answer matters more */ }
    // One card for each: a page that was fixed afterwards is already shown with the fix.
    if (reply.creations) { reply.creations = reply.creations.filter(c => !steps.some(x => x.status === 'done' && x.creation?.id === c.id)); if (!reply.creations.length) delete reply.creations; }
    if (!this.secret.has(chat.id) && !this.store.has('chat-' + chat.id)) return reply; // deleted while answering
    const fresh = this.clean(chat.id); fresh.messages.push(reply); fresh.updated = nowIso(); this.put(fresh);
    this.emit({ type: 'done', chatId: chat.id, message: reply });
    return reply;
  }
}
module.exports = { Chats, MAX_STEPS };
