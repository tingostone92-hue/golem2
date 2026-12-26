// The window: the sections on the left, the list next to them, the bar at the top, moving around, shortcuts and the lock.
import { h, fill, icon, iconBtn, call, run, toast, menu, $ } from './lib.js';
import { state, on, emit, nav } from './state.js';
import * as chat from './chat.js';
import * as panel from './panel.js';
import { settingsView, removeOld, SYSTEMS, sectionOf } from './settings.js';
import { knowledgeView } from './knowledge.js';
import { setupView } from './setup.js';
import { installFeatures } from './features.js';
import { openSearch, searchView, tabsFrom } from './finder.js';
import { compose as message, contact } from './team.js';
import { compose as email, FOLDERS, HELD } from './mail.js';
import { groupList, loadGroups } from './groupchat.js';
import { productivityList } from './productivity.js';
import { startSky } from './sky.js';
import { arm, armed, shower } from './shower.js';
import { startGlass, setGlass, refreshGlass } from './glass.js';

const VIEWS = { chat: chat.chatView, search: searchView, settings: settingsView, knowledge: knowledgeView };
// Other parts of Golem add their own page with this.
export const addView = (id, view) => { VIEWS[id] = view; };
const RAIL = [['chats', 'Chats', 'chats', 'chat'], ['systems', 'Systems', 'settings', 'settings'], ['modules', 'Modules', 'modules', ''], ['email', 'Email', 'mail', 'inbox'], ['call', 'Call', 'mic', 'call'], ['browser', 'Browser', 'research', 'browser'], ['urc', 'URC', 'branch', 'urc'], ['group', 'Develop', 'team', 'group'], ['productivity', 'Productivity', 'planner', 'productivity'], ['anansi', 'Anansi', 'eye', 'anansi']];
const MODULES = [['school', 'School', 'school'], ['grades', 'Grades', 'grades'], ['classroom', 'Classroom', 'classroom'], ['planner', 'Planner', 'planner'], ['automations', 'Automations', 'automations'], ['knowledge', 'Knowledge', 'knowledge']];
const HOME = { group: 'group', productivity: 'productivity', anansi: 'anansi', settings: 'systems', plugins: 'systems', usage: 'systems', school: 'modules', grades: 'modules', classroom: 'modules', planner: 'modules', automations: 'modules', background: 'modules', mind: 'modules', requests: 'email', urc: 'urc', knowledge: 'modules', computer: 'modules', research: 'modules', recruiting: 'modules', briefing: 'modules', email: 'email', inbox: 'email', approvals: 'email', call: 'call', browser: 'browser' };
// Pages that are not in a menu but can be found with the search bar.
const MORE = [['browser', 'Browser', 'research', 'browser'], ['browser-history', 'Browser session history', 'clock', 'browser/history'], ['group', 'Develop', 'team', 'group'], ['productivity', 'Productivity', 'planner', 'productivity'], ['productivity-missions', 'Missions', 'planner', 'productivity/missions'], ['group-saved', 'Saved group chats', 'team', 'group/saved'], ['lockers', 'Lockers of the agents', 'shield', 'group/agents'], ['projects', 'Projects', 'projects', 'projects'], ['creations', 'Creations', 'creations', 'creations'], ['approvals', 'Approvals', 'shield', 'approvals'], ['team', 'Agent team', 'team', 'team'], ['requests', 'Update Requests', 'branch', 'requests'], ['urc', 'Update Request Center', 'branch', 'urc'], ['briefing', 'Briefing', 'planner', 'briefing'], ['mind', 'What Golem noticed', 'eye', 'mind'], ['computer', 'Computer', 'computer', 'computer'], ['research', 'Research', 'research', 'research'], ['recruiting', 'Recruiting', 'recruiting', 'recruiting']];
// Links saved by older versions still lead somewhere sensible.
const OLD = { 'tab/school': 'school', 'tab/grades': 'grades', 'tab/planner': 'planner', 'tab/workspace': 'projects', 'tab/memory-tree': 'knowledge/map', command: 'inbox', notices: 'inbox', 'inbox/drafts': 'email/drafts', email: 'inbox', workshop: 'requests', 'email/all': 'inbox', 'email/all/inbox': 'inbox' };
const current = to => OLD[to] || (/^inbox\/.+\/.+/.test(to) ? 'email/open/' + to.slice(6) : to.startsWith('tab/') ? 'chat' : to);

// ---- moving around ----
let route = '', stop = null, lastModule = 'school'; const past = [], ahead = [], sectionNow = () => HOME[route.split('/')[0]] || 'chats';
nav.current = () => route;
nav.go = (to, { quiet = false, back = false } = {}) => {
  if (!to) return; to = current(to); if (!VIEWS[to.split('/')[0]]) to = 'chat';
  if (to !== route && !back && route) { past.push(route); if (past.length > 60) past.shift(); ahead.length = 0; }
  route = to; if (MODULES.some(m => m[0] === to.split('/')[0])) lastModule = to.split('/')[0]; if (quiet) { sides(); return; }
  stop?.(); stop = null; const main = $('#main'), [id, ...rest] = to.split('/'); fill(main); main.scrollTop = 0; $('#stage').classList.remove('clear', 'night'); $('#head').hidden = true;
  try { stop = VIEWS[id](main, rest.join('/') || undefined) || null; } catch (e) { toast(e.message, { bad: true }); }
  sides();
};
nav.back = () => { if (past.length) step(-1); else nav.go(sectionNow() === 'email' ? 'inbox' : 'chat'); };
nav.chat = text => { newChat(); setTimeout(() => { if (state.ai.ready) chat.send(text); else chat.focusBox(text); }, 0); };
nav.draft = text => { newChat(); setTimeout(() => chat.focusBox(text), 0); };
nav.voice = () => emit('voice');
const step = dir => { const from = dir < 0 ? past : ahead, to = from.pop(); if (!to) return; (dir < 0 ? ahead : past).push(route); nav.go(to, { back: true }); };
const newChat = () => { Object.assign(chat.current, { isPrivate: false, agent: '' }); chat.show(null); nav.go('chat'); };

// ---- the bar at the top ----
const setPaused = paused => run(async () => { state.permissions = await call('permissions:pause', { paused }); emit('permissions', state.permissions); toast(paused ? 'Golem is paused. Nothing runs until you resume.' : 'Golem is active again.'); });
function top() {
  const off = state.permissions.paused;
  fill($('#top'), h('div.brand', iconBtn('menu', 'Hide or show the menu (Ctrl+B)', toggleSidebar), h('span.mark', icon('orb', 22)), h('b', 'Golem')), iconBtn('back', 'Back (Alt+Left)', () => step(-1), past.length ? '' : 'dim'), iconBtn('forward', 'Forward (Alt+Right)', () => step(1), ahead.length ? '' : 'dim'),
    h('button.searchbar', { 'aria-label': 'Search settings, tools and chats', title: 'Search (Ctrl+K)', onclick: openSearch }, icon('search', 17), h('span', 'Search Golem'), h('kbd', 'Ctrl K')), h('span.grow'), h('div.extra'),
    state.approvals.length > 0 && h('button.badge.accent', { onclick: () => panel.toggle(true, 'approvals') }, icon('shield', 14), `${state.approvals.length} to approve`),
    h('button.status', { class: off ? 'off' : '', 'aria-label': off ? 'Paused' : 'Active', onclick: e => menu(e.currentTarget, [{ label: off ? 'Resume Golem' : 'Pause Golem', icon: off ? 'play' : 'pause', run: setPaused(!off) }, { label: 'What Golem did', icon: 'clock', run: () => nav.go('settings/activity') }]) }, h('i'), h('span', off ? 'Paused' : 'Active'), icon('down', 13)),
    iconBtn('panel', 'Details', () => panel.toggle(), panel.isOpen() ? 'on' : ''),
    h('button.avatar', { title: state.prefs.nick, 'aria-label': 'You', onclick: e => menu(e.currentTarget, [{ label: 'Systems', icon: 'settings', run: () => nav.go('settings') }, { label: 'Accounts', icon: 'link', run: () => nav.go('settings/accounts') }, { label: 'Permissions', icon: 'shield', run: () => nav.go('settings/permissions') }, state.sentry.set && { label: 'Lock Golem', icon: 'lock', run: run(() => call('sentry:lock')) }]) }, (state.prefs.nick || 'G')[0].toUpperCase()));
  emit('top-ready', $('#top .extra'));
}
// The name of a chat, above its messages.
on('top', info => { const el = $('#head'); el.hidden = !info.title; if (info.title) fill(el, info.icon && icon(info.icon, 17), h('b.title', info.title), info.note && h('span.muted.small', info.note), h('span.grow'), info.tools, info.actions && iconBtn('more', 'More', info.actions)); $('#stage').classList.toggle('clear', !!info.clear); $('#stage').classList.toggle('night', !!info.clear); });
on('panel', top);

// ---- the sections ----
const count = n => n > 0 && h('i.count', n > 99 ? '99+' : String(n)), unread = () => state.notices.filter(n => !n.read).length, sum = o => Object.values(o || {}).reduce((a, b) => a + b, 0);
function rail() {
  const now = sectionNow(), n = { chats: 0, modules: state.pendingMemories, email: sum(state.mail.unread) + unread() + state.approvals.length, group: 0, urc: 0, systems: 0 };
  fill($('#rail'), RAIL.map(([id, label, ic, to]) => h('button', { class: id === now ? 'on' : '', 'aria-current': id === now ? 'page' : null, onclick: () => id === 'chats' ? newChat() : nav.go(to || lastModule) }, h('span.pill', icon(ic, 21), count(n[id])), h('span', label))));
}
const link = (to, label, ic, { n = 0, on: lit = route === to || route.startsWith(to + '/'), go } = {}) => h('button.nav', { class: lit ? 'on' : '', 'aria-current': lit ? 'page' : null, onclick: go || (() => nav.go(to)) }, icon(ic, 18), h('span', label), n > 0 && h('b.num', String(n)));
const heading = (text, btn) => h('div.side-head', h('span', text), btn);
const chatRow = c => h('div.nav.chatrow', { class: route === 'chat/' + c.id ? 'on' : '' }, h('button', { onclick: () => nav.go('chat/' + c.id), title: c.title }, c.agent && icon('team', 14), h('span', c.title), h('span.muted.small', `~${Number(c.tokens || 0).toLocaleString()} tokens`)), iconBtn('more', 'Chat options', e => chat.chatMenu(e.currentTarget, c)));
let chatFilter = 'all';
const LISTS = {
  chats() {
    // All chats first, in a list that scrolls by itself, so the agents, Projects and Creations below it are always in reach.
    const matches = state.chats.filter(c => chatFilter === 'all' || (c.source || 'normal') === chatFilter), pinned = matches.filter(c => c.pinned), rest = matches.filter(c => !c.pinned), shown = rest.slice(0, 200), fresh = route === 'chat' && !chat.current.isPrivate, leads = state.team.agents.filter(a => a.leads);
    return [h('div.makers', h('button.maker', { onclick: () => message() }, icon('edit', 20), 'Compose'), h('button.maker.second', { onclick: newChat }, icon('plus', 18), 'New chat')),
      h('div.seg.chat-filter', ['all', 'normal', 'browser'].map((value, i) => h('button', { class: chatFilter === value ? 'on' : '', 'aria-pressed': String(chatFilter === value), onclick: () => { chatFilter = value; sides(); } }, ['All', 'Chats', 'Browser'][i]))),
      h('div.chat-list', { 'aria-label': 'Your chats' }, pinned.length > 0 && [heading('Pinned'), pinned.map(chatRow)], heading('Chats'), shown.length ? shown.map(chatRow) : h('p.none', 'Your chats show up here.'), rest.length > shown.length && h('button.nav.quiet', { onclick: () => nav.go('search') }, 'Find older chats')),
      h('div.links.fixed', heading('Agents', iconBtn('team', 'All agents', () => nav.go('team'))), link('chat', 'High John', 'orb', { on: fresh && !chat.current.agent, go: newChat }), leads.map(lead => link('chat', lead.name, lead.icon, { on: fresh && chat.current.agent === lead.id, go: () => contact(lead.id) })), state.team.staff.find(a => a.id === 'chronos') && link('chat', 'Chronos', 'clock', { on: fresh && chat.current.agent === 'chronos', go: () => contact('chronos') }),
        h('hr'), link('projects', 'Projects', 'projects', { n: state.team.projects.filter(p => p.active).length }), link('creations', 'Creations', 'creations'))];
  },
  group() { return groupList(route, link, heading); },
  productivity() { return productivityList(link, heading); },
  call() { return [heading('Call'), link('call', 'Start a call', 'mic')]; },
  browser() { return [heading('Browser'), link('browser', 'Tabs', 'research', { on: route === 'browser' }), link('browser/history', 'Session history', 'clock'), link('settings/browser', 'Browser settings', 'settings')]; },
  anansi() { return [heading('Anansi'), link('anansi', 'Open Anansi and shared knowledge', 'eye')]; },
  systems() { return [link('settings', 'All systems', 'modules', { on: route === 'settings' }), SYSTEMS.map(g => [heading(g.label), g.pages.map(id => { const [to, label, ic] = sectionOf(id); return link(to, label, ic); })])]; },
  modules() { return [heading('Modules'), MODULES.map(([id, label, ic]) => link(id, label, ic, { n: id === 'knowledge' ? state.pendingMemories : 0, on: route.split('/')[0] === id || (id === 'automations' && ['background', 'mind'].includes(route)) }))]; },
  urc() { return [heading('Update Request Center'), link('urc', 'All requests', 'branch', { on: route === 'urc' }), link('urc/open', 'In progress', 'clock'), link('urc/finished', 'Finished', 'check')]; },
  email() {
    const [page, box = 'all', folder = 'inbox'] = route.split('/'), at = ['approvals', 'requests'].includes(page) || ['open', 'drafts', 'agentmail'].includes(box) ? '' : box, boxes = state.mail.accounts, agents = boxes.filter(a => a.kind === 'agentmail'), folders = [...FOLDERS, ...(agents.length && (!at || at === 'all' || agents.some(a => a.id === at)) ? HELD : [])], safe = f => FOLDERS.some(x => x[0] === f) ? f : 'inbox';
    return [h('div.makers', h('button.maker', { onclick: () => email() }, icon('edit', 20), 'Compose')),
      h('div.links', folders.map(([id, label, ic]) => link(`email/${at || 'all'}/${id}`, label, ic, { on: !!at && folder === id, n: id === 'inbox' ? at && at !== 'all' ? state.mail.unread[at] : sum(state.mail.unread) + unread() : 0, go: () => nav.go(`email/${at || 'all'}/${id}`) })), link('email/drafts', 'Drafts', 'file', { n: state.mail.drafts }), link('approvals', 'Approvals', 'shield', { n: state.approvals.length }), link('requests', 'Update Requests', 'branch')),
      heading('Accounts', iconBtn('plus', 'Connect an account', () => nav.go('settings/accounts'))), boxes.length > 1 && link(`email/all/${folder}`, 'All accounts', 'mail', { on: at === 'all' }), boxes.map(a => link(`email/${a.id}/${at ? a.kind === 'agentmail' ? folder : safe(folder) : 'inbox'}`, a.email, 'user', { on: at === a.id || (boxes.length === 1 && at === 'all'), n: state.mail.unread[a.id] })), !boxes.length && h('button.nav.quiet', { onclick: () => nav.go('settings/accounts') }, 'Connect an email account'), agents.length > 0 && link('email/agentmail', 'Manage AgentMail', 'settings', {})];
  }
};
let shown = '';
function sides() {
  if (!state.prefs.setupDone && !route) return; rail(); top(); const el = $('#sidebar'), now = sectionNow(), part = now === 'chats' ? '.chat-list' : '.side-scroll', keep = shown === now ? $(part, el)?.scrollTop || 0 : 0; shown = now;
  fill(el, h('div.side-scroll', { class: now === 'chats' ? 'split' : '' }, LISTS[now]().flat(9))); $(part, el).scrollTop = keep;
}
function toggleSidebar() { $('#app').classList.toggle('side-off'); }
matchMedia('(max-width: 820px)').addEventListener('change', e => { if (e.matches) $('#app').classList.add('side-off'); });

// ---- lock, look, shortcuts ----
function lockScreen() {
  const box = $('#lock'), msg = h('p.badtext', { role: 'alert' }), pin = h('input.input', { type: 'password', autocomplete: 'off', placeholder: 'PIN', 'aria-label': 'PIN', maxLength: 24 });
  document.querySelectorAll('dialog').forEach(d => d.close()); $('#app').hidden = true; fill($('#main')); fill($('#sidebar')); box.hidden = false;
  fill(box, h('form', { onsubmit: async e => { e.preventDefault(); try { if (await call('sentry:unlock', { pin: pin.value })) { arm(); location.reload(); return; } msg.textContent = 'That is not the PIN.'; } catch (x) { msg.textContent = x.message; } pin.value = ''; pin.focus(); } }, h('span.mark', icon('lock', 30)), h('h1', 'Golem is locked'), pin, h('button.btn.primary', { type: 'submit' }, 'Unlock'), msg)); setTimeout(() => pin.focus(), 50);
}
function look(p) { const r = document.documentElement, light = p.theme === 'light' || (p.theme === 'system' && matchMedia('(prefers-color-scheme: light)').matches); r.dataset.theme = light ? 'light' : 'dark'; r.dataset.accent = p.accent; r.style.fontSize = (p.textSize || 1) * 100 + '%'; r.classList.toggle('still', !!p.reduceMotion); setGlass(p.glass); }
matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => look(state.prefs));
function keys(e) {
  if (state.locked || !state.prefs.setupDone) return; const k = e.key.toLowerCase(), c = e.ctrlKey || e.metaKey; let hit = true;
  if (c && e.shiftKey && k === 'l') { if (state.sentry.set) run(() => call('sentry:lock'))(); else { nav.go('settings/privacy'); toast('Set a PIN first.'); } }
  else if (c && !e.shiftKey && k === 'k') openSearch(); else if (c && !e.shiftKey && k === 'n') newChat(); else if (c && !e.shiftKey && k === 'b') toggleSidebar(); else if (c && k === ',') nav.go('settings'); else if (c && k === '.') panel.toggle();
  else if (e.altKey && e.key === 'ArrowLeft') step(-1); else if (e.altKey && e.key === 'ArrowRight') step(1); else hit = false;
  if (hit) e.preventDefault();
}
addEventListener('keydown', keys);

// ---- start ----
window.golem.on((type, data) => {
  if (type === 'locked') { state.locked = true; lockScreen(); return; }
  if (type === 'open') { nav.go(data); return; } if (type === 'browser-key' && data === 'lock') { if (state.sentry.set) run(() => call('sentry:lock'))(); return; } if (type === 'toast') { toast(data, { bad: true }); return; }
  if (type === 'memory') state.pendingMemories = data; else if (type in state && type !== 'mail') state[type] = data;
  emit(type, data);
});
on('prefs', p => { look(p); sides(); }); for (const t of ['chats', 'memory', 'team', 'mail-counts', 'approvals', 'notices', 'permissions', 'groupchat']) on(t, sides);
on('notices', () => { const n = state.notices[0]; if (n && !n.read && n.open?.startsWith('projects/') && n.open === route && document.hasFocus()) { call('notices:read', { id: n.id }).catch(() => {}); return; } if (n && !n.read && Date.now() - Date.parse(n.t) < 3000 && n.important && document.hasFocus()) toast(n.title, { action: 'Open', onaction: () => nav.go(n.open || 'inbox'), ms: 9000 }); });
async function start() {
  Object.assign(state, await call('app:state')); look(state.locked ? state.look : state.prefs); startSky($('#sky'), () => refreshGlass({ sky: true })); startGlass($('#sky'));
  if (state.locked) { lockScreen(); return; } const show = armed() && state.prefs.unlockShow !== false && state.prefs.setupDone;
  state.team = await call('team:get'); await loadGroups(); installFeatures(addView); tabsFrom(() => [['chat', 'New chat', 'plus', 'chat'], ['inbox', 'Email inbox', 'inbox', 'inbox'], ...MODULES.map(([id, label, ic]) => [id, label, ic, id]), ...MORE]);
  if (innerWidth <= 820) $('#app').classList.add('side-off'); $('#app').hidden = false; const open = () => { nav.go(state.prefs.startPage); if (state.meta.oldCopies === 'waiting' && !sessionStorage.getItem('later')) oldBanner(); };
  if (!state.prefs.setupDone) setupView(open); else open(); if (show) requestAnimationFrame(() => shower()); // after everything is there, so it holds nothing up
}
function oldBanner() { const el = h('div.banner', icon('shield', 18), h('span.grow', 'Your Golem 2.2 data is now encrypted. The old unencrypted copies are still on this PC.'), h('button.btn.primary.sm', { onclick: async () => { await removeOld(); if (state.meta.oldCopies !== 'waiting') el.remove(); } }, 'Remove old copies'), h('button.btn.sm', { onclick: () => { sessionStorage.setItem('later', '1'); el.remove(); } }, 'Later')); $('#head').after(el); }
start().catch(e => { document.body.append(h('p.badtext.pad', 'Golem could not start: ' + e.message)); });
