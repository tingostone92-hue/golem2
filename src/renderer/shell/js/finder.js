// One search for everything: settings, tools, plugins, pages, chats and Windows' own settings. Used by the bar at the top,
// the Search page and the box inside Settings.
import { h, fill, icon, call, run, dialog, toast, ago, $ } from './lib.js';
import { state, nav } from './state.js';
import { SECTIONS } from './settings.js';
import { SETTINGS } from './settings-list.js';
const FILLER = new Set('a an the my me i to of for on off in is do how where what can change turn switch set find open show go want'.split(' ')), LEVEL = ['Only looks', 'Only looks', 'Prepares things for you to check', 'Asks first, unless you allow it in Permissions', 'Always asks first'];
const split = t => String(t || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/wi-fi/g, 'wifi').replace(/colour/g, 'color').split(/[^a-z0-9]+/).filter(Boolean);
const TAB_WORDS = { inbox: 'email mail gmail accounts notifications updates', planner: 'calendar tasks schedule', automations: 'workflows', computer: 'mouse control', knowledge: 'memory notes documents files', browser: 'web internet chrome tabs google website', school: 'homework assignments canvas', chat: 'new chat', classroom: 'teach learn lesson teacher agents quiz train', projects: 'agents team tasks', productivity: 'assignments missions agents rubric canvas grade', 'productivity-missions': 'assignments missions agents', requests: 'workshop chatgpt codebot titan orchestrator inbox address permission change golem code update prompt take back undo older version', team: 'orchestrator apollo titan departments productivity development agents researcher writer planner reviewer codebot operator tutor study coach' };
let tabs = () => []; export const tabsFrom = fn => { tabs = fn; };

// Opens a settings page and points at one line of it.
export function showSetting(section, label) {
  nav.go('settings/' + section); let tries = 0;
  const look = () => { const el = [...document.querySelectorAll('.settings-body .setlabel, .settings-body h2')].find(e => e.textContent === label); if (!el) { if (++tries < 40) setTimeout(look, 100); return; } const line = el.closest('.setrow') || el.parentElement; line.scrollIntoView({ block: 'center' }); line.classList.add('found'); setTimeout(() => line.classList.remove('found'), 2600); line.querySelector('input:not([type=password]),select,button')?.focus({ preventScroll: true }); }; look();
}
const forYou = t => String(t).split(/(?<=\.)\s/)[0].replace(/\bthe owner's\b/gi, 'your').replace(/\bthe owner\b/gi, 'you').replace(/^./, c => c.toUpperCase());
async function showTool(t) {
  const v = await dialog({ title: t.title, body: [h('p', forYou(t.about)), h('p.muted.small', `${LEVEL[t.level]}.`), h('p.muted.small', 'Golem uses this by itself when you ask for it in a chat. You can say it in your own words.')], actions: [{ label: 'Permission', value: 'level' }, { label: 'Use it in a chat', value: 'use', primary: true }] });
  if (v === 'level') { const s = state.permissions.scopes.find(x => x.id === t.scope); showSetting('permissions', s?.label || 'Pause Golem'); } if (v === 'use') nav.draft(t.title + ': ');
}
// Everything that can be found. Tools and plugins are asked for each time, because they change.
export async function collect({ settingsOnly = false } = {}) {
  const [t, p] = await Promise.all([call('tools:list'), settingsOnly ? null : call('plugins:state')]), name = Object.fromEntries(SECTIONS.map(s => [s[0], s])), scopes = Object.fromEntries(state.permissions.scopes.map(s => [s.id, s.label])), out = [];
  const add = (kind, label, ic, go, words = '', about = '', name = label) => out.push({ kind, label, icon: ic, go, about, in: split(name), words: split(words + ' ' + kind), rest: split(about) });
  for (const [id, label, ic] of SECTIONS) add('Settings page', label, ic, () => nav.go('settings/' + id), 'system settings');
  for (const [id, label, words] of SETTINGS) add('Setting', label, name[id]?.[2] || 'settings', () => showSetting(id, label), `${words} ${name[id]?.[1]} system settings`, id === 'permissions' && label !== 'Pause Golem' ? 'How much Golem may do by itself' : name[id]?.[1], id === 'permissions' ? 'permission ' + label : label);
  for (const w of t.windows) add('Windows setting', w.label, 'computer', run(async () => { await call('windows:open', { id: w.id }); toast('Opening Windows Settings.'); }), w.words + ' windows system settings pc', 'Opens Windows Settings'); if (settingsOnly) return out;
  for (const x of tabs()) add('Page', x[1], x[2], () => nav.go(x[3]), 'page ' + (TAB_WORDS[x[0]] || ''));
  for (const x of t.tools) add('Tool', x.title, 'orb', () => showTool(x), 'tools ' + scopes[x.scope], forYou(x.about));
  for (const x of p.packs) { const go = () => nav.go('plugins/' + x.id); add('Plugin', x.title, 'plugin', go, 'plugins tools installed', x.about); for (const k of [...x.skills, ...x.commands]) add('Skill', `${x.title}: ${k.title}`, 'plugin', () => nav.draft(`/${x.id}:${k.id} `), 'skills commands plugins', k.about.slice(0, 200)); for (const s of x.services) for (const k of p.plugins.find(c => c.id === s.conn)?.tools || []) add('Plugin tool', `${s.name}: ${k.title}`, 'plugin', go, 'tools plugins', k.about.slice(0, 200)); }
  add('Plugin', 'Create a plugin', 'plus', () => nav.go('plugins/make/'), 'make new own plugins skill', 'Teach Golem how you want something done');
  const have = new Set(p.packs.map(x => x.where)); for (const x of p.store) if (!have.has(x.id)) add('Plugin', 'Connect ' + x.name, 'plugin', () => nav.go('plugins/find/' + x.name), 'connect plugins tools store add ' + x.kind, x.about, x.name);
  for (const c of state.chats) add('Chat', c.title, 'edit', () => nav.go('chat/' + c.id), 'chats', ago(c.updated)); return out;
}
const RANK = { Page: 4, Tool: 1, Chat: -1, 'Windows setting': -2 }; // between two equally good hits
const has = (list, w) => list.some(x => x.startsWith(w) || (w.length > 4 && w.endsWith('s') && x.startsWith(w.slice(0, -1))));
export function match(all, query) {
  const typed = split(query), real = typed.filter(w => !FILLER.has(w)), words = real.length ? real : typed; if (!words.length) return [];
  return all.map(x => { const name = x.in.join(' ') + ' ', q = words.join(' '); let n = name === q + ' ' ? 20 : name.startsWith(q + ' ') ? 12 : name.startsWith(q) ? 4 : 0; for (const w of words) { const s = has(x.in, w) ? 10 : has(x.words, w) ? 5 : has(x.rest, w) ? 2 : 0; if (!s) return [x, 0]; n += s + (x.in.includes(w) ? 2 : 0); } return [x, n + (RANK[x.kind] || 0)]; }).filter(r => r[1] > 0).sort((a, b) => b[1] - a[1]).map(r => r[0]);
}
// Puts results under a text field, with the arrow keys and Enter. first: what to show before anything is typed.
export function finder(input, out, { settingsOnly = false, first = () => [], extra = () => [], max = 14, picked = () => {} } = {}) {
  let all = null, rows = [], at = 0, turn = 0;
  const draw = () => {
    fill(out, rows.length ? rows.map((r, i) => h('button.item.hit', { class: i === at ? 'on' : '', tabindex: '-1', onclick: () => pick(i) }, icon(r.icon, 17), h('div.grow', h('div', r.label), r.about && h('div.muted.small.oneline', r.about)), h('span.muted.small.kind', r.kind))) : input.value.trim() && all ? h('p.muted.pad', 'Nothing found. Try another word.') : []);
    out.children[at]?.scrollIntoView?.({ block: 'nearest' });
  };
  const pick = i => { const r = rows[i]; if (!r) return; picked(); r.go(); };
  const find = async () => { const me = ++turn, q = input.value.trim(); at = 0; rows = q ? [...match(all || [], q).slice(0, max), ...extra(q)] : first(all || []); draw(); if (q.length > 1 && !settingsOnly) { const seen = new Set(rows.filter(r => r.kind === 'Chat').map(r => r.label)), more = await call('chats:search', { query: q }).catch(() => []); if (me !== turn) return; const add = more.filter(c => !seen.has(c.title)).slice(0, 5).map(c => ({ kind: 'Chat', label: c.title, icon: 'edit', about: c.snippet, go: () => nav.go('chat/' + c.id) })); if (add.length) { const tail = extra(q).length; rows.splice(rows.length - tail, 0, ...add); draw(); } } };
  input.addEventListener('input', find); input.addEventListener('keydown', e => { if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && rows.length) { e.preventDefault(); at = (at + (e.key === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length; draw(); } else if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); pick(at); } });
  find(); collect({ settingsOnly }).then(x => { all = x; if (out.isConnected) find(); }).catch(e => toast(e.message, { bad: true })); return find;
}
export function openSearch() {
  if ($('dialog.palette')) return; const input = h('input.input.big', { placeholder: 'Search settings, tools, pages and chats', 'aria-label': 'Search Golem' }), out = h('div.list'), d = h('dialog.modal.palette', input, out);
  d.addEventListener('close', () => d.remove()); d.addEventListener('click', e => { if (e.target === d) d.close(); }); document.body.append(d); d.showModal();
  finder(input, out, { picked: () => d.close(), first: all => all.filter(x => x.kind === 'Page').slice(0, 20), extra: q => [{ kind: 'Ask', label: `Ask Golem: ${q}`, icon: 'send', go: () => nav.chat(q) }] }); input.focus();
}
export function searchView(root) {
  const input = h('input.input.big', { placeholder: 'Search settings, tools, pages and chats', 'aria-label': 'Search everything' }), out = h('div.list');
  root.append(h('div.page', h('div.page-head', h('h1', 'Search')), input, out)); finder(input, out, { max: 40, first: all => all.filter(x => x.kind === 'Chat') }); setTimeout(() => input.focus(), 30);
}
