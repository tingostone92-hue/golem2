// Productivity brings assignment chats and the work already recorded by the agent team together.
import { h, fill, icon, iconBtn, badge, empty, ago, page, call, run, plural } from './lib.js';
import { state, nav, scope } from './state.js';
import { inDept } from './team.js';
import { groupOf, groupRooms, groupView } from './groupchat.js';
import { loader } from './loaders.js';
import { researchWith } from './research-with.js';

const when = task => task.ended || task.started || task.projectUpdated;
const time = task => Date.parse(when(task) || '') || 0;
const status = task => {
  if (task.projectStatus === 'cancelled' && !['done', 'failed'].includes(task.status)) return ['Cancelled', 'warn'];
  if (task.projectStatus === 'stopped' && !['done', 'failed'].includes(task.status)) return ['Stopped', 'warn'];
  return ({
    todo: ['Waiting', ''],
    working: ['Working', 'accent'],
    waiting: ['Needs your OK', 'warn'],
    done: ['Done', 'ok'],
    failed: ['Stuck', 'bad']
  }[task.status] || ['Waiting', '']);
};
const tasks = () => state.team.projects.flatMap(project => project.tasks.map(task => ({
  ...task, projectId: project.id, projectTitle: project.title, projectStatus: project.status, projectUpdated: project.updated
}))).filter(task => mine(task.agent)).sort((a, b) => time(b) - time(a));
const agents = () => inDept('productivity'), mine = id => agents().some(agent => agent.id === id);
// Its own projects, and any other one in which somebody of this team has a task.
const ours = project => project.lead === 'orchestrator' || project.tasks.some(task => mine(task.agent));
const activeProject = task => ['planning', 'working'].includes(task.projectStatus);
const projectRoom = id => groupOf(id);

export function productivityList(link, heading) {
  const projects = [...state.team.projects].sort((a, b) => Date.parse(b.updated) - Date.parse(a.updated));
  const chats = projects.map(p => ({ project: p, room: projectRoom(p.id) })).filter(x => x.room && ours(x.project));
  const rows = chats.slice(0, 30).map(({ project, room }) => link(`productivity/chat/${room.id}`, project.title, 'projects', {
    on: nav.current() === `productivity/chat/${room.id}`
  }));
  return [
    heading('Productivity'),
    link('productivity', 'Assignment chats', 'team', { on: nav.current() === 'productivity' }),
    link('productivity/missions', 'Missions', 'planner'),
    link('productivity/notes', 'Research notes', 'research'),
    heading('Assignments'),
    rows.length ? rows : h('p.none', 'Assignment chats show up here when a project starts.'),
    heading('Agents'),
    agents().map(agent => link(`productivity/agent/${agent.id}`, agent.name, agent.icon, {
      on: nav.current() === `productivity/agent/${agent.id}`
    }))
  ];
}

function chatsPage(root) {
  const sc = scope(), out = h('div.cards');
  const draw = () => {
    const rooms = new Map(groupRooms().map(room => [room.project, room]));
    const projects = [...state.team.projects].sort((a, b) => Date.parse(b.updated) - Date.parse(a.updated));
    const rows = projects.map(project => ({ project, room: rooms.get(project.id) })).filter(x => x.room && ours(x.project));
    fill(out, rows.length ? rows.map(({ project, room }) => {
      const active = ['planning', 'working'].includes(project.status);
      return h('button.card.pick', { onclick: () => nav.go(`productivity/chat/${room.id}`) },
        h('div.row', h('b.grow', project.title), badge(active ? 'In progress' : project.status === 'done' ? 'Finished' : 'Cancelled', active ? 'accent' : project.status === 'done' ? 'ok' : 'warn')),
        h('p.muted.small', project.goal),
        h('p.muted.small', `${project.tasks.length} ${project.tasks.length === 1 ? 'mission' : 'missions'} · ${ago(project.updated)}`),
        h('span.link.small', 'Open assignment chat'));
    }) : empty('Assignment chats will appear here when the agent team starts a project. A separate chat is kept for each project.'));
  };
  root.append(page('Productivity', 'Assignment chats with your agent team, kept separate for each project.', out));
  draw(); sc.on('team', draw); sc.on('groupchat', draw);
  return () => sc.end();
}

function missionCard(task) {
  const [label, tone] = status(task), room = projectRoom(task.projectId);
  return h('article.card.mission',
    h('div.row', icon('team', 17), h('b.grow', task.title), badge(label, tone)),
    h('p.muted.small', `${task.agentName || state.team.agents.find(a => a.id === task.agent)?.name || task.agent} · ${task.projectTitle}`),
    when(task) && h('p.muted.small', ago(when(task))),
    task.error && h('p.badtext.small', task.error),
    task.result && h('details', h('summary', 'Mission result'), h('p.mission-result', task.result)),
    room && h('button.btn.sm', { onclick: () => nav.go(`productivity/chat/${room.id}`) }, 'Open assignment chat'));
}

function missionsPage(root) {
  const sc = scope(), out = h('div');
  const draw = () => {
    const all = tasks();
    const active = all.filter(task => activeProject(task) && ['working', 'waiting', 'todo'].includes(task.status));
    const recent = all.filter(task => !activeProject(task) || !['working', 'waiting', 'todo'].includes(task.status));
    const agentRows = agents().map(agent => {
      const history = all.filter(task => task.agent === agent.id), current = history.find(task => activeProject(task) && ['working', 'waiting'].includes(task.status)), latest = history[0];
      const mission = current || latest;
      return h('button.card.pick', { onclick: () => nav.go(`productivity/agent/${agent.id}`) },
        h('div.row', icon(agent.icon, 17), h('b.grow', agent.name), current?.status === 'working' && loader(agent.id), current && badge(current.status === 'waiting' ? 'Needs your OK' : 'Working now', current.status === 'waiting' ? 'warn' : 'accent')),
        h('p.muted.small', mission ? `${current ? 'Current' : 'Most recent'}: ${mission.title} · ${mission.projectTitle}` : 'No recorded missions yet.'));
    });
    fill(out,
      h('section.group', h('h2', 'Agents and current missions'), agentRows.length ? h('div.cards', agentRows) : empty('No agents are available.')),
      h('section.group', h('h2', 'In progress'), active.length ? h('div.cards', active.map(missionCard)) : empty('No agent missions are active right now.')),
      h('section.group', h('h2', 'Recent missions'), recent.length ? h('div.cards', recent.slice(0, 30).map(missionCard)) : empty('Completed missions and their results will appear here.')),
      h('section.callout.mission-note',
        h('b', 'What works by itself, and what not yet'),
        h('p', 'Golem checks whether work is turned in, and tells you about new assignments and grades. You see that in School. RubricChaser keeps rubrics, GradeBot checks your work against them, and your targets are on the page of each assignment there. This page shows the work your agents did in projects.')));
  };
  root.append(page('Missions', 'A read-only view of the work your agents have actually been assigned.', out));
  draw(); sc.on('team', draw); sc.on('groupchat', draw);
  return () => sc.end();
}

function agentPage(root, id) {
  const sc = scope(), head = h('div.page-head'), out = h('div');
  const draw = () => {
    const agent = agents().find(a => a.id === id);
    if (!agent) {
      fill(head);
      fill(out, empty('That agent is no longer on the team.'));
      return;
    }
    const history = tasks().filter(task => task.agent === id).slice(0, 10);
    fill(head, h('div', h('h1', agent.name), h('p.muted', agent.role)));
    fill(out,
      h('section.group', h('h2', 'Current mission'), (() => {
        const current = history.find(task => activeProject(task) && ['working', 'waiting'].includes(task.status));
        return current ? h('div.cards', missionCard(current)) : empty('No mission is currently running for this agent.');
      })()),
      h('section.group', h('h2', 'Last 10 missions'), history.length ? h('div.cards', history.map(missionCard)) : empty('This agent has no recorded project missions yet.')));
  };
  root.append(h('div.page', head, out));
  draw(); sc.on('team', draw); sc.on('groupchat', draw);
  return () => sc.end();
}

// What was kept while researching, by topic, and a way to start.
function notesPage(root) {
  const out = h('div'), box = h('input.input', { maxLength: 80, 'aria-label': 'Topic to research', placeholder: 'What do you want to find out about?' }), go = () => { const t = box.value.trim(); if (t) researchWith(t); };
  const draw = run(async () => { const all = await call('topics:list'); fill(out, all.length ? all.map(({ topic, rows }) => h('section.group', h('div.row.between', h('h2', topic, ' ', badge(rows.length)), h('button.btn.sm', { onclick: () => researchWith(topic) }, 'Research more')), rows.map(n => h('div.item', h('button.grow', { onclick: () => nav.go('knowledge/library/' + n.id) }, h('b', n.title), h('div.muted.small', n.preview), h('div.muted.small', [ago(n.created), n.sources && plural(n.sources, 'source')].filter(Boolean).join(', '))), iconBtn('trash', 'Delete this note', run(async () => { await call('topics:remove', { id: n.id }); draw(); })))))) : empty('Nothing yet. Research a topic with Chronos, and press Save to notes under an answer you want to keep.')); });
  root.append(page('Research notes', 'Chronos looks things up with you in the browser. What you keep is here, with its sources.', h('form.row', { onsubmit: e => { e.preventDefault(); go(); } }, box, h('button.btn.primary', { type: 'submit' }, icon('research', 15), 'Research with Chronos')), out)); draw(); return () => {};
}

function productivityView(root, where) {
  const parts = (where || '').split('/');
  if (parts[0] === 'chat' && parts[1]) return groupView(root, parts.slice(1).join('/'));
  if (parts[0] === 'missions') return missionsPage(root);
  if (parts[0] === 'notes') return notesPage(root);
  if (parts[0] === 'agent' && parts[1]) return agentPage(root, parts[1]);
  return chatsPage(root);
}

export function installProductivity(addView) { addView('productivity', productivityView); }
