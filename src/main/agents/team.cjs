'use strict';
// The owner's agent team. The orchestrator splits a project into tasks and hands each one to the agent that suits it.
// Agents work one at a time through the normal chat loop, so every tool they use passes the same permission check.
const { newId, nowIso, clip } = require('../core/util.cjs');
const KEEP = 60, MAX_TASKS = 8, LEAD = 'orchestrator';
// tools: which tool names an agent may use. Left out means all of them.
const BUILT_IN = [
  { id: LEAD, name: 'Orchestrator', icon: 'team', role: 'Runs projects and hands out the work', tools: null, instructions: 'You lead the owner\'s agent team. For a job with several parts, use start_project so the team can work on it. For something small, just answer. Use check_projects before you talk about how a project is going.' },
  { id: 'researcher', name: 'Researcher', icon: 'research', role: 'Finds facts on the web and names the sources', tools: /^(web_|search_|read_|look_|find_|start_research|research|get_|list_|use_skill|suggest_memory)/, instructions: 'You find things out. Check facts with your tools instead of trusting memory, name the source of every important fact, and say what you could not confirm.' },
  { id: 'writer', name: 'Writer', icon: 'edit', role: 'Drafts emails, notes and documents', tools: /^(draft_|save_|read_|search_|get_|look_|list_|find_|add_note|use_skill)/, instructions: 'You write clearly in the owner\'s own simple style. Never write schoolwork for the owner to hand in; help with outlines, structure and feedback instead. Leave [blank] where a fact is missing.' },
  { id: 'planner', name: 'Planner', icon: 'planner', role: 'Turns goals into tasks, times and reminders', tools: /^(add_task|change_task|add_event|change_event|list_|get_|look_|search_|set_day_type|study_timer|use_skill)/, instructions: 'You plan time. Look at the day, the calendar and what is due before you suggest anything. Keep evenings free for sleep and leave room between things.' },
  { id: 'coach', name: 'Study coach', icon: 'school', role: 'Explains, quizzes and plans studying', tools: /^(get_|look_|list_|search_|read_|study_timer|add_task|use_skill)/, instructions: 'You help the owner learn. Explain step by step, ask questions, and make practice problems. Never do graded work for them.' },
  { id: 'reviewer', name: 'Reviewer', icon: 'check', role: 'Checks the work of the others', tools: /^(get_|look_|list_|search_|read_|web_|use_skill)/, instructions: 'You check work before the owner sees it. Look for wrong facts, missing parts and unclear writing. Say plainly what is right, what is wrong and what to fix.' }
];
class Team {
  constructor({ store, ai, chats, notices, audit, permissions }) { Object.assign(this, { store, ai, chats, notices, audit, permissions }); this.running = new Map(); this.listeners = new Set(); chats.team = this; this.wake(); }
  emit() { for (const fn of this.listeners) fn(); }
  // ---- who is on the team ----
  own() { return this.store.get('agents', []); }
  list() { return [...BUILT_IN.map(a => ({ ...a, builtIn: true })), ...this.own().map(a => ({ ...a, icon: 'user', tools: null }))]; }
  get(id) { const a = this.list().find(x => x.id === id); if (!a) throw new Error('That agent is not on the team any more.'); return a; }
  brief(id) { let a; try { a = this.get(id); } catch { return ''; } return `In this conversation you are "${a.name}" on the owner's agent team. Your job: ${a.role}.\n${a.instructions}`; }
  allows(chat) { let a = null; if (chat.agent) try { a = this.get(chat.agent); } catch { /* removed since, so it answers as Golem */ } return name => !(chat.project && ['start_project', 'hand_to_computer'].includes(name)) && (!a?.tools || a.tools.test(name)); }
  saveAgent({ id, name, role, instructions }) {
    if (id && BUILT_IN.some(a => a.id === id)) throw new Error('The built-in agents cannot be changed. Add your own instead.'); if (this.list().some(a => a.id !== id && a.name.toLowerCase() === name.toLowerCase())) throw new Error('There is already an agent with that name.');
    const row = { id: id || newId('ag'), name, role, instructions }; this.store.update('agents', [], rows => { const i = rows.findIndex(a => a.id === row.id); if (i < 0) { if (rows.length >= 20) throw new Error('Twenty agents is the most.'); rows.push(row); } else rows[i] = row; }); this.audit.add({ actor: 'owner', action: id ? 'Agent changed' : 'Agent added', target: name }); this.emit(); return row;
  }
  removeAgent(id) { const a = this.own().find(x => x.id === id); if (!a) throw new Error('That agent cannot be removed.'); this.store.update('agents', [], rows => rows.filter(x => x.id !== id)); this.audit.add({ actor: 'owner', action: 'Agent removed', target: a.name }); this.emit(); }
  // ---- projects ----
  projects() { return this.store.get('projects', []).map(p => this.view(p)); }
  project(id) { const p = this.store.get('projects', []).find(x => x.id === id); if (!p) throw new Error('That project is gone.'); return this.view(p); }
  // A task whose agent is waiting for an OK shows that, instead of just "working".
  view(p) { const asks = this.permissions.pending(); return { ...p, active: this.running.has(p.id), tasks: p.tasks.map(t => ({ ...t, agentName: this.list().find(a => a.id === t.agent)?.name || 'Golem', ...(t.status === 'working' && asks.some(a => a.ref?.chatId === t.chatId) ? { status: 'waiting' } : {}) })) }; }
  change(id, fn) { this.store.update('projects', [], rows => { const p = rows.find(x => x.id === id); if (p) { fn(p); p.updated = nowIso(); } }); this.emit(); }
  // After a restart nothing is running, so unfinished work is shown as stopped and can be continued.
  wake() { if (!this.store.get('projects', []).some(p => ['planning', 'working'].includes(p.status))) return; this.store.update('projects', [], rows => { for (const p of rows) if (['planning', 'working'].includes(p.status)) { p.status = 'stopped'; p.note = 'Golem was closed while this was running.'; for (const t of p.tasks) if (t.status === 'working') t.status = 'todo'; } }); }
  start({ title, goal, by = 'owner' }) {
    if (!this.ai.ready()) throw new Error('Choose an AI provider first, in Systems.'); if (this.permissions.settings().paused) throw new Error('Golem is paused. Resume it first.');
    const p = { id: newId('pr'), title: clip(title || goal.replace(/\s+/g, ' '), 80), goal, by, status: 'planning', note: '', created: nowIso(), updated: nowIso(), tasks: [], result: '' };
    this.store.update('projects', [], rows => { rows.unshift(p); rows.splice(KEEP); }); this.audit.add({ actor: by, action: 'Project started', target: p.title }); this.emit(); this.run(p.id); return p;
  }
  resume(id) { const p = this.project(id); if (p.active) throw new Error('The team is already working on this.'); if (this.permissions.settings().paused) throw new Error('Golem is paused. Resume it first.'); this.change(id, x => { x.status = x.tasks.length ? 'working' : 'planning'; x.note = ''; x.result = ''; for (const t of x.tasks) if (t.status !== 'done') { t.status = 'todo'; t.error = ''; } }); this.run(id); }
  stop(id, note = 'You stopped it.') { const ctl = this.running.get(id); if (!ctl) return; ctl.note = note; ctl.abort(); const t = this.project(id).tasks.find(x => ['working', 'waiting'].includes(x.status)); if (t?.chatId) this.chats.stop(t.chatId); }
  stopAll(note = 'Golem was stopped.') { for (const id of [...this.running.keys()]) this.stop(id, note); }
  remove(id) { const p = this.project(id); this.stop(id); this.store.update('projects', [], rows => rows.filter(x => x.id !== id)); for (const c of [...p.tasks.map(t => t.chatId), p.chatId]) if (c) try { this.chats.remove(c); } catch { /* already gone */ } this.audit.add({ actor: 'owner', action: 'Project deleted', target: p.title }); this.emit(); }
  async plan(p, signal) {
    const crew = this.list().filter(a => a.id !== LEAD), r = await this.ai.json([{ role: 'system', content: this.chats.system(LEAD) + `\n\nSplit the owner's goal into 1 to ${MAX_TASKS} tasks for your team. Use as few as the goal needs. Each task must be something the agent can finish alone with tools or thinking. The team:\n${crew.map(a => `- ${a.id}: ${a.name}. ${a.role}`).join('\n')}\nReply with JSON only: {"tasks":[{"title":"short name","agent":"id from the list","brief":"exactly what to do and what to hand back"}]}` }, { role: 'user', content: p.goal }], { signal });
    const tasks = (Array.isArray(r?.tasks) ? r.tasks : []).filter(t => t && t.title && t.brief).slice(0, MAX_TASKS).map(t => ({ id: newId('t'), title: clip(String(t.title), 120), agent: crew.some(a => a.id === t.agent) ? t.agent : 'researcher', brief: clip(String(t.brief), 3000), status: 'todo', chatId: '', result: '', error: '' })); if (!tasks.length) throw new Error('The orchestrator could not split this up. Say a bit more about what you want.'); return tasks;
  }
  // One turn by one agent. Resolves with its answer, throws when it did not get one.
  async turn(p, agent, title, text, material, ctl, onChat) {
    ctl.signal.throwIfAborted(); const r = this.chats.send({ text, agent, project: p.id, title, material }); onChat(r.chat.id); const reply = await r.done;
    if (reply.stopped || ctl.signal.aborted) throw Object.assign(new Error('Stopped.'), { name: 'AbortError' }); if (reply.error) throw new Error(reply.error); if (!reply.text) throw new Error('The agent gave no answer.'); return reply.text;
  }
  async run(id) {
    if (this.running.has(id)) return; const ctl = new AbortController(); this.running.set(id, ctl); let title = '', outcome = 'done', note = '';
    try {
      let p = this.project(id); title = p.title; if (!p.tasks.length) { const tasks = await this.plan(p, ctl.signal); this.change(id, x => { x.tasks = tasks; x.status = 'working'; }); }
      for (const { id: tid } of this.project(id).tasks) {
        p = this.project(id); const t = p.tasks.find(x => x.id === tid); if (t.status === 'done') continue; const set = v => this.change(id, x => { const row = x.tasks.find(y => y.id === tid); if (row) Object.assign(row, v); });
        const material = p.tasks.filter(x => x.status === 'done').map(x => ({ title: `Result of "${x.title}" by ${x.agentName}`, text: clip(x.result, 6000) })); set({ status: 'working', error: '', started: nowIso() });
        try { const result = await this.turn(p, t.agent, t.title, `Project: ${p.title}\nThe owner's goal: ${p.goal}\n\nYour task: ${t.title}\n${t.brief}\n\nDo this task now and hand back the finished result. Do not ask questions; say what you assumed.`, material, ctl, chatId => set({ chatId })); set({ status: 'done', result, ended: nowIso() }); }
        catch (e) { if (ctl.signal.aborted || e.name === 'AbortError') { set({ status: 'todo' }); throw e; } set({ status: 'failed', error: clip(e.message, 300) }); throw e; }
      }
      p = this.project(id); const result = p.tasks.length === 1 ? p.tasks[0].result : await this.turn(p, LEAD, 'Summary: ' + p.title, `The team finished the project "${p.title}". The owner's goal was: ${p.goal}\n\nWrite the final result for the owner from the team's results in your notes. Put the answer first. Say what is still open or was not confirmed.`, p.tasks.map(t => ({ title: `Result of "${t.title}" by ${t.agentName}`, text: clip(t.result, 8000) })), ctl, chatId => this.change(id, x => { x.chatId = chatId; }));
      this.change(id, x => { x.status = 'done'; x.result = result; });
    } catch (e) { const stopped = ctl.signal.aborted || e.name === 'AbortError'; outcome = stopped ? 'stopped' : 'failed'; note = stopped ? ctl.note || 'It was stopped.' : clip(e.message, 300); this.change(id, x => { x.status = outcome; x.note = note; }); }
    finally { this.running.delete(id); this.emit(); }
    if (!title || !this.store.get('projects', []).some(x => x.id === id)) return; this.audit.add({ actor: 'agent', action: { done: 'Project finished', failed: 'Project got stuck', stopped: 'Project stopped' }[outcome], target: title, outcome, detail: note });
    if (outcome !== 'stopped') this.notices.add({ title: outcome === 'done' ? 'Your team finished: ' + title : 'Your team is stuck: ' + title, body: note, open: 'projects/' + id, source: 'Agent team', important: true });
  }
}
module.exports = { Team, BUILT_IN, LEAD };
