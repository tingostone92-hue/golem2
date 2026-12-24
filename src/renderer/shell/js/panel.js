// The right side: what Golem used for this answer, what it did, and what is waiting for an OK.
import { h, fill, icon, iconBtn, call, run, $, ago, badge, empty } from './lib.js';
import { state, on, nav, emit } from './state.js';
import { approvalCard, current } from './chat.js';
let own = null, ownEnd = null, tab = 'context', open = false, last = null, rows = null;
const OUT = { done: 'ok', failed: 'bad', blocked: 'warn', denied: 'warn', waiting: 'warn', stopped: 'warn', expired: 'warn' };
const WHO = { chat: 'Chat', owner: 'You', golem: 'Golem', automation: 'Automation', computer: 'Computer', proactive: 'Background', agent: 'Agent team', phone: 'Phone', gidbot: 'Gid Bot' };
export const auditRow = r => h('div.log', h('i.dot', { class: OUT[r.outcome] || '' }), h('div', h('div', r.action, r.target && h('span.muted', ' · ' + r.target)), h('div.muted.small', `${WHO[r.actor] || r.actor} · ${ago(r.t)}${r.outcome !== 'done' ? ' · ' + r.outcome : ''}`), r.detail && h('div.muted.small', r.detail), r.why && r.actor !== 'owner' && h('div.muted.small', 'Why it was allowed: ' + r.why), r.undo && /^Gid Bot/.test(r.why || '') && h('button.link.small', { onclick: run(async e => { const b = e.currentTarget; await call('undo:run', { id: r.undo }); b.replaceWith(h('span.muted.small', 'Undone')); }) }, 'Undo')));
const KIND = { lesson: ['classroom', 'From its lessons'], memory: ['memory', 'From memory'], document: ['file', 'From your documents'], web: ['research', 'From the web'], college: ['recruiting', 'From recruiting'], mail: ['mail', 'From email'], day: ['planner', 'Your day'] };
function contextTab() {
  const used = last?.used || [], src = (last?.steps || []).flatMap(s => s.sources || []);
  if (!used.length && !src.length) return empty(current.chat ? 'The last answer did not use anything from your memory or documents.' : 'When Golem answers, you can see here which memories, documents and pages it used.');
  const groups = Object.entries(KIND).map(([k, [ic, name]]) => { const x = used.filter(u => u.kind === k); return x.length && h('section', h('h3', icon(ic, 15), name), x.map(u => h('div.used', u.title))); });
  return h('div', groups, src.length > 0 && h('section', h('h3', icon('research', 15), 'Pages read'), src.map(s => h('div.used', h('a', { href: s.url, target: '_blank', rel: 'noopener noreferrer' }, s.title || s.url)))));
}
async function activityTab(box) { if (!rows) rows = await call('audit:list', { limit: 120 }); fill(box, ...(rows.length ? rows.slice(0, 120).map(auditRow) : [empty('Nothing yet. Everything Golem does is written down here.')]), h('button.link.pad', { onclick: () => nav.go('settings/activity') }, 'Search the full log')); }
export function draw() {
  const el = $('#panel'); el.hidden = !open; $('#app').classList.toggle('panel-open', open); $('#app').classList.toggle('panel-wide', open && !!own); if (!open) return;
  if (own) { if (own.parentNode !== el) fill(el, own); return; }
  const t = (id, label, ic, n) => h('button.tab', { class: tab === id ? 'on' : '', 'aria-pressed': String(tab === id), onclick: () => { tab = id; draw(); } }, icon(ic, 16), label, n > 0 && badge(n, 'count'));
  const body = h('div.panel-body');
  fill(el, h('div.panel-tabs', t('context', 'Context', 'knowledge'), t('activity', 'Activity', 'clock'), t('approvals', 'Approvals', 'shield', state.approvals.length), h('span.grow'), iconBtn('close', 'Close panel', () => toggle(false))), body);
  if (tab === 'context') body.append(contextTab()); else if (tab === 'activity') run(activityTab)(body); else body.append(...(state.approvals.length ? state.approvals.map(a => approvalCard(a, true)) : [empty('Nothing is waiting for your OK.')]));
}
// Something of its own in this place, such as a creation next to the chat. onend: called when it goes.
const dropOwn = () => { const end = ownEnd; own = ownEnd = null; end?.(); };
export function beside(el, onend) { if (own !== el) dropOwn(); own = el; ownEnd = onend; open = true; draw(); emit('panel', open); }
export function toggle(v = !open, which) { if (own) { dropOwn(); if (which) v = true; } open = v; if (which) tab = which; draw(); emit('panel', open); }
export const isOpen = () => open;
on('context', m => { last = m; if (open && tab === 'context') draw(); });
on('chat-open', c => { last = c?.messages.filter(m => m.role === 'assistant').at(-1) || null; if (open && tab === 'context') draw(); });
on('audit', r => { rows?.unshift(r); if (open && tab === 'activity') draw(); });
on('approvals', () => { if (open) draw(); });
