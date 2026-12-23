// Knowledge: what Golem remembers, with the review inbox first. Every item can be corrected, undone or removed.
import { h, fill, icon, call, run, toast, menu, page, badge, empty, promptBox, ago, dialog, iconBtn } from './lib.js';
import { state, nav, scope } from './state.js';
const TABS = [['memory', 'Memory', memoryTab]];
export const addKnowledgeTab = (id, label, draw) => TABS.push([id, label, draw]);
const FROM = { owner: 'You added this', chat: 'From a chat', 'golem-2.2': 'From Golem 2.2' };
const act = (id, a, text) => call('memory:act', { id, act: a, text });
const nudge = (text, id) => toast(text, { action: 'Undo', onaction: run(() => act(id, 'restore')) });

function item(m, again) {
  const more = e => menu(e.currentTarget, [{ label: 'Edit', icon: 'edit', run: run(async () => { const t = await promptBox('Edit memory', { value: m.text, long: true }); if (t?.trim() && t.trim() !== m.text) { await call('memory:edit', { id: m.id, text: t.trim() }); again(); } }) },
    { label: 'Always important', icon: 'pin', on: m.importance === 3, run: run(async () => { await call('memory:edit', { id: m.id, importance: m.importance === 3 ? 1 : 3 }); again(); }) },
    { label: m.kind === 'system' ? 'Move to facts about you' : 'Move to how Golem should work', icon: 'forward', run: run(async () => { await call('memory:edit', { id: m.id, kind: m.kind === 'system' ? 'personal' : 'system' }); again(); }) },
    m.versions?.length > 0 && { label: 'Earlier versions', icon: 'clock', run: run(async () => { const at = await dialog({ title: 'Earlier versions', body: close => m.versions.map(v => h('div.item', h('div', v.text, h('div.muted.small', ago(v.at))), h('button.btn.sm', { onclick: () => close(v.at) }, 'Use this'))) }); if (at) { await call('memory:revert', { id: m.id, at }); again(); } }) },
    { label: 'Archive', icon: 'projects', run: run(async () => { await act(m.id, 'archive'); again(); nudge('Archived. Golem no longer uses it.', m.id); }) }, '-', { label: 'Delete', icon: 'trash', danger: true, run: run(async () => { await act(m.id, 'remove'); again(); nudge('Deleted.', m.id); }) }]);
  return h('div.item', h('div', m.text, h('div.muted.small', `${FROM[m.source?.type] || 'Added'} · ${ago(m.updated)}`, m.source?.type === 'chat' && m.source.ref?.startsWith?.('c') && [' · ', h('button.link', { onclick: () => nav.go('chat/' + m.source.ref) }, 'open chat')]), m.expires && h('div.muted.small', 'Until ' + m.expires)), m.importance === 3 && badge('Important', 'accent'), iconBtn('more', 'More', more));
}
async function memoryTab(root, sc) {
  const inbox = h('div'), lists = h('div'), q = h('input.input', { placeholder: 'Search memory', oninput: () => paint() }); let data = { items: [], review: [] }, view = 'active';
  const add = kind => run(async () => { const t = await promptBox(kind === 'system' ? 'How should Golem work?' : 'What should Golem remember?', { long: true, placeholder: kind === 'system' ? 'Keep answers short on school nights' : 'My jersey number is 12', note: 'Never put passwords here.' }); if (t?.trim()) { await call('memory:add', { text: t.trim(), kind }); load(); } });
  const paint = () => {
    const words = q.value.trim().toLowerCase(), hit = m => !words || m.text.toLowerCase().includes(words), pick = (s, k) => data.items.filter(m => m.status === s && (!k || m.kind === k) && hit(m)).sort((a, b) => b.importance - a.importance || b.updated.localeCompare(a.updated)), waiting = pick('pending');
    fill(inbox, ...(waiting.length ? [h('section.group.inbox', h('h2', 'To review ', badge(waiting.length, 'count')), h('p.muted', 'Golem noticed these. It only uses them after you accept.'), waiting.map(m => h('div.item', h('div', m.text, h('div.muted.small', ago(m.created))), h('div.row', h('button.btn.primary.sm', { onclick: run(async () => { await act(m.id, 'accept'); load(); }) }, 'Remember'), h('button.btn.sm', { onclick: run(async () => { const t = await promptBox('Edit and remember', { value: m.text }); if (t?.trim()) { await act(m.id, 'accept', t.trim()); load(); } }) }, 'Edit'), h('button.btn.sm', { onclick: run(async () => { await act(m.id, 'reject'); load(); }) }, 'No'))))) ] : []),
      ...(data.review.length ? [h('section.group', h('h2', 'Worth a look'), data.review.slice(0, 12).map(r => h('div.item', h('div', h('b', r.note), r.ids.map(id => { const m = data.items.find(x => x.id === id); return m && h('div.row.small', h('span', m.text), h('button.link', { onclick: run(async () => { await act(id, 'remove'); load(); nudge('Deleted.', id); }) }, 'Delete'), r.type === 'stale' && h('button.link', { onclick: run(async () => { await call('memory:edit', { id, text: m.text }); load(); }) }, 'Still true')); })))))] : []));
    if (view !== 'active') { const rows = pick(view); fill(lists, h('section.group', h('h2', view === 'archived' ? 'Archived' : 'Deleted in the last 30 days'), rows.length ? rows.map(m => h('div.item', h('div', m.text), h('button.btn.sm', { onclick: run(async () => { await act(m.id, 'restore'); load(); }) }, 'Put back'))) : empty('Nothing here.'))); return; }
    const part = (title, about, kind) => { const rows = pick('active', kind); return h('section.group', h('div.row.between', h('h2', title), h('button.btn.sm', { onclick: add(kind) }, icon('plus', 15), 'Add')), h('p.muted', about), rows.length ? rows.map(m => item(m, load)) : empty(words ? 'Nothing matches.' : 'Nothing yet.')); };
    fill(lists, part('About you', 'Facts Golem may use when it answers. The Context panel shows which ones it used.', 'personal'), part('How Golem should work', 'Standing instructions from you, used in every chat.', 'system'));
  };
  const load = run(async () => { data = await call('memory:list'); state.pendingMemories = data.items.filter(m => m.status === 'pending').length; paint(); });
  const views = h('div.seg', [['active', 'In use'], ['archived', 'Archived'], ['deleted', 'Deleted']].map(([id, t]) => h('button', { class: id === view ? 'on' : '', onclick: e => { view = id; views.querySelectorAll('button').forEach(b => b.classList.toggle('on', b === e.currentTarget)); paint(); } }, t)));
  root.append(h('div.row', q, views, h('button.btn', { onclick: () => nav.go('knowledge/map') }, 'Map')), inbox, lists); sc.on('memory', load); await load();
}
export function knowledgeView(root, tab = 'memory') {
  const sc = scope(), body = h('div'), [head, ...rest] = tab.split('/'), known = TABS.find(t => t[0] === head) || TABS[0];
  root.append(page('Knowledge', 'What Golem remembers and the documents it can use, encrypted on this PC. A copy goes to Supermemory only if you connect it.', TABS.length > 1 && h('div.tabs', TABS.map(([id, t]) => h('button', { class: id === known[0] ? 'on' : '', onclick: () => nav.go('knowledge/' + id) }, t))), body));
  run(known[2])(body, sc, rest.join('/')); return () => sc.end();
}
