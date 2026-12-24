// The lockers: one page for each agent with what it may do, its AI, its instructions and what it did last. Only the owner changes them.
import { h, fill, icon, call, run, toast, badge, empty, ago, stamp, toggle, select, row } from './lib.js';
import { nav, scope } from './state.js';
import { pickAI } from './boost.js';
export const extras = []; // parts that only some agents have: (locker, tools) => element
const group = (title, ...kids) => h('section.group', h('h2', title), ...kids), lock = why => h('p.muted.small.locked', icon('lock', 13), ' ' + why);
const OUT = { done: 'Done', blocked: 'Not allowed', failed: 'Failed', stopped: 'Stopped', waiting: 'Asked you', approved: 'Allowed', denied: 'Not allowed', expired: 'Not answered', used: 'Allowed' };

export function agentsView(root) {
  const sc = scope(), out = h('div.cards.team'); root.append(h('div.page', h('div.page-head', h('div', h('h1', 'Agents and their lockers'), h('p.muted', 'Open a locker to see what an agent may do and to change it. Only you can change a locker. A locker can take something away, never give more than Golem\'s own permissions allow.'))), out));
  const draw = run(async () => { const list = await call('lockers:list'); fill(out, list.map(a => h('button.card.agent', { data: { id: a.id }, onclick: () => nav.go('group/agent/' + a.id) }, h('div.row', h('span.node-ic', icon(a.icon, 18)), h('b.grow', a.name), a.off ? badge('Off', 'warn') : badge(a.runs === 'AI' ? 'AI' : a.runs === 'scripts' ? 'Scripts' : 'Outside')), h('p.muted.small', a.role), h('p.small', a.now)))); });
  draw(); sc.on('lockers', draw); sc.on('team', draw); return () => sc.end();
}

export function lockerView(root, id, person) {
  const sc = scope(), out = h('div.page.narrow.locker'); let d = null, open = new Set(); root.append(out);
  const save = (v, quiet) => run(async () => { try { d = await call('lockers:change', { who: id, ...v }); if (!quiet) toast('Saved.'); } finally { draw(); } })();
  const set = next => { d = next; draw(); }, again = async () => { d = await call('lockers:get', { who: id }); draw(); };
  const fold = (key, title, ...kids) => h('details', { open: open.has(key), ontoggle: e => { if (e.target.open) open.add(key); else open.delete(key); } }, h('summary', title), ...kids);
  const draw = () => {
    if (!d || !out.isConnected) return; const at = document.activeElement?.getAttribute?.('aria-label'), tools = Object.groupBy ? Object.groupBy(d.tools, t => t.scope) : d.tools.reduce((a, t) => ({ ...a, [t.scope]: [...(a[t.scope] || []), t] }), {}), extra = h('textarea.input', { rows: 4, maxLength: 4000, value: d.extra, 'aria-label': 'Your extra instructions', placeholder: 'For example: keep answers short' }), own = h('textarea.input', { rows: 7, maxLength: 4000, value: d.instructions, 'aria-label': 'Its instructions' }), nav2 = where => () => nav.go(where);
    fill(out, h('button.link.small', { onclick: nav2('group/agents') }, 'All agents'),
      h('div.page-head', h('div', h('h1', d.name), h('p.muted', d.role), h('p.small', 'Its color: ', person(id), ' · ', d.runs === 'AI' ? 'Runs on AI' : d.runs === 'scripts' ? 'Runs on scripts, without AI' : 'Not part of Golem, runs in its own app'))),
      group('Now', row(d.now, d.off ? 'It does nothing and nobody can give it work' : 'What it is doing right now', d.locked.off ? '' : toggle(!d.off, v => save({ off: !v }), 'Switched on')), d.locked.off && lock(d.locked.off)),
      ...extras.map(fn => fn(d, { group, lock, row, toggle, set, again, fold })),
      d.areas.length > 0 && group('What it may do', h('p.muted.small', 'The highest kind of step for each area. Golem\'s main permissions stay the upper limit, and risky steps always ask.'), d.areas.map(a => row(a.label, `Golem's main permission: ${['suggest only', 'reading', 'drafts', 'changes that can be undone'][a.main] || 'reading'}. Anything above it asks you.`, d.locked.areas ? h('span.muted', d.names[a.level]) : select(String(a.level), d.names.map((n, i) => [String(i), n]), v => save({ area: a.id, level: +v }), a.label))), d.locked.areas && lock(d.locked.areas),
        d.tools.length > 0 && fold('tools', `Its tools (${d.tools.filter(t => t.on).length} of ${d.tools.length} allowed)`, Object.entries(tools).map(([s, list]) => h('div.toolset', h('b.small', d.areas.find(a => a.id === s)?.label || s), list.map(t => row(t.title, '', toggle(t.on, v => save({ tool: t.id, allow: v }, true), t.title)))))) ),
      group('Its settings', d.runs === 'AI' && row('AI', d.aiLabel || 'The same as before: Golem\'s own AI in chats, and the AI for projects in projects', h('button.btn.sm', { onclick: run(async () => { if (await pickAI({ who: id, title: d.name, ai: d.ai })) again(); }) }, 'Change')), d.locked.ai && lock(d.locked.ai),
        d.locked.quiet ? lock(d.locked.quiet) : row('Notifications', 'When off, its messages only go into the list. Questions that need your yes always show.', toggle(!d.quiet, v => save({ quiet: !v }), 'Notifications')),
        d.instructions && (d.builtIn ? [fold('core', 'Its core instructions', h('p.callout.small', d.instructions)), lock('The core instructions of a built-in agent are part of Golem and keep it safe, so they cannot be changed.')] : h('div.field', 'Its instructions', own, h('div', h('button.btn.sm', { onclick: run(async () => { set(await call('lockers:instruct', { who: id, text: own.value.trim() })); toast('Saved.'); }) }, 'Save instructions')))),
        d.locked.extra ? lock(d.locked.extra) : d.runs === 'AI' && h('div.field', 'Your extra instructions', extra, h('div', h('button.btn.sm', { onclick: () => save({ extra: extra.value }) }, 'Save')))),
      group('Memory', d.memoryText && h('p.small', d.memoryText), d.locked.memory ? lock(d.locked.memory) : d.runs === 'AI' && row('May read your memory', 'What Golem remembers about you', toggle(d.memory, v => save({ memory: v }), 'May read your memory'))),
      group('Latest approvals', d.asked.length ? d.asked.map(a => h('div.item', h('div.grow', h('b', a.title), h('div.muted.small', [a.summary, stamp(a.at)].filter(Boolean).join(' · '))), badge((OUT[a.status] || a.status) + (a.by === 'gidbot' ? ' by Gid Bot' : '')))) : h('p.muted.small', 'It has not asked for anything yet.')),
      group('Latest activity', d.last.length ? d.last.map(a => h('div.item', h('div.grow', h('b', a.action), h('div.muted.small', [a.target, ago(a.t)].filter(Boolean).join(' · '))), badge(OUT[a.outcome] || a.outcome))) : h('p.muted.small', 'Nothing yet.')),
      group('Changes to this locker', d.past.length ? d.past.map((p, i) => h('div.item', h('div.grow', h('span', p.what), h('div.muted.small', stamp(p.t) + (p.undone ? ' · Undone' : ''))), !p.undone && h('button.btn.sm', { 'aria-label': 'Undo change ' + (i + 1), onclick: run(async () => { set(await call('lockers:undo', { who: id, id: p.id })); toast('Undone.'); }) }, 'Undo'))) : h('p.muted.small', 'You have not changed anything.')));
    if (at) [...out.querySelectorAll('[aria-label]')].find(x => x.getAttribute('aria-label') === at)?.focus({ preventScroll: true });
  };
  again().catch(e => { fill(out, empty(e.message), h('button.link', { onclick: () => nav.go('group/agents') }, 'All agents')); });
  let timer = null; const soon = () => { clearTimeout(timer); if (!out.contains(document.activeElement) || !/^(TEXTAREA|INPUT|SELECT)$/.test(document.activeElement.tagName)) timer = setTimeout(() => { again().catch(() => {}); }, 400); }; sc.on('team', soon); sc.on('lockers', soon); return () => { clearTimeout(timer); sc.end(); };
}

// ---- what only some of them have ----
const money = v => v > 0 && v < 0.01 ? 'less than 1 cent' : '$' + v.toFixed(2), many = n => n.toLocaleString('en-US');
extras.push((d, { group, row, toggle, set }) => d.shared && group('Shared memory with Gid Bot', h('p.small', 'Chronos can keep the Group Chat in your Supermemory, in a place of its own called "crew". Only Chronos writes there and only Gid Bot can also read it. Keys, passwords and sign-in codes are taken out before anything leaves this PC.'),
  h('p.small', `Expected use: about ${many(d.shared.month.tokens)} tokens a month, which is ${money(d.shared.month.dollars)} of the $${d.shared.free} that the free plan gives each month. ${d.shared.waiting ? `The ${many(d.shared.waiting)} messages that wait now cost ${money(d.shared.now.dollars)} once.` : ''} Golem never uses more than $${d.shared.cap} a month here.`),
  row('Send the Group Chat there', d.shared.connected ? d.shared.on ? `${many(d.shared.used.tokens)} tokens this month${d.shared.waiting ? `, ${many(d.shared.waiting)} messages wait` : ''}` : 'Off. Nothing is sent.' : 'Connect Supermemory first, in Systems, Accounts.', toggle(d.shared.on, v => run(async () => { try { set(await call('lockers:set', { who: d.id, key: 'shared', on: v })); } catch (e) { set(d); throw e; } })(), 'Send the Group Chat there')), d.shared.error && h('p.small.locked', d.shared.error)));
extras.push((d, { group, row, toggle, set, again }) => {
  if (!d.post) return null; const p = d.post, to = h('input.input', { type: 'email', value: p.address, maxLength: 254, 'aria-label': 'Your own email address', placeholder: 'you@example.com' });
  return group('Its inbox', h('p.small', h('b', p.inbox), '. It writes only to your own address, and it acts only on mail that really comes from there. Switching it on is your yes to exactly these emails.'),
    h('div.field', 'Your own email address, the same for Chronos, Gid Bot and Eshu', h('div.withbtn', to, h('button.btn.sm', { onclick: run(async () => { await call('crew:address', { address: to.value.trim() }); toast('Saved.'); await again(); }) }, 'Save address'))),
    row('Use this inbox', p.problem || p.error || (p.on ? `Works${p.checked ? ', last looked ' + ago(p.checked) : ''}${p.waiting ? `, ${p.waiting} waiting to be sent` : ''}` : 'Off. No email is sent or read.'), toggle(p.on, v => run(async () => { try { set(await call('lockers:set', { who: d.id, key: 'inbox', on: v })); } catch (e) { set(d); throw e; } })(), 'Use this inbox')));
});
