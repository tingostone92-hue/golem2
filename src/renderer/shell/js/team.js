// The agent team: who is on it, writing to one of them, and the projects they work on.
import { h, fill, icon, call, run, toast, dialog, confirmBox, badge, empty, ago, markdown, page, plural, menu, iconBtn } from './lib.js';
import { state, nav, scope } from './state.js';
import { current, show, send, approvalCard } from './chat.js';
const LEAD = 'orchestrator', STATE = { planning: ['Planning', 'accent'], working: ['Working', 'accent'], done: ['Finished', 'ok'], failed: ['Stuck', 'bad'], stopped: ['Stopped', 'warn'] }, TASK = { todo: ['clock', 'Waiting its turn'], working: ['', 'Working'], waiting: ['shield', 'Needs your OK'], done: ['check', 'Done'], failed: ['warning', 'Stuck'] };
const agent = id => state.team.agents.find(a => a.id === id), ready = () => { if (state.ai.ready) return true; nav.go('settings/ai'); toast('Choose an AI provider first.'); return false; };
export const stateBadge = p => badge(...(STATE[p.status] || STATE.stopped));

// Compose: a message straight to one agent, or a project for the whole team.
export async function compose(to = LEAD) {
  if (!ready()) return; let who = to, project = true; const list = h('div.people'), about = h('p.muted.small'), mode = h('div.seg'), text = h('textarea.input', { rows: 7, 'aria-label': 'Message' }), name = h('input.input', { maxLength: 80, placeholder: 'Leave empty and Golem names it', 'aria-label': 'Project name' }), named = h('label.field', 'Project name', name);
  const draw = () => {
    fill(list, state.team.agents.map(a => h('button.person', { class: a.id === who ? 'on' : '', 'aria-pressed': String(a.id === who), onclick: () => { who = a.id; draw(); } }, icon(a.icon, 17), a.name))); const a = agent(who), lead = who === LEAD; about.textContent = a.role + '.'; mode.hidden = !lead; named.hidden = !(lead && project);
    fill(mode, [[true, 'Start a project'], [false, 'Just a message']].map(([v, l]) => h('button', { class: project === v ? 'on' : '', onclick: () => { project = v; draw(); } }, l))); text.placeholder = lead && project ? 'What should the team get done? The orchestrator splits it up and hands it out.' : `Write to ${a.name}`;
  }; draw();
  const ok = await dialog({ title: 'New message', wide: true, body: [h('div.field', 'To', list), about, mode, named, text], actions: [{ label: 'Cancel', value: null }, { label: 'Send', primary: true, value: () => { if (text.value.trim().length < (who === LEAD && project ? 5 : 1)) { toast('Write what you want first.', { bad: true }); return undefined; } return true; } }], onopen: () => text.focus() }); if (!ok) return;
  if (who === LEAD && project) { await run(async () => { const p = await call('team:start', { title: name.value.trim(), goal: text.value.trim() }); state.team = await call('team:get'); toast('Your team is on it.'); nav.go('projects/' + p.id); })(); return; }
  show(null); current.agent = who; current.isPrivate = false; nav.go('chat'); send(text.value.trim());
}
export const newProject = () => compose(LEAD);
const chatWith = id => { if (!ready()) return; show(null); current.agent = id; current.isPrivate = false; nav.go('chat'); };
const edit = (a = {}) => run(async () => {
  const name = h('input.input', { value: a.name || '', maxLength: 40, placeholder: 'For example Roblox helper' }), role = h('input.input', { value: a.role || '', maxLength: 120, placeholder: 'What it is for, in one line' }), text = h('textarea.input', { rows: 8, value: a.instructions || '', placeholder: 'How it should work' });
  await dialog({ title: a.id ? 'Change ' + a.name : 'Add an agent', wide: true, body: [h('label.field', 'Name', name), h('label.field', 'Job', role), h('label.field', 'Instructions', text), h('p.muted.small', 'It can use the same tools as Golem and asks you for the same things.')], actions: [{ label: 'Cancel', value: null }, { label: 'Save', primary: true, value: async () => { try { await call('team:save-agent', { ...(a.id ? { id: a.id } : {}), name: name.value.trim(), role: role.value.trim(), instructions: text.value.trim() }); return true; } catch (e) { toast(e.message, { bad: true }); return undefined; } } }], onopen: () => name.focus() });
});
function teamView(root) {
  const sc = scope(), out = h('div.cards.team'); root.append(page('Agent team', 'Write to one of them, or give the orchestrator a project and it hands out the work.', h('div.row', h('button.btn.primary', { onclick: newProject }, icon('plus', 15), 'New project'), h('button.btn', { onclick: edit() }, 'Add an agent')), out));
  const draw = () => fill(out, state.team.agents.map(a => { const busy = state.team.projects.filter(p => p.active).flatMap(p => p.tasks).find(t => t.agent === a.id && ['working', 'waiting'].includes(t.status)); return h('div.card.agent', h('div.row', h('span.node-ic', icon(a.icon, 18)), h('b.grow', a.name), !a.builtIn && iconBtn('more', 'Options for ' + a.name, e => menu(e.currentTarget, [{ label: 'Change', icon: 'edit', run: edit(a) }, { label: 'Remove', icon: 'trash', danger: true, run: run(async () => { if (await confirmBox(`Remove ${a.name}?`, 'Your chats with this agent stay.', 'Remove', true)) await call('team:remove-agent', { id: a.id }); }) }]))), h('p.muted.small', a.role), busy ? h('p.small', h('span.spin'), ' ' + busy.title) : h('p.muted.small', 'Free'), h('button.btn.sm', { onclick: () => chatWith(a.id) }, 'Message')); }));
  draw(); sc.on('team', draw); return () => sc.end();
}

// ---- projects ----
const taskLine = t => { const [ic, word] = TASK[t.status] || TASK.todo; return h('div.task', { class: t.status }, ic ? icon(ic, 15) : h('span.spin'), h('div.grow', h('span', t.title), h('div.muted.small', `${t.agentName} · ${word}`)), t.chatId && h('button.link.small', { onclick: () => nav.go('chat/' + t.chatId) }, 'See the work')); };
const done = p => p.tasks.filter(t => t.status === 'done').length, progress = p => p.tasks.length ? `${done(p)} of ${plural(p.tasks.length, 'task')} done` : p.active ? 'The orchestrator is making a plan' : '';
function projectsView(root, id) {
  const sc = scope(), out = h('div'); if (id) { root.append(h('div.page.narrow', out)); const draw = () => one(out, id); draw(); sc.on('team', draw); sc.on('approvals', draw); return () => sc.end(); }
  root.append(page('Projects', 'What your agent team is working on right now.', h('div.row', h('button.btn.primary', { onclick: newProject }, icon('plus', 15), 'New project')), out));
  const draw = () => {
    const live = state.team.projects.filter(p => p.active), old = state.team.projects.filter(p => !p.active);
    fill(out, live.length ? live.map(p => h('section.card.project', h('button.row', { onclick: () => nav.go('projects/' + p.id) }, h('b.grow', p.title), stateBadge(p)), h('p.muted.small', progress(p)), p.tasks.filter(t => t.status !== 'done').map(taskLine))) : h('div.empty', icon('projects', 30), h('p', 'No active tasks. Give your team something to do.')),
      old.length > 0 && h('details.group', h('summary', `Earlier projects (${old.length})`), old.map(p => h('button.item', { onclick: () => nav.go('projects/' + p.id) }, h('div.grow', h('b', p.title), h('div.muted.small', [progress(p), ago(p.updated)].filter(Boolean).join(' · '))), stateBadge(p)))));
  }; draw(); sc.on('team', draw); return () => sc.end();
}
function one(out, id) {
  const p = state.team.projects.find(x => x.id === id); if (!p) { fill(out, empty('That project is gone.'), h('button.link', { onclick: () => nav.go('projects') }, 'All projects')); return; } const chats = new Set([p.chatId, ...p.tasks.map(t => t.chatId)].filter(Boolean)), asks = state.approvals.filter(a => chats.has(a.ref?.chatId));
  fill(out, h('button.link.small', { onclick: () => nav.go('projects') }, 'All projects'), h('div.page-head', h('div', h('h1', p.title), h('p.muted', progress(p))), h('div.row', stateBadge(p), p.active ? h('button.btn.sm', { onclick: run(() => call('team:stop', { id })) }, icon('stop', 15), 'Stop') : p.status !== 'done' && h('button.btn.sm.primary', { onclick: run(() => call('team:resume', { id })) }, 'Continue'), h('button.btn.sm.danger', { onclick: run(async () => { if (await confirmBox('Delete this project?', 'Its tasks and the agents\' chats about it go too.', 'Delete', true)) { await call('team:remove', { id }); nav.go('projects'); } }) }, 'Delete'))),
    p.note && h('div.callout', p.note), asks.map(a => approvalCard(a, true)), p.result && h('section.group', h('h2', 'Result'), h('div.doc.open', markdown(p.result))), p.tasks.length > 0 && h('section.group', h('h2', 'Tasks'), p.tasks.map(t => h('div', taskLine(t), t.error && h('p.badtext.small', t.error)))), h('section.group', h('h2', 'What you asked for'), h('p.plain', p.goal), h('p.muted.small', 'Started ' + ago(p.created))));
}
export function installTeam(addView) { addView('team', teamView); addView('projects', projectsView); }
