'use strict';
const { s, id } = require('../core/schema.cjs'), { clip } = require('../core/util.cjs'), { Team } = require('./team.cjs');
function install({ core, on, ui }) {
  const team = core.team = new Team(core), byId = s.obj({ id: id() }), show = a => ({ id: a.id, name: a.name, icon: a.icon, role: a.role, builtIn: !!a.builtIn, instructions: a.builtIn ? '' : a.instructions }), state = () => ({ agents: team.list().map(show), projects: team.projects() });
  let timer = null; const tell = () => { clearTimeout(timer); timer = setTimeout(() => { if (!core.sentry.locked) ui.send('team', state()); }, 60); }; team.listeners.add(tell); core.permissions.listeners.add(tell);
  core.actions.add({ id: 'start_project', title: 'Start a project', about: 'Give the owner\'s agent team a bigger job with several parts. The orchestrator splits it into tasks and the agents work on them in the background. Only use it when the owner asked for the work.', scope: 'golem', level: 3, use: ['chat'], input: s.obj({ title: s.str({ min: 1, max: 80 }), goal: s.str({ min: 5, max: 6000, description: 'Everything the team needs to know, in full' }) }), summary: i => i.title, run: i => { const p = team.start({ ...i, by: 'chat' }); return { note: 'The team is on it', id: p.id, open: 'projects/' + p.id }; } })
    .add({ id: 'check_projects', title: 'Look at projects', about: 'See what the agent team is working on and what it finished.', scope: 'golem', level: 1, untrusted: true, use: ['chat'], input: s.obj({}), run: () => ({ projects: team.projects().slice(0, 10).map(p => ({ title: p.title, status: p.status, note: p.note, tasks: p.tasks.map(t => ({ title: t.title, agent: t.agentName, status: t.status })), result: clip(p.result, 2000) })) }) });
  on('team:get', s.none(), state);
  on('team:start', s.obj({ title: s.str({ max: 80, optional: true }), goal: s.str({ min: 5, max: 6000 }) }), v => team.start(v)); on('team:stop', byId, v => team.stop(v.id)); on('team:resume', byId, v => team.resume(v.id)); on('team:remove', byId, v => team.remove(v.id));
  on('team:save-agent', s.obj({ id: id({ optional: true }), name: s.str({ min: 1, max: 40 }), role: s.str({ min: 1, max: 120 }), instructions: s.str({ min: 1, max: 4000 }) }), v => team.saveAgent(v)); on('team:remove-agent', byId, v => team.removeAgent(v.id));
}
module.exports = { install };
