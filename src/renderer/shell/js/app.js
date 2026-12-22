// The window: sidebar, top bar, moving between views, shortcuts, lock screen.
import { h, fill, icon, iconBtn, call, run, toast, dialog, menu, $, ago } from './lib.js';
import { state, on, emit, nav } from './state.js';
import { startFrame, showFrame, hideFrame } from './host.js';
import * as chat from './chat.js';
import * as panel from './panel.js';
import { settingsView, setPref, removeOld } from './settings.js';
import { knowledgeView } from './knowledge.js';
import { setupView } from './setup.js';
import { installFeatures } from './features.js';

const VIEWS = { chat: chat.chatView, search: chat.searchView, settings: settingsView, knowledge: knowledgeView, notices: noticesView, approvals: approvalsView };
// id, label, icon, where it leads, group
export const TABS = [
  ['chat', 'New', 'plus', 'chat', 'main'], ['search', 'Search', 'search', 'search', 'main'], ['knowledge', 'Knowledge', 'knowledge', 'knowledge', 'main'],
  ['home', 'Golem Home', 'orb', 'tab/home', 'mine'], ['lacrosse', 'Lacrosse HQ', 'lacrosse', 'tab/lacrosse', 'mine'], ['basketball', 'Basketball', 'basketball', 'tab/basketball', 'mine'], ['school', 'School', 'school', 'tab/school', 'mine'], ['grades', 'Grades', 'grades', 'tab/grades', 'mine'], ['planner', 'Planner', 'planner', 'tab/planner', 'mine'],
  ['wba', 'WBA Investor', 'invest', 'tab/wba', 'mine'], ['food', 'Food', 'food', 'tab/baking', 'mine'], ['cars', 'Cars', 'cars', 'tab/cars', 'mine'], ['krillion', 'Krillion', 'krillion', 'tab/krillion', 'mine'], ['workspace', 'Projects', 'projects', 'tab/workspace', 'mine'], ['awards', 'Highlights', 'medal', 'tab/recruiting', 'mine']
];
const TITLES = { 'tab/memory-tree': 'Memory Tree', 'tab/golem-settings': 'Classic screens', 'tab/syslog': 'System Log', settings: 'Settings', notices: 'Notifications', approvals: 'Approvals', search: 'Search', knowledge: 'Knowledge' };
// Other parts of Golem add their own view and sidebar tab with this.
export function addView(id, { label, icon: ic, view, after = 'search', bar = true }) { VIEWS[id] = view; TITLES[id] = label; if (bar) TABS.splice(TABS.findIndex(t => t[0] === after) + 1, 0, [id, label, ic, id, 'main']); }

// ---- moving around ----
let route = '', stop = null; const past = [], ahead = [];
nav.current = () => route;
nav.go = (to, { quiet = false, back = false } = {}) => {
  if (!to) return; if (to.startsWith('tab/') && to !== route) $('.popmenu')?.remove();
  if (to !== route && !back && route) { past.push(route); if (past.length > 60) past.shift(); ahead.length = 0; }
  route = to; if (quiet) { sidebar(); return; }
  stop?.(); stop = null; const main = $('#main'), [id, ...rest] = to.split('/');
  fill(main); main.scrollTop = 0;
  if (id === 'tab') { main.hidden = true; const view = rest[0]; top({ title: TITLES[to] || TABS.find(t => t[3] === to)?.[1] || 'Golem' }); run(showFrame)(view); }
  else { hideFrame(); main.hidden = false; const view = VIEWS[id]; if (!view) { nav.go('chat'); return; } if (id !== 'chat') top({ title: TITLES[id] || TABS.find(t => t[0] === id)?.[1] || 'Golem' }); try { stop = view(main, rest.join('/') || undefined) || null; } catch (e) { toast(e.message, { bad: true }); } }
  sidebar();
};
nav.chat = text => { chat.show(null); nav.go('chat'); setTimeout(() => { if (state.ai.ready) chat.send(text); else chat.focusBox(text); }, 0); };
nav.voice = () => emit('voice');
const go = dir => { const from = dir < 0 ? past : ahead, to = from.pop(); if (!to) return; (dir < 0 ? ahead : past).push(route); nav.go(to, { back: true }); };

// ---- top bar ----
let topInfo = {};
function top(info) {
  topInfo = info; const n = state.notices.filter(x => !x.read).length;
  fill($('#top'), info.icon && icon(info.icon, 17), h('b.title', info.title), info.actions && iconBtn('more', 'More', info.actions), h('span.grow'), h('div.extra'),
    state.permissions.paused && h('button.badge.warn', { onclick: () => nav.go('settings/permissions') }, 'Paused'),
    state.approvals.length > 0 && h('button.badge.gold', { onclick: () => panel.toggle(true, 'approvals') }, icon('shield', 14), `${state.approvals.length} to approve`),
    h('span.belled', iconBtn('bell', 'Notifications', () => nav.go('notices')), n > 0 && h('i')), iconBtn('panel', 'Details', () => panel.toggle(), panel.isOpen() ? 'on' : ''));
  emit('top-ready', $('#top .extra'));
}
on('top', top); on('panel', () => top(topInfo));

// ---- sidebar ----
const shut = new Set(JSON.parse(sessionStorage.getItem('shut') || '[]'));
export function orderedTabs(all = false) { const { sidebar: order = [], hidden = [] } = state.prefs, at = id => { const i = order.indexOf(id); return i < 0 ? 1000 + TABS.findIndex(t => t[0] === id) : i; }; return [...TABS].sort((a, b) => at(a[0]) - at(b[0])).filter(t => all || !hidden.includes(t[0])); }
function sidebar() {
  const el = $('#sidebar'), keep = $('.side-scroll', el)?.scrollTop || 0, tabs = orderedTabs(), pinned = state.chats.filter(c => c.pinned), recent = state.chats.filter(c => !c.pinned).slice(0, 14);
  const tab = ([id, label, ic, to]) => h('button.nav', { class: route === to || (to !== 'chat' && route.startsWith(to + '/')) ? 'on' : '', 'aria-current': route === to ? 'page' : null, onclick: () => { if (id === 'chat') { chat.current.isPrivate = false; chat.show(null); } nav.go(to); }, oncontextmenu: e => { e.preventDefault(); if (['chat', 'search'].includes(id)) return; menu({ x: e.clientX, y: e.clientY }, [{ label: 'Hide this tab', icon: 'eye', run: () => setPref({ hidden: [...state.prefs.hidden, id] }) }, { label: 'Edit sidebar', icon: 'edit', run: editSidebar }]); } }, icon(ic, 17), h('span', label), id === 'knowledge' && state.pendingMemories > 0 && h('i.newdot', { title: 'Memories to review' }));
  const row = c => h('div.nav.chatrow', { class: route === 'chat/' + c.id ? 'on' : '' }, h('button', { onclick: () => nav.go('chat/' + c.id), title: c.title }, c.title), iconBtn('more', 'Chat options', e => chat.chatMenu(e.currentTarget, c)));
  const part = (id, label, kids) => kids.length > 0 && h('section', h('button.side-head', { 'aria-expanded': String(!shut.has(id)), onclick: () => { if (shut.has(id)) shut.delete(id); else shut.add(id); sessionStorage.setItem('shut', JSON.stringify([...shut])); sidebar(); } }, label, icon(shut.has(id) ? 'chevron' : 'down', 13)), !shut.has(id) && kids);
  fill(el, h('div.side-top', iconBtn('sidebar', 'Hide menu (Ctrl+B)', toggleSidebar), iconBtn('back', 'Back (Alt+Left)', () => go(-1), past.length ? '' : 'dim'), iconBtn('forward', 'Forward (Alt+Right)', () => go(1), ahead.length ? '' : 'dim')),
    h('div.side-scroll', h('nav', { 'aria-label': 'Golem' }, tabs.filter(t => t[4] === 'main').map(tab)), part('mine', 'Your tabs', tabs.filter(t => t[4] === 'mine').map(tab)), part('pinned', 'Pinned', pinned.map(row)), part('recent', 'Recents', [...recent.map(row), state.chats.length > recent.length + pinned.length && h('button.nav.quiet', { onclick: () => nav.go('search') }, 'View all')].filter(Boolean))),
    h('div.side-foot', h('button.me', { onclick: e => menu(e.currentTarget, [{ label: 'Settings', icon: 'settings', run: () => nav.go('settings') }, { label: 'Permissions', icon: 'shield', run: () => nav.go('settings/permissions') }, { label: 'Activity log', icon: 'clock', run: () => nav.go('settings/activity') }, { label: 'Edit sidebar', icon: 'edit', run: editSidebar }, state.sentry.set && { label: 'Lock Golem', icon: 'lock', run: run(() => call('sentry:lock')) }]) }, h('span.avatar', (state.prefs.nick || 'G')[0].toUpperCase()), h('span', state.prefs.nick), icon('down', 13)), h('span.grow'), h('span.side-extra'), iconBtn('settings', 'Settings', () => nav.go('settings'))));
  $('.side-scroll', el).scrollTop = keep; emit('sidebar-ready', $('.side-extra', el));
}
function toggleSidebar() { const off = $('#app').classList.toggle('side-off'); let b = $('.side-open'); if (off && !b) { b = h('div.side-open', iconBtn('sidebar', 'Show menu (Ctrl+B)', toggleSidebar)); $('#stage').prepend(b); } else if (!off) b?.remove(); }
const editSidebar = run(async () => {
  let order = orderedTabs(true).map(t => t[0]); const hidden = new Set(state.prefs.hidden), box = h('div.list.scrollbox'); let drag = '';
  const move = (id, by) => { const i = order.indexOf(id), j = i + by; if (j < 0 || j >= order.length) return; [order[i], order[j]] = [order[j], order[i]]; draw(); [...box.children][j].querySelector('button').focus(); };
  const draw = () => fill(box, ...order.map(id => { const [, label, ic] = TABS.find(t => t[0] === id), fixed = ['chat', 'search'].includes(id); return h('div.item.drag', { draggable: true, ondragstart: () => { drag = id; }, ondragover: e => e.preventDefault(), ondrop: () => { order = order.filter(x => x !== drag); order.splice(order.indexOf(id), 0, drag); draw(); } }, icon('drag', 16), icon(ic, 17), h('span.grow', label), h('button.icon', { title: 'Move up', 'aria-label': `Move ${label} up`, onclick: () => move(id, -1) }, '↑'), h('button.icon', { title: 'Move down', 'aria-label': `Move ${label} down`, onclick: () => move(id, 1) }, '↓'), h('label.check', h('input', { type: 'checkbox', checked: !hidden.has(id), disabled: fixed, onchange: e => { if (e.target.checked) hidden.delete(id); else hidden.add(id); } }), 'Show')); }));
  draw(); const v = await dialog({ title: 'Edit sidebar', body: [h('p.muted.small', 'Drag to reorder, or use the arrows. Hidden tabs keep their data.'), box], actions: [{ label: 'Reset', value: 'reset' }, { label: 'Cancel', value: null }, { label: 'Save', value: 'save', primary: true }] });
  if (v === 'save') await setPref({ sidebar: order, hidden: [...hidden] }); if (v === 'reset') await setPref({ sidebar: [], hidden: [] });
});
on('edit-sidebar', editSidebar);

// ---- small views ----
function noticesView(root) {
  const act = (n, a) => run(async () => { await call('notices:act', { id: n.id, act: a }); toast({ done: 'Done.', do: 'Done. It is in the planner.', later: 'Back in an hour.', snooze: 'I will remind you in 10 minutes.' }[a]); });
  const draw = () => fill(root, h('div.page.narrow', h('div.page-head', h('h1', 'Notifications'), h('div.row', h('button.btn.sm', { onclick: run(() => call('notices:read', { id: 'all' })) }, 'Mark all read'), h('button.btn.sm', { onclick: run(() => call('notices:clear')) }, 'Clear'))), state.notices.length ? state.notices.map(n => h('div.item', { class: n.read ? '' : 'unread' }, icon(n.kind === 'reminder' ? 'bell' : 'orb', 18), h('div.grow', h('b', n.title), n.body && h('div', n.body), h('div.muted.small', [n.source, ago(n.t), n.until && 'snoozed'].filter(Boolean).join(' · ')), n.why && h('div.muted.small', 'Why: ' + n.why)), n.proposal && !n.taken && h('button.btn.primary.sm', { onclick: act(n, 'do') }, n.proposal.label), !n.read && !n.actions?.length && h('button.btn.sm', { onclick: act(n, 'later') }, 'In an hour'), n.open && h('button.btn.sm', { onclick: () => { call('notices:read', { id: n.id }); nav.go(n.open); } }, 'Open'), n.actions?.includes('done') && !n.read && [h('button.btn.primary.sm', { onclick: act(n, 'done') }, 'Done'), h('button.btn.sm', { onclick: act(n, 'snooze') }, 'Snooze')])) : h('div.empty', h('p', 'No notifications.'))));
  draw(); return on('notices', draw);
}
function approvalsView(root) { const draw = () => fill(root, h('div.page.narrow', h('div.page-head', h('div', h('h1', 'Approvals'), h('p.muted', 'Golem does nothing on this list until you allow it. Requests expire by themselves.'))), state.approvals.length ? state.approvals.map(a => chat.approvalCard(a)) : h('div.empty', h('p', 'Nothing is waiting.')))); draw(); return on('approvals', draw); }
function lockScreen() {
  const box = $('#lock'), msg = h('p.badtext', { role: 'alert' }), pin = h('input.input', { type: 'password', autocomplete: 'off', placeholder: 'PIN', 'aria-label': 'PIN', maxLength: 24 });
  document.querySelectorAll('dialog').forEach(d => d.close()); $('#app').hidden = true; fill($('#frames')); fill($('#main')); box.hidden = false;
  fill(box, h('form', { onsubmit: async e => { e.preventDefault(); try { if (await call('sentry:unlock', { pin: pin.value })) { location.reload(); return; } msg.textContent = 'That is not the PIN.'; } catch (x) { msg.textContent = x.message; } pin.value = ''; pin.focus(); } }, h('div.ball'), h('h1', 'Golem is locked'), pin, h('button.btn.primary', { type: 'submit' }, 'Unlock'), msg)); setTimeout(() => pin.focus(), 50);
}
function look(p) { const r = document.documentElement, light = p.theme === 'light' || (p.theme === 'system' && matchMedia('(prefers-color-scheme: light)').matches); r.dataset.theme = light ? 'light' : 'dark'; r.dataset.accent = p.accent; r.style.fontSize = (p.textSize || 1) * 100 + '%'; r.classList.toggle('still', !!p.reduceMotion); }
matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => look(state.prefs));

// ---- quick switcher (Ctrl+K) and shortcuts ----
function palette() {
  if ($('dialog.palette')) return; let at = 0, rows = [];
  const input = h('input.input.big', { placeholder: 'Go to a tab or chat, or ask Golem' }), out = h('div.list'), d = h('dialog.modal.palette', input, out);
  const all = [...TABS.map(t => [t[1], t[2], () => nav.go(t[3])]), ...['general:General settings:settings', 'ai:AI provider:orb', 'permissions:Permissions:shield', 'phone:Phone:phone', 'backups:Backups:download', 'activity:Activity log:clock'].map(x => { const [s, l, i] = x.split(':'); return [l, i, () => nav.go('settings/' + s)]; })];
  const draw = () => { const q = input.value.trim().toLowerCase(); rows = [...all.filter(x => x[0].toLowerCase().includes(q)).slice(0, q ? 8 : 20), ...state.chats.filter(c => q && c.title.toLowerCase().includes(q)).slice(0, 6).map(c => [c.title, 'edit', () => nav.go('chat/' + c.id)]), ...(q ? [[`Ask Golem: ${input.value.trim()}`, 'send', () => nav.chat(input.value.trim())]] : [])]; at = Math.min(at, rows.length - 1); fill(out, ...rows.map((r, i) => h('button.item', { class: i === at ? 'on' : '', onclick: () => pick(i) }, icon(r[1], 17), h('span.grow', r[0])))); out.children[at]?.scrollIntoView({ block: 'nearest' }); };
  const pick = i => { d.close(); rows[i]?.[2](); };
  input.oninput = () => { at = 0; draw(); }; input.onkeydown = e => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); at = (at + (e.key === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length; draw(); } else if (e.key === 'Enter') { e.preventDefault(); pick(at); } };
  d.addEventListener('close', () => d.remove()); d.addEventListener('click', e => { if (e.target === d) d.close(); }); document.body.append(d); d.showModal(); draw(); input.focus();
}
function keys(e) {
  if (state.locked || !state.prefs.setupDone) return; const k = e.key.toLowerCase(), c = e.ctrlKey || e.metaKey; let hit = true;
  if (c && e.shiftKey && k === 'l') { if (state.sentry.set) run(() => call('sentry:lock'))(); else { nav.go('settings/privacy'); toast('Set a PIN first.'); } }
  else if (c && !e.shiftKey && k === 'k') palette(); else if (c && !e.shiftKey && k === 'n') { chat.show(null); nav.go('chat'); } else if (c && !e.shiftKey && k === 'b') toggleSidebar(); else if (c && k === ',') nav.go('settings'); else if (c && k === '.') panel.toggle();
  else if (e.altKey && e.key === 'ArrowLeft') go(-1); else if (e.altKey && e.key === 'ArrowRight') go(1); else hit = false;
  if (hit) e.preventDefault();
}
addEventListener('keydown', keys); on('key', keys);

// ---- start ----
window.golem.on((type, data) => {
  if (type === 'locked') { state.locked = true; lockScreen(); return; }
  if (type === 'open') { nav.go(data); return; } if (type === 'toast') { toast(data, { bad: true }); return; }
  if (type === 'memory') state.pendingMemories = data; else if (type in state) state[type] = data;
  emit(type, data);
});
on('chats', sidebar); on('memory', sidebar); on('prefs', p => { look(p); sidebar(); }); for (const t of ['approvals', 'notices', 'permissions']) on(t, () => top(topInfo));
on('notices', () => { const n = state.notices[0]; if (n && !n.read && Date.now() - Date.parse(n.t) < 3000 && n.important && document.hasFocus()) toast(n.title, { action: 'Open', onaction: () => nav.go(n.open || 'notices'), ms: 9000 }); });
async function start() {
  Object.assign(state, await call('app:state')); look(state.locked ? state.look : state.prefs);
  if (state.locked) { lockScreen(); return; }
  installFeatures({ view: addView }); $('#app').hidden = false; const open = () => { nav.go(state.prefs.startPage || 'chat'); if (state.meta.oldCopies === 'waiting' && !sessionStorage.getItem('later')) oldBanner(); };
  if (!state.prefs.setupDone) setupView(open); else open();
  startFrame().catch(e => toast('The classic tabs did not load: ' + e.message, { bad: true }));
}
function oldBanner() { const el = h('div.banner', icon('shield', 18), h('span.grow', 'Your Golem 2.2 data is now encrypted. The old unencrypted copies are still on this PC.'), h('button.btn.primary.sm', { onclick: async () => { await removeOld(); if (state.meta.oldCopies !== 'waiting') el.remove(); } }, 'Remove old copies'), h('button.btn.sm', { onclick: () => { sessionStorage.setItem('later', '1'); el.remove(); } }, 'Later')); $('#top').after(el); }
start().catch(e => { document.body.append(h('p.badtext.pad', 'Golem could not start: ' + e.message)); });
