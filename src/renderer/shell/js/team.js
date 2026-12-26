// The agent team: who is on it, writing to one of them, and the projects they work on.
import { h, fill, icon, call, run, toast, dialog, confirmBox, badge, empty, ago, page, plural, menu, iconBtn, select } from './lib.js';
import { state, nav, scope, emit } from './state.js';
import { current, show, send, approvalCard, chatView, loopMenu } from './chat.js';
import { pickAI, aiName } from './boost.js';
import { groupOf } from './groupchat.js';
import { loader } from './loaders.js';
const TITAN = 'titan', STATE = { open: ['Open'], planning: ['Planning', 'accent'], working: ['Working', 'accent'], done: ['Finished', 'ok'], failed: ['Stuck', 'bad'], stopped: ['Stopped', 'warn'], cancelled: ['Cancelled', 'warn'] }, TASK = { todo: ['clock', 'Waiting its turn'], working: ['', 'Working'], waiting: ['shield', 'Needs your OK'], done: ['check', 'Done'], failed: ['warning', 'Stuck'] };
const agent = id => state.team.agents.find(a => a.id === id), ready = () => { if (state.ai.ready) return true; nav.go('settings/ai'); toast('Choose an AI provider first.'); return false; };
// The departments, with the lead first. An agent the owner added works for both leads.
export const DEPARTMENTS = [['productivity', 'Productivity', 'School, grades, the calendar and scheduling. Apollo leads it.'], ['development', 'Development', 'Projects: research, writing, planning, code and getting things done. Titan leads it.']];
export const inDept = dept => state.team.agents.filter(a => a.dept === dept).sort((a, b) => b.leads - a.leads);
const listedAgents = () => [...DEPARTMENTS.flatMap(([d]) => inDept(d)), ...state.team.agents.filter(a => !a.dept)], leads = id => !!agent(id)?.leads;
export const stateBadge = p => badge(...(STATE[p.status] || STATE.stopped));

// Compose: a message straight to one agent, or a project for a lead and the team.
export async function compose(to = TITAN) {
  if (!ready()) return; let who = to, project = true; const list = h('div.people'), about = h('p.muted.small'), mode = h('div.seg'), text = h('textarea.input', { rows: 7, 'aria-label': 'Message' }), name = h('input.input', { maxLength: 80, placeholder: 'Leave empty and Golem names it', 'aria-label': 'Project name' }), named = h('label.field', 'Project name', name);
  const draw = () => {
    fill(list, listedAgents().map(a => h('button.person', { class: a.id === who ? 'on' : '', 'aria-pressed': String(a.id === who), onclick: () => { who = a.id; draw(); } }, icon(a.icon, 17), a.name))); const a = agent(who), lead = leads(who); about.textContent = a.role + '.'; mode.hidden = !lead; named.hidden = !(lead && project);
    fill(mode, [[true, 'Start a project'], [false, 'Just a message']].map(([v, l]) => h('button', { class: project === v ? 'on' : '', onclick: () => { project = v; draw(); } }, l))); text.placeholder = lead && project ? `What should the team get done? ${a.name} splits it up and hands it out.` : `Write to ${a.name}`;
  }; draw();
  const ok = await dialog({ title: 'New message', wide: true, body: [h('div.field', 'To', list), about, mode, named, text], actions: [{ label: 'Cancel', value: null }, { label: 'Send', primary: true, value: () => { if (text.value.trim().length < (leads(who) && project ? 5 : 1)) { toast('Write what you want first.', { bad: true }); return undefined; } return true; } }], onopen: () => text.focus() }); if (!ok) return;
  if (leads(who) && project) { await run(async () => { const p = await call('team:start', { title: name.value.trim(), goal: text.value.trim(), lead: who }); state.team = await call('team:get'); toast(`${agent(who).name} and the team are on it.`); nav.go('projects/' + p.id); })(); return; }
  show(null); current.agent = who; current.isPrivate = false; nav.go('chat'); send(text.value.trim());
}
export const newProject = (lead = TITAN) => compose(typeof lead === 'string' ? lead : TITAN);
// A new chat with one agent. The box says who it goes to.
export const contact = id => { show(null); current.agent = id; current.isPrivate = false; nav.go('chat'); };
// Gives back the id of the agent, or null when nothing was saved.
export const editAgent = async (a = {}) => {
  const name = h('input.input', { value: a.name || '', maxLength: 40, placeholder: 'For example Roblox helper' }), role = h('input.input', { value: a.role || '', maxLength: 120, placeholder: 'What it is for, in one line' }), text = h('textarea.input', { rows: 8, value: a.instructions || '', placeholder: 'How it should work' });
  return dialog({ title: a.id ? 'Change ' + a.name : 'Add an agent', wide: true, body: [h('label.field', 'Name', name), h('label.field', 'Job', role), h('label.field', 'Instructions', text), h('p.muted.small', 'It can use the same tools as Golem and asks you for the same things.')], actions: [{ label: 'Cancel', value: null }, { label: 'Save', primary: true, value: async () => { try { const saved = await call('team:save-agent', { ...(a.id ? { id: a.id } : {}), name: name.value.trim(), role: role.value.trim(), instructions: text.value.trim() }); state.team = await call('team:get'); emit('team', state.team); return saved.id; } catch (e) { toast(e.message, { bad: true }); return undefined; } } }], onopen: () => name.focus() });
};
const edit = a => run(() => editAgent(a));
const agentOptions = (a, e) => menu(e.currentTarget, [
  { label: 'Open locker', icon: 'shield', run: () => nav.go('group/agent/' + a.id) },
  !a.builtIn && { label: 'Change', icon: 'edit', run: () => edit(a) },
  !a.builtIn && { label: 'Remove', icon: 'trash', danger: true, run: run(async () => { if (await removeAgent(a)) { state.team = await call('team:get'); emit('team', state.team); } }) }
]);
// Lessons from the Classroom are not thrown away without asking.
export async function removeAgent(a) {
  const n = (await call('classroom:list')).agents.find(x => x.id === a.id)?.topics.length || 0, others = state.team.agents.filter(x => x.id !== a.id && !x.outside); let to = '';
  const pick = n && select('', [['', 'Delete them'], ...others.map(x => [x.id, 'Give them to ' + x.name])], v => { to = v; }, 'Its lessons');
  if (!await dialog({ title: `Remove ${a.name}?`, body: [h('p', 'Your chats with this agent stay. Its Classroom chat goes.'), n > 0 && h('label.field', `It learned ${plural(n, 'lesson')} in the Classroom. What should happen to them?`, pick)], actions: [{ label: 'Cancel', value: false }, { label: 'Remove', value: true, danger: true }] })) return false;
  await call('team:remove-agent', { id: a.id, ...(n ? to ? { lessons: 'move', to } : { lessons: 'delete' } : {}) }); return true;
}
function teamView(root) {
  const sc = scope(), out = h('div'); root.append(page('Agent team', 'Two teams with a lead each, and the staff around them. Write to anyone, or give a lead a project to hand out.', h('div.row', h('button.btn.primary', { onclick: () => newProject() }, icon('plus', 15), 'New project'), h('button.btn', { onclick: edit() }, 'Add an agent')), out));
  const draw = () => {
    const own = state.team.agents.filter(a => !a.dept), staff = state.team.staff || [];
    const cards = list => h('div.cards.team', list.map(a => { const busy = state.team.projects.filter(p => p.active).flatMap(p => p.tasks).find(t => t.agent === a.id && ['working', 'waiting'].includes(t.status)); return h('div.card.agent', h('div.row', h('span.node-ic', icon(a.icon, 18)), h('b.grow', a.name), a.leads && badge('Lead', 'accent'), iconBtn('more', 'Options for ' + a.name, e => agentOptions(a, e))), h('p.muted.small', a.role), busy ? h('p.small', loader(a.id), ' ' + busy.title) : h('p.muted.small', 'Free'), h('div.row', h('button.btn.sm', { onclick: () => contact(a.id) }, 'Message'), a.leads && h('button.btn.sm', { onclick: () => newProject(a.id) }, 'New project'))); }));
    const section = (title, about, list) => h('section.group', { 'aria-label': title }, h('h2', title), h('p.muted.small', about), list);
    fill(out, DEPARTMENTS.map(([d, title, about]) => section(title, about, cards(inDept(d)))), own.length > 0 && section('Your own agents', 'They work for both leads.', cards(own)),
      section('Staff', 'They work around the teams. High John, in the main chat, can ask either lead for you.', h('div.cards.team', staff.map(a => h('div.card.agent', h('div.row', h('span.node-ic', icon(a.icon, 18)), h('b.grow', a.name), iconBtn('more', 'Options for ' + a.name, e => agentOptions({ ...a, builtIn: true }, e))), h('p.muted.small', a.role), a.runs === 'scripts' ? h('p.muted.small', 'Works with scripts, without AI') : h('button.btn.sm', { onclick: () => contact(a.id) }, 'Message'))))));
  };
  draw(); sc.on('team', draw); return () => sc.end();
}

// ---- projects ----
const taskLine = t => { const [ic, word] = TASK[t.status] || TASK.todo; return h('div.task', { class: t.status }, ic ? icon(ic, 15) : loader(t.agent), h('div.grow', h('span', t.title), h('div.muted.small', `${t.agentName} · ${word}`)), t.chatId && h('button.link.small', { onclick: () => nav.go('chat/' + t.chatId) }, 'See the work')); };
const done = p => p.tasks.filter(t => t.status === 'done').length, progress = p => p.tasks.length ? `${done(p)} of ${plural(p.tasks.length, 'task')} done` : p.active ? `${p.leadName || 'The lead'} is making a plan` : '';
const crew = p => (p.members || []).map(m => agent(m)?.name).filter(Boolean).join(', ');
function projectsView(root, id) {
  if (id) return one(root, id); const sc = scope(), out = h('div');
  root.append(page('Projects', 'Agents working on one job together. Open one to see it or to write to them.', h('div.row', h('button.btn.primary', { onclick: () => newProject() }, icon('plus', 15), 'New project'), h('button.btn', { onclick: run(() => pickAI()) }, icon('orb', 15), 'AI for all projects')), out));
  const draw = () => {
    const live = state.team.projects.filter(p => p.active), old = state.team.projects.filter(p => !p.active);
    fill(out, live.length || old.length ? live.map(p => h('section.card.project', h('button.row', { onclick: () => nav.go('projects/' + p.id) }, h('b.grow', p.title), stateBadge(p)), h('p.muted.small', [crew(p), progress(p)].filter(Boolean).join(' · ')), p.tasks.filter(t => t.status !== 'done').map(taskLine))) : h('div.empty', icon('projects', 30), h('p', 'No projects yet. Give your team something to do.')),
      old.length > 0 && h('section.group', live.length > 0 && h('h2', 'Earlier projects'), old.map(p => h('button.item', { onclick: () => nav.go('projects/' + p.id) }, h('div.grow', h('b', p.title), h('div.muted.small', [crew(p), progress(p), ago(p.updated)].filter(Boolean).join(' · '))), stateBadge(p)))));
  }; draw(); sc.on('team', draw); return () => sc.end();
}
// One project is a conversation with the team: what they do on top, the messages, and the box to write to them again at any time.
function one(root, id) {
  const sc = scope(), work = h('div.work'), find = () => state.team.projects.find(x => x.id === id); let chat = null, end = null, gone = false, open = null;
  const draw = () => {
    if (gone) return; const p = find(); if (!p) { gone = true; end?.(); end = null; emit('top', {}); fill(root, h('div.page.narrow', empty('That project is gone.'), h('button.link', { onclick: () => nav.go('projects') }, 'All projects'))); return; }
    const mine = new Set([p.chatId, p.talkId, ...p.tasks.map(t => t.chatId)].filter(Boolean)), asks = state.approvals.filter(a => mine.has(a.ref?.chatId) && a.ref.chatId !== p.talkId), members = p.members || [];
    emit('top', { title: p.title, icon: 'projects', note: members.map(m => agent(m)?.name).filter(Boolean).join(', '), tools: [stateBadge(p), h('button.btn.sm.projai', { title: 'Which AI this project uses', onclick: run(() => pickAI(find())) }, icon('orb', 15), p.ai ? aiName(p.ai) : 'AI'), p.active ? h('button.btn.sm', { onclick: run(() => call('team:stop', { id })) }, icon('stop', 15), 'Stop') : ['stopped', 'failed'].includes(p.status) && h('button.btn.sm.primary', { onclick: run(() => call('team:resume', { id })) }, 'Continue'), chat && h('button.btn.sm', { title: 'Bring another agent into this project', onclick: e => loopMenu(e.currentTarget, chat, members) }, icon('team', 15), 'Loop in')],
      actions: e => { const room = groupOf(id); menu(e.currentTarget, [{ label: 'All projects', icon: 'projects', run: () => nav.go('projects') }, room && { label: 'Its group chat', icon: 'team', run: () => nav.go('group/' + room.id) }, !['done', 'cancelled'].includes(p.status) && { label: 'Cancel project', icon: 'close', run: run(async () => { if (await confirmBox('Cancel this project?', 'Nobody works on it any more. What was done and said is kept.', 'Cancel project', true)) await call('team:cancel', { id }); }) }, '-', { label: 'Delete', icon: 'trash', danger: true, run: run(async () => { if (await confirmBox('Delete this project?', 'Its tasks and everything said in it go too.', 'Delete', true)) { await call('team:remove', { id }); nav.go('projects'); } }) }]); } });
    const list = work.querySelector('details'); if (list) open = list.open; work.hidden = !p.tasks.length && !p.active && !asks.length && !p.note;
    fill(work, p.note && h('div.callout', p.note), asks.map(a => approvalCard(a, true)), (p.tasks.length > 0 || p.active) && h('details', { open: open ?? p.active }, h('summary', p.active && loader(p.leader), progress(p)), p.tasks.map(t => h('div', taskLine(t), t.error && h('p.badtext.small', t.error)))));
  };
  draw(); if (!gone) call('team:open', { id }).then(({ chatId }) => { if (gone || nav.current() !== 'projects/' + id) return; end = chatView(root, chatId, { above: work, ready: c => { chat = c; draw(); } }); }).catch(e => { toast(e.message, { bad: true }); nav.go('projects'); });
  sc.on('team', draw); sc.on('approvals', draw); return () => { gone = true; sc.end(); end?.(); };
}
export function installTeam(addView) { addView('team', teamView); addView('projects', projectsView); }
