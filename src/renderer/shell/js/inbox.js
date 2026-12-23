// The inbox, in Email: every message in one list. Email from all accounts, what Golem has to say, and what the agents finished.
import { h, fill, icon, call, run, toast, dialog, stamp } from './lib.js';
import { state, on, nav, scope } from './state.js';
import { approvalCard } from './chat.js';
import { line, mailLine, when, KIND, searchBox } from './mail.js';
const FILTERS = [...Object.entries(KIND), ['golem', 'Golem']], DONE = { done: 'Done.', do: 'Done. It is in the planner.', later: 'Back in an hour.', snooze: 'I will remind you in 10 minutes.' };
const act = (n, a) => run(async () => { const r = await call('notices:act', { id: n.id, act: a }); toast(DONE[a], r?.undo ? { action: 'Undo', onaction: run(() => call('undo:run', { id: r.undo })) } : {}); });
const buttons = n => [n.proposal && !n.taken && [n.proposal.label, 'do', true], n.actions?.includes('done') && !n.read && ['Done', 'done', true], n.actions?.includes('done') && !n.read && ['Snooze', 'snooze'], !n.read && !n.actions?.length && ['In an hour', 'later']].filter(Boolean);
async function openNotice(n) {
  const todo = buttons(n).filter(b => b[1] !== 'later'); if (n.open && !todo.length) { call('notices:read', { id: n.id }); nav.go(n.open); return; }
  const v = await dialog({ title: n.title, body: [n.body && h('p', n.body), h('p.muted.small', [n.source || 'Golem', stamp(n.t)].join(' · ')), n.why && h('p.muted.small', 'Why: ' + n.why)], actions: [{ label: 'Close', value: 'read' }, n.open && { label: 'Open', value: 'open' }, ...todo.map(([label, a, main]) => ({ label, value: a, primary: main }))].filter(Boolean) });
  if (v === 'open') { call('notices:read', { id: n.id }); nav.go(n.open); } else if (v === 'read') { if (!todo.length) call('notices:read', { id: n.id }); } else if (v) act(n, v)();
}
export function inboxView(root) {
  const sc = scope(); let data = null, filter = '', query = '', found = null; const out = h('div.lines'), bar = h('div.toolbar'), q = searchBox({ out, typed: v => { query = v.toLowerCase(); found = null; draw(); }, hits: r => { found = r; draw(); } });
  root.append(h('div.mailpage', h('div.mail-head', h('h1', 'Inbox'), q), bar, out));
  const rows = () => {
    const by = new Map(state.notices.filter(n => /^(email\/open|inbox)\//.test(n.open || '')).map(n => [n.open.replace(/^(email\/open|inbox)\//, ''), n])), used = new Set(), list = [];
    for (const m of found || data?.items || []) { const n = by.get(`${m.account}/${m.threadId}`); if (n) used.add(n.id); list.push({ t: m.date, mail: true, kind: m.kind, hit: !!found, unread: m.labels.includes('UNREAD'), important: m.important || !!n?.important || data?.waiting.includes(m.id), text: `${m.from} ${m.to} ${m.subject} ${m.snippet}`, el: () => mailLine(m, data, { before: () => { if (n && !n.read) call('notices:read', { id: n.id }); }, account: (data?.accounts.length || 0) > 1 }) }); }
    for (const n of state.notices) if (!used.has(n.id)) list.push({ t: n.t, unread: !n.read, important: n.important, text: `${n.title} ${n.body} ${n.source}`, el: () => line({ title: 'To you, in Golem', mark: icon(n.kind === 'reminder' ? 'bell' : 'orb', 17), who: n.source || 'Golem', subject: n.title, text: n.body, date: n.until ? 'Snoozed' : when(n.t), unread: !n.read, go: () => openNotice(n), quick: buttons(n).map(([label, a]) => ({ label, icon: { do: 'check', done: 'check', later: 'clock', snooze: 'clock' }[a], run: act(n, a) })) }) });
    return list.filter(r => (!filter || (filter === 'important' ? r.important : filter === 'golem' ? !r.mail : r.kind === filter)) && (!query || r.hit || r.text.toLowerCase().includes(query))).sort((a, b) => b.t.localeCompare(a.t)).slice(0, 200);
  };
  const draw = () => {
    if (!out.isConnected) return; const list = rows(), boxes = data?.accounts.filter(a => a.caps.includes('mail.read')) || [], broken = boxes.filter(a => a.status === 'reconnect');
    fill(bar, h('div.chips', FILTERS.map(([id, label]) => h('button.chip', { class: filter === id ? 'on' : '', 'aria-pressed': String(filter === id), onclick: () => { filter = id; found = null; draw(); } }, label))), h('span.grow'), h('button.btn.sm', { onclick: run(async e => { const b = e.currentTarget; b.disabled = true; try { if (boxes.length) await call('mail:check'); await load(); toast('Up to date.'); } finally { b.disabled = false; } }) }, icon('retry', 15), 'Refresh'), state.notices.some(n => !n.read) && h('button.btn.sm', { title: 'Mark all updates from Golem as read', onclick: run(() => call('notices:read', { id: 'all' })) }, 'Mark read'), state.notices.length > 0 && h('button.btn.sm', { title: 'Clear the updates from Golem. Email stays.', onclick: run(async () => { await call('notices:clear'); toast('Updates cleared. Your email is untouched.'); }) }, 'Clear'));
    fill(out, state.approvals.length > 0 && !filter && h('div.waiting', h('p.muted.small', 'Waiting for your OK'), state.approvals.slice(0, 3).map(a => approvalCard(a, true)), state.approvals.length > 3 && h('button.link', { onclick: () => nav.go('approvals') }, `See all ${state.approvals.length}`)),
      broken.map(a => h('div.callout', a.kind === 'agentmail' ? 'AgentMail does not accept the saved key any more. ' : `Google ended the sign-in for ${a.email}. `, h('button.link', { onclick: () => nav.go('settings/accounts') }, 'Connect again'))), data && !boxes.length && h('div.callout', 'No email account is connected yet, so you only see messages from Golem and your agents. ', h('button.link', { onclick: () => nav.go('settings/accounts') }, 'Connect your email')),
      list.length ? list.map(r => r.el()) : h('div.empty', icon('inbox', 30), h('p', query ? found ? 'Nothing found.' : 'Nothing here. Press Enter to search all your email.' : filter ? 'Nothing here.' : 'You are all caught up.')));
  };
  const load = async () => { data = await call('mail:list', { folder: 'inbox' }); draw(); }; draw(); run(load)(); sc.on('mail', run(load)); sc.on('connections', run(load)); sc.on('notices', draw); sc.on('approvals', draw); return () => sc.end();
}
function approvalsView(root) { const draw = () => fill(root, h('div.page.narrow', h('div.page-head', h('div', h('h1', 'Approvals'), h('p.muted', 'Golem does nothing on this list until you allow it. Requests expire by themselves.'))), state.approvals.length ? state.approvals.map(a => approvalCard(a)) : h('div.empty', h('p', 'Nothing is waiting.')))); draw(); return on('approvals', draw); }
export function installInbox(addView) { addView('inbox', inboxView); addView('approvals', approvalsView); }
