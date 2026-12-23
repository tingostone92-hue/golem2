// Creations: what Golem and his agents made. The page with all of them, and the viewer that opens next to a chat or on its own.
import { h, fill, icon, iconBtn, call, run, toast, menu, markdown, promptBox, confirmBox, ago, stamp, page, empty, plural } from './lib.js';
import { state, on, nav, scope, emit } from './state.js';
import * as panel from './panel.js';
import { fixWithClaude, pasteFix, showNotes } from './fixes.js';
import { current, focusBox } from './chat.js';
// In a small window the viewer lies over the chat instead of next to it.
const roomy = () => innerWidth > 1100;
const KIND = { document: ['file', 'Document'], code: ['command', 'Code'], page: ['computer', 'Web page'], picture: ['image', 'Picture'] };
const LANG = { js: 'JavaScript', javascript: 'JavaScript', ts: 'TypeScript', typescript: 'TypeScript', py: 'Python', html: 'HTML', css: 'CSS', json: 'JSON', cpp: 'C++', csharp: 'C#', cs: 'C#', php: 'PHP', sql: 'SQL', sh: 'Shell', bash: 'Shell' };
export const kindOf = c => c.kind === 'code' && c.language ? LANG[c.language] || c.language[0].toUpperCase() + c.language.slice(1) : KIND[c.kind][1];
const who = by => by === 'owner' ? 'you' : by === 'golem' ? 'Golem' : by === 'claude' ? 'Claude' : state.team.agents.find(a => a.id === by)?.name || 'an agent';

// ---- code with colours ----
const WORDS = new Set('abstract and as async await begin bool boolean break case catch char class const continue def default del do double elif else elseif end enum export extends false final finally float for foreach from func function global if implements import in instanceof int interface is lambda let local long match namespace new nil none None not null or package pass private protected public raise repeat require return self static string struct super switch then this throw True False true try type typeof undefined union until using var void when where while with yield select insert update delete into values join on group order by'.split(' '));
const TOKENS = /(\/\/[^\n]*|\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->)|(--\[\[[\s\S]*?\]\]|--[^\n]*|#[^\n]*)|("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`)|(\b\d[\w.]*\b)|([A-Za-z_][\w]*)/g;
const HASH = new Set(['python', 'py', 'ruby', 'rb', 'bash', 'sh', 'shell', 'yaml', 'yml', 'r', 'toml', 'powershell', 'ps1', 'php']), DASH = new Set(['lua', 'luau', 'sql', 'haskell']);
function coloured(text, language) {
  if (text.length > 120000) return [text]; const out = []; let at = 0, plain = ''; const flush = () => { if (plain) out.push(plain); plain = ''; };
  const rx = new RegExp(TOKENS.source, 'g');
  for (let m; (m = rx.exec(text));) {
    const t = m[0], comment = m[1] !== undefined ? !(HASH.has(language) || DASH.has(language)) || t.startsWith('/*') : m[2] !== undefined && (t[0] === '#' ? HASH : DASH).has(language), cls = comment ? 'cm' : m[3] !== undefined ? 'st' : m[4] !== undefined ? 'nu' : m[5] !== undefined && WORDS.has(t) ? 'kw' : '';
    plain += text.slice(at, m.index); if ((m[1] !== undefined || m[2] !== undefined) && !comment) { plain += t[0]; at = rx.lastIndex = m.index + 1; continue; }
    if (cls) { flush(); out.push(h('span', { class: cls }, t)); } else plain += t; at = m.index + t.length;
  }
  plain += text.slice(at); flush(); return out;
}
const codeView = (text, language) => { const n = text.split('\n').length; return h('div.codeview', h('pre.gutter', { 'aria-hidden': 'true' }, Array.from({ length: n }, (_, i) => i + 1).join('\n')), h('pre.code', { tabIndex: 0 }, h('code', coloured(text, language)))); };

// ---- the viewer ----
// beside: it sits next to a chat, so changes can be asked for right there.
export function viewer(root, id, { version = 0, beside = false, onclose } = {}) {
  let problem = '', c = null, show = 'preview', n = version, gone = false, full = null; const head = h('div.made-head'), body = h('div.made-body'), foot = h('div.made-foot'), sc = scope(); fill(root, h('div.made', head, body, foot));
  const fail = e => { if (gone) return; c = null; fill(head, h('span.grow'), iconBtn('close', 'Close', onclose)); fill(body, empty(e.message)); fill(foot); };
  const load = async (v = n) => { try { await keepNow(); const x = await call('creations:get', { id, version: v }); if (gone) return; if (c && x.version !== c.version) problem = ''; c = x; n = v; draw(); } catch (e) { fail(e); } };
  const newest = () => c.versions.at(-1).n, step = d => { const i = c.versions.findIndex(v => v.n === c.version) + d; if (c.versions[i]) load(c.versions[i].n === newest() ? 0 : c.versions[i].n); };
  const ask = text => { if (beside) { if (!roomy()) panel.toggle(false); focusBox(text); return; } if (c.hasChat) { nav.go('chat/' + c.chatId); setTimeout(() => { beforeOpen = { id, chatId: c.chatId, text }; tryOpen(); }, 0); } else nav.draft(text); };
  const isPage = () => ['page', 'picture'].includes(c.kind), canPreview = () => c.kind !== 'code';
  function draw() {
    const [ic] = KIND[c.kind], old = c.version !== newest();
    fill(head, icon(ic, 18), h('div.made-name', h('b', { title: c.title }, c.title), h('span.muted.small', `${kindOf(c)} · by ${who(c.versions.find(v => v.n === c.version).by)}`)),
      canPreview() && h('div.seg', [['preview', 'Preview'], ['code', c.kind === 'document' ? 'Text' : 'Code']].map(([v, l]) => h('button', { class: show === v ? 'on' : '', 'aria-pressed': String(show === v), onclick: () => { show = v; draw(); } }, l))),
      iconBtn('copy', 'Copy', () => { navigator.clipboard.writeText(c.text); toast('Copied.'); }), iconBtn('download', 'Download', run(async () => { if (await call('creations:download', { id, version: c.version })) toast('Saved.'); })),
      iconBtn('more', 'More', run(async e => { const at = e.currentTarget; await keepNow(); const holds = c.kind === 'page' && await call('creations:has-data', { id }); menu(at, [holds && { label: 'Clear what is saved in it', icon: 'trash', run: clear }, { label: 'Change it myself', icon: 'edit', run: edit }, { label: 'Rename', icon: 'edit', run: run(async () => { const t = await promptBox('Rename', { value: c.title }); if (t?.trim()) { await call('creations:rename', { id, title: t.trim().slice(0, 100) }); load(); } }) }, beside ? { label: 'Open as a page', icon: 'external', run: () => nav.go('creations/' + id) } : c.hasChat && { label: 'Go to its chat', icon: 'chats', run: () => nav.go('chat/' + c.chatId) }, '-', { label: 'Delete', icon: 'trash', danger: true, run: run(async () => { if (await confirmBox('Delete this creation?', `"${c.title}" and all its versions will be gone for good.`, 'Delete', true)) { gone = true; kept = null; await call('creations:remove', { id }); onclose(); } }) }]); })),
      iconBtn('close', beside ? 'Close' : 'All creations', onclose));
    full = null; fill(body, show === 'preview' && canPreview() ? isPage() ? frame() : h('div.paper', markdown(c.text)) : codeView(c.text, c.kind === 'code' ? c.language : c.kind === 'document' ? 'markdown' : 'html'));
    fill(foot, iconBtn('back', 'Older version', () => step(-1), c.versions[0].n === c.version ? 'dim' : ''), h('span.small', `Version ${c.version} of ${newest()}`), iconBtn('forward', 'Newer version', () => step(1), old ? '' : 'dim'), h('span.muted.small.grow', stamp(c.versions.find(v => v.n === c.version).t)),
      old ? h('button.btn.sm', { onclick: run(async () => { await call('creations:save', { id, text: c.text }); toast('This is the newest version again.'); load(0); }) }, 'Use this version') : h('button.btn.sm', { onclick: () => ask(beside ? `Change "${c.title}": ` : `Change my creation "${c.title}": `) }, icon('edit', 14), 'Ask for a change'), !old && h('button.btn.sm', { onclick: () => fixWithClaude(c, problem) }, 'Fix with Claude'));
  }
  // The page runs cut off from Golem and the internet. The only thing it can tell us is that something in it went wrong.
  function frame() { full = h('iframe.live', { title: c.title, sandbox: 'allow-scripts allow-forms', referrerPolicy: 'no-referrer', src: `golem://creation/${id}/${c.version}` }); return full; }
  // What the page saves for itself goes into Golem's own store, at most twice a second.
  let kept = null, keepTimer = null; const keepNow = async () => { clearTimeout(keepTimer); keepTimer = null; if (!kept) return; const data = kept; kept = null; try { await call('creations:keep', { id, data }); } catch { /* too much, or deleted meanwhile */ } };
  const heard = e => {
    if (full && e.source === full.contentWindow && e.data?.golem === 'keep' && e.data.data && typeof e.data.data === 'object') { kept = JSON.stringify(e.data.data); keepTimer ||= setTimeout(keepNow, 500); return; }
    if (!full || e.source !== full.contentWindow || e.data?.golem !== 'problem' || typeof e.data.text !== 'string' || body.querySelector('.problem')) return; const text = e.data.text.slice(0, 300); problem = text;
    body.append(h('div.problem', icon('warning', 16), h('span', 'Something in this page does not work: ' + text), h('button.link', { onclick: () => ask(`Fix this problem in "${c.title}": ${text}`) }, 'Ask Golem to fix it')));
  }; addEventListener('message', heard);
  const clear = run(async () => { if (await confirmBox('Clear what is saved in it?', `What you entered in "${c.title}" will be gone. The page itself stays.`, 'Clear', true)) { kept = null; await call('creations:keep', { id, data: '{}' }); draw(); } });
  function edit() {
    const box = h('textarea.input.made-edit', { value: c.text, spellcheck: c.kind === 'document', 'aria-label': 'Text of ' + c.title }); full = null; fill(body, box); box.focus(); box.setSelectionRange(0, 0); box.scrollTop = 0;
    fill(foot, h('span.muted.small.grow', 'Saving makes a new version. The old one is kept.'), h('button.btn.sm', { onclick: draw }, 'Cancel'), h('button.btn.sm.primary', { onclick: run(async () => { await call('creations:save', { id, text: box.value }); toast('Saved as a new version.'); load(0); }) }, 'Save'));
  }
  // Something newer arrives while it is open: show it, unless the owner is typing in it or looking at an old one.
  sc.on('creations', rows => { const r = rows.find(x => x.id === id); if (!r) { if (c) fail(new Error('That creation is gone.')); return; } if (c && !n && (r.version !== c.version || r.title !== c.title) && !body.querySelector('.made-edit')) load(0); });
  load(); return { end() { keepNow(); gone = true; sc.end(); removeEventListener('message', heard); }, to: v => load(v) };
}

// ---- next to a chat ----
let side = null, beforeOpen = null; const seen = new Set(), key = m => m.id + '/' + m.version;
export function openBeside(id, version = 0) {
  if (side?.id === id) { side.view.to(version); return; } const el = h('div.made-side'), mine = { id, el, view: viewer(el, id, { version, beside: true, onclose: () => panel.toggle(false) }) }; panel.beside(el, () => { mine.view.end(); if (side === mine) side = null; }); side = mine;
}
function tryOpen() { const b = beforeOpen; if (!b || current.id !== b.chatId || !current.chat) return; beforeOpen = null; if (roomy()) openBeside(b.id); if (b.text) setTimeout(() => focusBox(b.text), 60); }
const madeIn = m => [...(m.steps || []).filter(s => s.creation && s.status === 'done').map(s => s.creation), ...(m.creations || [])];
export function madeCard(m) { const [ic] = KIND[m.kind] || KIND.document; return h('div.madebit', h('button.madecard', { onclick: () => openBeside(m.id) }, h('span.made-ic', icon(ic, 20)), h('span.grow', h('b', m.title), h('span.muted.small', `${kindOf(m)} · Version ${m.version}`)), h('span.muted.small', 'Open')), h('button.link.small', { onclick: () => fixWithClaude(m) }, 'Fix with Claude')); }

// ---- all of them ----
function creationsView(root, id) {
  if (id) { const box = h('div.made-page'); root.append(box); const v = viewer(box, id, { onclose: () => nav.go('creations') }); return () => v.end(); }
  const sc = scope(), out = h('div'), find = h('input.input', { type: 'search', placeholder: 'Find a creation', 'aria-label': 'Find a creation', oninput: () => draw() }), kinds = h('div.chips'); let rows = null, kind = '', shown = 60;
  root.append(page('Creations', 'Everything you, Golem and your agents made: documents, code, web pages and pictures.', h('div.row.made-tools', find, kinds, h('span.grow'), h('button.btn', { onclick: run(showNotes) }, 'Notes'), h('button.btn', { onclick: () => pasteFix() }, 'Paste a fix'), h('button.btn.primary', { onclick: () => nav.draft('Make me ') }, icon('plus', 15), 'New creation')), out));
  const draw = () => {
    if (!rows) return; const words = find.value.toLowerCase().split(/\s+/).filter(Boolean), hits = rows.filter(c => (!kind || c.kind === kind) && words.every(w => `${c.title} ${kindOf(c)}`.toLowerCase().includes(w)));
    fill(kinds, [['', 'All'], ...Object.entries(KIND).map(([k, v]) => [k, { document: 'Documents', code: 'Code', page: 'Web pages', picture: 'Pictures' }[k]])].map(([k, l]) => h('button.chip', { class: kind === k ? 'on' : '', 'aria-pressed': String(kind === k), onclick: () => { kind = k; draw(); } }, l)));
    fill(out, hits.length ? h('div.cards.mades', hits.slice(0, shown).map(c => h('button.card.madebox', { onclick: () => nav.go('creations/' + c.id) }, h('span.made-ic', icon(KIND[c.kind][0], 22)), h('b', c.title), h('span.muted.small', [kindOf(c), c.count > 1 && plural(c.count, 'version'), ago(c.updated)].filter(Boolean).join(' · ')), c.hidden && h('span.muted.small', 'From a private chat, not saved')))) : empty(rows.length ? 'Nothing fits that.' : 'Nothing yet. Ask Golem to make something, such as "make me a page that quizzes me on Spanish verbs".'), hits.length > shown && h('button.btn', { onclick: () => { shown += 60; draw(); } }, 'Show more'));
  };
  call('creations:list').then(r => { rows = r; draw(); }).catch(e => toast(e.message, { bad: true })); sc.on('creations', r => { rows = r; draw(); }); return () => sc.end();
}
export function installCreations(addView) {
  addView('creations', creationsView); state.features.madeCard = madeCard; state.features.madeIn = madeIn;
  // Like Claude: what is being made opens by itself next to the chat, when there is room for it.
  on('chat', e => { if (e.chatId !== current.id || !['delta', 'done'].includes(e.type)) return; for (const m of madeIn(e.message)) if (!seen.has(key(m))) { seen.add(key(m)); if (roomy()) openBeside(m.id); } });
  on('chat-open', c => { if (side && !(c && [...(c.messages || []), c.partial || {}].some(m => madeIn(m).some(x => x.id === side.id)))) panel.toggle(false); setTimeout(tryOpen, 0); });
  on('chat-closed', () => { if (side) panel.toggle(false); });
}
