// The Plugins page: a store of services, what each connected one may do, and adding one of your own.
import { h, fill, icon, call, run, toast, row, toggle, badge, dialog, confirmBox, empty, ago, plural, select } from './lib.js';
import { state, nav, scope } from './state.js';
import { setClient, connectGoogle, waiting } from './accounts.js';
const link = (label, url) => h('button.link', { onclick: () => call('app:open', { url }) }, label), letter = name => h('span.plug', { 'aria-hidden': 'true' }, name.replace(/^Google /, '')[0]);
const MODES = { allow: 'Always allowed', ask: 'Asks every time', off: 'Off' };
// Email and calendar have been part of Golem since the start; they show up here like any other plugin.
const BUILT_IN = [{ id: 'gmail', name: 'Gmail', about: 'Search and read your email, save drafts', cap: 'mail.read', want: ['mail.read', 'mail.draft'], open: 'inbox' }, { id: 'gcal', name: 'Google Calendar', about: 'See your events, and add or move them', cap: 'calendar.read', want: ['calendar.read', 'calendar.write'], open: 'command' }];

// Makes sure a Google account gives these permissions. Two short steps the first time, one after that.
async function googleReady(need, want) {
  let g = await call('google:state'); const has = () => g.accounts.find(a => a.caps.includes(need) && a.status === 'ok' && !a.paused); if (has()) return true;
  if (!g.client) { if (!await setClient()) return false; g = await call('google:state'); } const old = g.accounts.find(a => a.role === 'personal') || g.accounts[0]; if (!await connectGoogle(g.caps, old?.role || 'personal', old, want)) return false; g = await call('google:state'); if (!has()) toast('That permission was not ticked on Google\'s page.', { bad: true }); return !!has();
}
const askKey = async p => { const key = h('input.input', { type: 'password', autocomplete: 'off', 'aria-label': 'Key', placeholder: 'Paste the key' }), ok = await dialog({ title: 'Connect ' + p.name, body: [h('p', p.keyHint, ' ', p.keyPage && link('Open the page', p.keyPage)), key, h('p.muted.small', 'Stored locked by Windows. Never paste a key in a chat.')], actions: [{ label: 'Cancel', value: false }, { label: 'Connect', value: true, primary: true }], onopen: () => key.focus() }); return ok ? key.value.trim() : null; };
async function connect(p, input = { id: p.id }) {
  if (p.sign === 'google' && !await googleReady(p.need, p.need === 'files.read' ? ['files.read', 'files.write'] : [p.need])) return; if (p.sign === 'key' && !input.key) { const key = await askKey(p); if (key === null) return; input = { ...input, key }; }
  const done = p.sign === 'oauth' ? waiting(`Your browser opens the page of ${p.name}. Sign in there and allow Golem. Golem never sees your password.`, 'plugins:cancel') : () => {}; let r; try { if (p.sign !== 'oauth') toast('Connecting…'); r = await call('plugins:connect', input); } catch (e) { if (/cancelled/.test(e.message)) return; throw e; } finally { done(); }
  toast(`${r.name} is connected.`); nav.go('plugins/' + r.id);
}
const status = p => p.paused ? badge('Paused') : p.status === 'signin' ? badge('Sign in again', 'warn') : p.error ? badge('Problem', 'warn') : badge('Connected', 'ok');

function detail(root, id) {
  const box = h('div.page.narrow'), sc = scope(); root.append(box);
  const load = async () => {
    const p = (await call('plugins:state')).plugins.find(x => x.id === id); if (!p) { nav.go('plugins'); return; } const mode = (names, m) => run(async () => { await call('plugins:mode', { id, tools: names, mode: m }); })();
    const tools = (title, about, list, options) => list.length > 0 && h('section.group', h('div.row.between', h('h2', title), list.length > 1 && select('', [['', 'Change all…'], ...options.map(o => [o, MODES[o]])], v => v && mode(list.map(t => t.name), v), 'Change all: ' + title)), h('p.muted.small', about), list.map(t => h('div.setrow.tool', h('details', h('summary', t.title, t.changed && badge('Changed', 'warn'), t.danger && badge('Can delete', 'warn')), h('div.muted.small', t.about || 'No description')), h('div.setcontrol', select(t.mode, options.map(o => [o, MODES[o]]), v => mode([t.name], v), t.title)))));
    const at = box.scrollTop, open = new Set([...box.querySelectorAll('details[open] summary')].map(x => x.textContent));
    fill(box, h('button.link.small', { onclick: () => nav.go('plugins') }, 'All plugins'), h('div.page-head', h('div.row', letter(p.name), h('div', h('h1', p.name), h('p.muted', `${p.about} · ${p.site}`))), h('div.row', status(p))),
      p.error && h('div.callout', p.error, ' ', p.status === 'signin' && h('button.link', { onclick: run(() => p.sign === 'google' ? nav.go('settings/accounts') : connect(p.sign === 'key' ? { ...p, keyHint: 'Paste a new key.' } : p)) }, 'Sign in again')),
      p.custom && h('div.callout', 'You added this one yourself. Nobody has checked it, so only allow what you trust.'),
      h('section.group', row('Use this plugin', 'Paused plugins are never contacted', toggle(!p.paused, run(async v => { await call('plugins:pause', { id, paused: !v }); }), 'Use this plugin')), row('Try it', p.used ? 'Last used ' + ago(p.used) : `Ask in a chat, for example "What can you do with ${p.name}?"`, h('div.row', h('button.btn.sm', { onclick: run(async e => { const b = e.currentTarget; b.disabled = true; try { await call('plugins:check', { id }); toast('Up to date.'); } finally { b.disabled = false; } }) }, 'Check now'), h('button.btn.sm.primary', { onclick: () => nav.chat(`What can you do with ${p.name}? Answer from its tools, without using them yet.`) }, 'Ask Golem')))),
      tools('Looking things up', p.custom ? 'These say they only read.' : 'These only read.', p.tools.filter(t => t.read), ['allow', 'ask', 'off']), tools('Making changes', 'Golem shows you exactly what it wants to do and waits for your yes.', p.tools.filter(t => !t.read), ['ask', 'off']), !p.tools.length && empty('This plugin offers no tools right now.'),
      h('button.btn.sm.danger', { onclick: run(async () => { if (!await confirmBox(`Remove ${p.name}?`, 'Golem forgets the sign-in and what this plugin can do. Nothing in the service itself is deleted.', 'Remove', true)) return; const r = await call('plugins:remove', { id }); toast(!r.signedIn || r.told ? 'Removed.' : `Removed here. You can also remove Golem in your ${r.name} settings.`); nav.go('plugins'); }) }, 'Remove plugin'));
    box.scrollTop = at; for (const d of box.querySelectorAll('details')) if (open.has(d.querySelector('summary').textContent)) d.open = true;
  }; run(load)(); sc.on('plugins', run(load)); return () => sc.end();
}

const addOwn = run(async () => {
  const url = h('input.input', { placeholder: 'https://…/mcp', 'aria-label': 'Address' }), name = h('input.input', { placeholder: 'Leave empty to use its own name', maxLength: 40, 'aria-label': 'Name' }), key = h('input.input', { type: 'password', autocomplete: 'off', placeholder: 'Only if the service gave you one', 'aria-label': 'Key' });
  if (!await dialog({ title: 'Add a plugin by its address', body: [h('p.muted', 'Any service with a remote MCP address works, the same kind you add in Claude under custom connectors. Only add services you trust: what you ask them is sent to them.'), h('label.field', h('span', 'Address'), url), h('label.field', h('span', 'Name'), name), h('label.field', h('span', 'Key'), key)], actions: [{ label: 'Cancel', value: false }, { label: 'Connect', value: true, primary: true }], onopen: () => url.focus() }) || !url.value.trim()) return;
  await connect({ name: name.value.trim() || 'the service', sign: key.value.trim() ? 'key' : 'oauth' }, { url: url.value.trim(), ...(name.value.trim() ? { name: name.value.trim() } : {}), ...(key.value.trim() ? { key: key.value.trim() } : {}) });
});
const browse = run(async first => {
  const q = h('input.input', { value: first || '', placeholder: 'For example weather, chess or recipes', 'aria-label': 'Search the public list', onkeydown: e => { if (e.key === 'Enter') { e.preventDefault(); find(); } } }), out = h('div.list.scrollbox'); let shut;
  const find = run(async () => { if (q.value.trim().length < 2) return; fill(out, h('div.row.pad', h('span.spin'), 'Searching')); let r = []; try { r = await call('plugins:find', { query: q.value.trim() }); } catch (e) { fill(out); throw e; } fill(out, r.length ? r.map(x => h('div.item', h('div.grow', h('b', x.name), h('div.muted.small', x.about), h('div.muted.small', `By ${x.by}`)), x.on ? badge('Connected', 'ok') : h('button.btn.sm', { onclick: () => shut(x) }, 'Connect'))) : empty('Nothing found.')); });
  const x = await dialog({ title: 'Search the public list', wide: true, body: close => { shut = close; return [h('p.muted', 'Everyone can put a plugin on this list and nobody checks them. Golem asks you before every step until you allow more.'), h('div.row', q, h('button.btn.primary', { onclick: find }, 'Search')), out]; }, onopen: () => { q.focus(); if (first) find(); } }); if (!x) return;
  if (x.key) await connect({ name: x.name, sign: 'key', keyHint: `${x.name} needs a key that you make on its own site.` }, { url: x.url, name: x.name }); else await connect({ name: x.name, sign: 'oauth' }, { url: x.url, name: x.name });
});
function store(root, word = '') {
  const sc = scope(), out = h('div'), q = h('input.input.big', { value: word, placeholder: 'Search plugins', 'aria-label': 'Search plugins', oninput: () => draw() }); let d = null, g = null;
  root.append(h('div.page', h('div.page-head', h('div', h('h1', 'Plugins'), h('p.muted', 'Let Golem use your other apps directly. You sign in once per app, on its own page.')), h('div.row', h('button.btn.sm', { onclick: () => browse(q.value.trim()) }, icon('search', 15), 'Public list'), h('button.btn.sm', { onclick: addOwn }, icon('plus', 15), 'Add by address'))), q, out));
  const card = (p, on, go, note) => h('div.card.plugcard', h('div.row', letter(p.name), h('b.grow', p.name)), h('div.muted.small.grow', p.about), h('div.row.between', on ? badge('Connected', 'ok') : h('span.muted.small', note || ''), h('button.btn.sm', { class: on ? '' : 'primary', 'aria-label': `${on ? 'Open' : 'Connect'} ${p.name}`, onclick: go }, on ? 'Open' : 'Connect')));
  const draw = () => {
    if (!d || !g) return; const prov = state.ai.providers?.find(x => x.id === state.ai.provider)?.label, ai = prov ? ` (${prov})` : ''; const word = q.value.trim().toLowerCase(), fits = p => !word || `${p.name} ${p.about} ${p.kind || 'Google'}`.toLowerCase().includes(word), has = b => g.accounts.some(a => a.caps.includes(b.cap) && a.status === 'ok'), kinds = [...new Set(d.store.map(p => p.kind))];
    const mine = d.plugins.filter(fits), built = BUILT_IN.filter(fits), google = d.store.filter(p => p.kind === 'Google' && fits(p)); let any = mine.length + built.length;
    fill(out, mine.length > 0 && h('section.group', h('h2', 'Connected'), mine.map(p => h('button.item', { onclick: () => nav.go('plugins/' + p.id) }, letter(p.name), h('div.grow', h('b', p.name), h('div.muted.small', p.error || `${plural(p.tools.filter(t => t.mode !== 'off').length, 'tool')} on${p.used ? ' · used ' + ago(p.used) : ''}`)), status(p)))),
      kinds.map(k => { const list = k === 'Google' ? google : d.store.filter(p => p.kind === k && fits(p)); any += list.length; const cards = [...(k === 'Google' ? built.map(b => card(b, has(b), run(async () => { if (has(b)) nav.go(b.open); else if (await googleReady(b.cap, b.want)) { toast(b.name + ' is connected.'); load(); } }), 'Built in')) : []), ...list.map(p => card(p, p.on, run(() => p.on ? nav.go('plugins/' + p.id) : connect(p)), p.sign === 'none' ? 'No account needed' : ''))]; return cards.length > 0 && h('section.group', h('h2', k), h('div.cards', cards)); }),
      !any && empty('Not in the store.', h('button.btn', { onclick: () => browse(q.value.trim()) }, 'Look in the public list')),
      h('section.group', h('h2', 'Good to know'), h('p.muted.small', `What a plugin answers is read by your AI provider${ai}, like everything else in a chat.`), h('p.muted.small', `${d.closed.join(', ')} only let in apps they have approved themselves, such as Claude, so Golem cannot connect to them. Zapier can reach some of them for you.`)));
  };
  const load = run(async () => { [d, g] = await Promise.all([call('plugins:state'), call('google:state')]); if (out.isConnected) draw(); }); load(); sc.on('plugins', load); sc.on('connections', load); return () => sc.end();
}
export function installPlugins(addView) { addView('plugins', { label: 'Plugins', icon: 'plugin', view: (root, id) => id && !id.startsWith('find/') ? detail(root, id) : store(root, id?.slice(5)), after: 'automations' }); }
