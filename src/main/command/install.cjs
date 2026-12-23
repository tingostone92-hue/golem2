'use strict';
// Gathers what the Command Center shows. Other parts add their own piece with core.command.add(id, fn).
const { s } = require('../core/schema.cjs'), { openTasks, openAssignments } = require('../core/golem-actions.cjs'), { localDate } = require('../core/util.cjs');
const WIDGETS = ['quick', 'alerts', 'agenda', 'tasks', 'school', 'mail', 'status', 'projects', 'recruiting', 'training', 'recent'];
function install({ core, on }) {
  const parts = new Map(); core.command = { add: (id, fn) => parts.set(id, fn) }; const { store, records, permissions, notices, audit, chats, research, computer } = core;
  core.command.add('agenda', () => { const snap = store.get('today', null), today = localDate(); return { date: today, dayType: snap?.date === today ? snap.dayType : '', bedtime: snap?.date === today ? snap.bedtime : '', events: (core.calendarEvents?.() || snap?.events || []).filter(e => e.day >= today).slice(0, 12), calendar: !!snap?.calendar || !!core.calendarEvents }; });
  core.command.add('tasks', () => openTasks(records, 7).slice(0, 14));
  core.command.add('school', () => { const snap = store.get('today', null); return { assignments: openAssignments(records, store).slice(0, 10), missing: snap?.school?.missing || [], tests: snap?.mathTests || [] }; });
  core.command.add('training', () => { const snap = store.get('today', null), today = localDate(); return { items: snap?.date === today ? snap.training.filter(i => !/^p/.test(i.key)).slice(0, 6) : [], streak: snap?.streak || 0, week: snap?.week || 0, tournaments: snap?.tournaments || [] }; });
  core.command.add('alerts', () => notices.list().filter(n => !n.read).slice(0, 8));
  core.command.add('status', () => ({ paused: permissions.settings().paused, approvals: permissions.pending(), working: [...chats.list().filter(c => chats.live.has(c.id)).map(c => ({ what: 'Answering: ' + c.title, open: 'chat/' + c.id })), ...research.list().filter(r => r.status === 'working').map(r => ({ what: 'Researching: ' + r.question, open: 'research/' + r.id })), ...(computer.s && !['idle', 'ended'].includes(computer.s.state) ? [{ what: 'On this computer: ' + computer.s.goal, open: 'computer' }] : []), ...(core.automations?.running?.() || [])] }));
  core.command.add('recent', () => audit.list({ limit: 40 }).filter(r => r.actor !== 'owner').slice(0, 7));
  core.command.add('projects', () => ({ research: research.list().slice(0, 4), projects: [...new Set(openTasks(records, 60).map(t => t.project).filter(Boolean))].map(p => ({ name: p, open: openTasks(records, 60).filter(t => t.project === p).length })), automations: core.automations?.brief?.() || [] }));
  on('command:get', s.none(), () => { const out = {}; for (const [id, fn] of parts) try { out[id] = fn(); } catch (e) { out[id] = { error: e.message }; } return { ...out, layout: { order: WIDGETS, hidden: [], wide: ['quick', 'alerts'], ...store.get('widgets', {}) } }; });
  on('command:layout', s.obj({ order: s.arr(s.str({ enum: WIDGETS }), { max: 20 }), hidden: s.arr(s.str({ enum: WIDGETS }), { max: 20 }), wide: s.arr(s.str({ enum: WIDGETS }), { max: 20 }) }), v => { store.set('widgets', v); });
  on('command:add-task', s.obj({ title: s.str({ min: 1, max: 200 }), date: s.str({ max: 10, pattern: /^\d{4}-\d{2}-\d{2}$/ }) }), v => core.actions.execute('add_task', v, { actor: 'owner' }));
  on('command:done', s.obj({ id: s.str({ min: 1, max: 80 }), occurrence: s.str({ max: 10, optional: true }) }), async ({ id, occurrence }) => core.actions.execute('change_task', { id, do: 'done', ...(occurrence ? { occurrence } : {}) }, { actor: 'owner' }));

}
module.exports = { install, WIDGETS };
