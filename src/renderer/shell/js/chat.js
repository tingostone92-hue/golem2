// Conversations: messages, streaming replies, what Golem did, approvals in place, and the message box.
import { h, fill, icon, iconBtn, call, run, toast, menu, markdown, promptBox, confirmBox, stamp, readImage, safeLink, ago } from './lib.js';
import { state, on, emit, nav, scope } from './state.js';
export const current = { chat: null, id: '', isPrivate: false };
const drafts = new Map();
const STATUS = { done: ['check', 'Done'], running: ['', 'Working'], waiting: ['shield', 'Needs your OK'], failed: ['warning', 'Did not work'], blocked: ['shield', 'Blocked'], denied: ['close', 'You said no'], expired: ['clock', 'No answer in time'], stopped: ['stop', 'Stopped'] };

export function approvalCard(a, compact = false) {
  const facts = Object.entries(a.input || {}).filter(([, v]) => v !== undefined && v !== '' && !(Array.isArray(v) && !v.length)).map(([k, v]) => h('div.fact', h('span', k.replace(/_/g, ' ')), h('b', typeof v === 'object' ? JSON.stringify(v) : String(v))));
  const answer = yes => run(async e => { const box = e.target.closest('.approval'); box.querySelectorAll('button').forEach(b => { b.disabled = true; }); try { const r = await call('approvals:answer', { id: a.id, yes }); if (r.status === 'failed') toast(r.message, { bad: true }); } catch (err) { box.querySelectorAll('button').forEach(b => { b.disabled = false; }); throw err; } });
  return h('div.approval', { class: compact ? 'compact' : '', data: { id: a.id } }, h('div.approval-title', icon('shield', 17), h('b', a.title), a.level >= 4 && h('span.badge.warn', 'always asks')), a.summary && h('p', a.summary), facts.length > 0 && h('details', h('summary', 'Exactly what will happen'), h('div.facts', facts)), h('p.muted.small', a.reason + '.'), h('div.row', h('button.btn.primary.sm', { onclick: answer(true) }, 'Allow once'), h('button.btn.sm', { onclick: answer(false) }, 'Don\'t allow')));
}
function stepRow(s) {
  const [ic, word] = STATUS[s.status] || STATUS.done, ap = s.status === 'waiting' && state.approvals.find(a => a.id === s.approvalId);
  if (ap) return approvalCard(ap);
  return h('div.step', { class: s.status }, ic ? icon(ic, 15) : h('span.spin'), h('div.step-text', h('span', s.title, s.status !== 'done' && s.status !== 'running' ? h('em', ' · ' + word) : ''), s.detail && h('div.muted.small', s.detail), s.warning && h('div.warnline', icon('warning', 14), s.warning),
    s.sources?.length && h('div.sources', s.sources.map(x => h('span.source', safeLink(x.url, x.title || x.url)))) ), s.open && h('button.link', { onclick: () => nav.go(s.open) }, 'Open'), s.undo && h('button.link', { onclick: run(async e => { await call('undo:run', { id: s.undo }); e.target.replaceWith(h('span.muted.small', 'Undone')); }) }, 'Undo'));
}
function messageEl(m, live = false) {
  if (m.role === 'user') return h('div.msg.user', { data: { id: m.id } }, h('div.bubble', m.images?.length && h('div.shots', m.images.map(src => h('img', { src, alt: 'Attached picture' }))), m.text && h('div.plain', m.text)), h('div.msg-tools', iconBtn('copy', 'Copy', () => { navigator.clipboard.writeText(m.text); toast('Copied.'); }), h('span.muted.small', stamp(m.t))));
  const el = h('div.msg.golem', { data: { id: m.id } });
  if (m.steps?.length) el.append(h('div.steps', m.steps.map(stepRow)));
  if (m.text) el.append(markdown(m.text));
  if (live && !m.text && !m.steps?.some(s => ['running', 'waiting'].includes(s.status))) el.append(h('div.thinking', h('i'), h('i'), h('i')));
  if (m.note) el.append(h('p.muted.small', m.note));
  if (m.cut) el.append(h('p.muted.small', 'The answer hit the length limit. Ask Golem to carry on.'));
  if (m.stopped) el.append(h('p.muted.small', 'You stopped this reply.'));
  if (m.error) el.append(h('div.problem', icon('warning', 16), h('span', m.error), ['no-key', 'no-provider', 'config', 'auth', 'private', 'model'].includes(m.code) && h('button.link', { onclick: () => nav.go('settings/ai') }, 'Open AI settings')));
  if (m.remembered?.length) el.append(h('div.step', icon('memory', 15), h('div.step-text', 'Worth remembering? ', h('span.muted', m.remembered.join(' · '))), h('button.link', { onclick: () => nav.go('knowledge') }, 'Review')));
  if (!live) el.append(h('div.msg-tools', m.text && iconBtn('copy', 'Copy', () => { navigator.clipboard.writeText(m.text); toast('Copied.'); }), m.text && iconBtn('speaker', 'Read aloud', () => emit('speak', m.text)), iconBtn('retry', 'Try again', run(async () => { show(await call('chats:retry', { id: current.id })); })), h('span.muted.small', stamp(m.t))));
  return el;
}

let list = null, scroller = null, box = null, liveEl = null, queued = null;
const atEnd = () => !scroller || scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 90;
const toEnd = () => { if (scroller) scroller.scrollTop = scroller.scrollHeight; };
function daybreak(m, prev) { if (prev && Date.parse(m.t) - Date.parse(prev.t) < 3 * 3600e3) return null; return h('div.break', h('span', stamp(m.t))); }
function draw() {
  if (!list) return; const c = current.chat; liveEl = null;
  if (!c) { fill(list, welcome()); list.classList.add('new'); return; }
  list.classList.remove('new'); const kids = []; c.messages.forEach((m, i) => { kids.push(daybreak(m, c.messages[i - 1]), messageEl(m)); });
  if (c.running) { liveEl = messageEl(c.partial || { role: 'assistant', id: 'live', text: '', steps: [] }, true); kids.push(liveEl); }
  fill(list, ...kids.filter(Boolean)); drawBox();
}
function welcome() {
  const n = new Date().getHours(), hi = n < 5 ? 'Up late' : n < 12 ? 'Morning' : n < 18 ? 'Afternoon' : 'Evening', t = state.today, lines = [];
  if (t?.training?.length) { const left = t.training.filter(x => !x.done && !x.ramp); lines.push([`${left.length} training ${left.length === 1 ? 'item' : 'items'} left today`, 'command']); }
  if (t?.assignments?.length) lines.push([`${t.assignments.length} open ${t.assignments.length === 1 ? 'assignment' : 'assignments'}`, 'tab/school']);
  if (state.approvals.length) lines.push([`${state.approvals.length} waiting for your OK`, 'approvals']);
  const ideas = ['Plan my afternoon', 'What\'s due this week?', 'How should I train today?', 'Remind me tomorrow at 7 to pack my gear'];
  return h('div.welcome', h('div.ball', { 'aria-hidden': 'true' }), h('h1', `${hi}, ${state.prefs.nick}`), lines.length > 0 && h('p.hints', lines.map(([a, go]) => h('button.link', { onclick: () => nav.go(go) }, a))),
    !state.ai.ready ? h('div.note', h('p', 'Pick an AI provider to start chatting. Everything else already works without one.'), h('button.btn.primary', { onclick: () => nav.go('settings/ai') }, 'Choose a provider')) : h('div.chips', ideas.map(x => h('button.chip', { onclick: () => send(x) }, x))), current.isPrivate && h('p.muted.small', icon('ghost', 15), ' Private chat. It is not saved, and Golem will not suggest memories from it.'));
}
export function show(chat) { current.chat = chat; current.id = chat?.id || ''; if (chat) current.isPrivate = !!chat.private; draw(); toEnd(); drawTop(); drawBox(); emit('chat-open', chat); }

export async function send(text, images = []) {
  try {
    const had = current.id, chat = await call('chats:send', { chatId: current.id || undefined, text, images, isPrivate: current.isPrivate });
    if (nav.current() !== (had ? 'chat/' + had : 'chat') && !nav.current().startsWith('chat')) current.chat = chat;
    show(chat); if (!had) nav.go('chat/' + chat.id, { quiet: true }); return true;
  } catch (e) { toast(e.message, { bad: true }); return false; }
}

// ---- message box ----
let pics = [];
function buildBox() {
  const input = h('textarea', { rows: 1, placeholder: 'Message Golem', 'aria-label': 'Message Golem', oninput: () => { size(); drafts.set(current.id, input.value); drawBox(); },
    onkeydown: e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); go(); } },
    onpaste: e => { const f = [...e.clipboardData.files].filter(x => x.type.startsWith('image/')); if (f.length) { e.preventDefault(); addPics(f); } } });
  const size = () => { input.style.height = 'auto'; input.style.height = Math.min(input.scrollHeight, innerHeight * 0.4) + 'px'; };
  const file = h('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true, onchange: () => { addPics([...file.files]); file.value = ''; } });
  const thumbs = h('div.thumbs'), sendBtn = h('button.send', { 'aria-label': 'Send', title: 'Send', onclick: () => current.chat?.running ? call('chats:stop', { id: current.id }) : go() });
  const extras = h('div.extras'), model = h('button.model', { onclick: () => nav.go('settings/ai') });
  const el = h('div.composer', { ondragover: e => e.preventDefault(), ondrop: e => { e.preventDefault(); addPics([...e.dataTransfer.files]); } }, thumbs, input, h('div.bar', iconBtn('plus', 'Add', e => menu(e.currentTarget, [{ label: 'Add a picture', icon: 'image', run: () => file.click() }, ...(state.features.addMenu || []).map(f => f()), !current.id && { label: 'Private chat', icon: 'ghost', on: current.isPrivate, run: () => { current.isPrivate = !current.isPrivate; draw(); } }])), extras, h('span.grow'), h('div.voice-slot'), sendBtn), file);
  const go = async () => { const t = input.value.trim(); if (!t && !pics.length || current.chat?.running) return; if (!state.ai.ready) { nav.go('settings/ai'); toast('Choose an AI provider first.'); return; } const keep = input.value, p = pics; input.value = ''; pics = []; size(); drawBox(); if (!await send(t, p)) { input.value = keep; pics = p; size(); drawBox(); } else { drafts.delete(''); drafts.delete(current.id); input.focus(); } };
  return { el, input, thumbs, sendBtn, model, size, go, voice: el.querySelector('.voice-slot'), wrap: h('div.composer-wrap', el, h('div.under', h('span.muted.small', 'Golem can be wrong. Check anything important.'), model)) };
}
async function addPics(files) { for (const f of files.slice(0, 6 - pics.length)) { try { pics.push(await readImage(f)); } catch (e) { toast(e.message, { bad: true }); } } drawBox(); }
function drawBox() {
  if (!box) return; const busy = !!current.chat?.running;
  fill(box.thumbs, ...pics.map((src, i) => h('div.thumb', h('img', { src, alt: 'Picture to send' }), iconBtn('close', 'Remove picture', () => { pics.splice(i, 1); drawBox(); }))));
  fill(box.sendBtn, icon(busy ? 'stop' : 'send', 18)); box.sendBtn.title = busy ? 'Stop' : 'Send'; box.sendBtn.setAttribute('aria-label', busy ? 'Stop' : 'Send'); box.sendBtn.classList.toggle('busy', busy); box.sendBtn.disabled = !busy && !box.input.value.trim() && !pics.length;
  const p = state.ai.providers?.find(x => x.id === state.ai.provider); fill(box.model, p ? h('span', (state.ai.model || p.model) + (p.local ? ' · on this PC' : '')) : 'No AI chosen');
}
export function focusBox(text) { if (!box) return; if (text) { box.input.value = text; box.size(); drawBox(); } box.input.focus(); }
export const boxVoice = () => box?.voice;
export const boxSend = () => box?.go();

function drawTop() {
  const c = current.chat;
  emit('top', { title: c ? c.title : current.isPrivate ? 'Private chat' : 'New chat', icon: c?.private || current.isPrivate ? 'ghost' : '', actions: c && !c.private ? e => chatMenu(e.currentTarget, c) : null });
}
export function chatMenu(anchor, c) {
  menu(anchor, [{ label: c.pinned ? 'Unpin' : 'Pin', icon: 'pin', run: run(async () => { await call('chats:pin', { id: c.id, pinned: !c.pinned }); if (current.chat?.id === c.id) current.chat.pinned = !c.pinned; }) },
    { label: 'Rename', icon: 'edit', run: run(async () => { const t = await promptBox('Rename chat', { value: c.title }); if (t?.trim()) { await call('chats:rename', { id: c.id, title: t.trim().slice(0, 80) }); if (current.chat?.id === c.id) { current.chat.title = t.trim(); drawTop(); } } }) },
    { label: 'Save as a file', icon: 'download', run: run(async () => { const full = await call('chats:get', { id: c.id }); await call('files:save-text', { name: c.title.replace(/[^\w -]/g, '').slice(0, 60).trim() + '.md', text: `# ${c.title}\n\n` + full.messages.map(m => `**${m.role === 'user' ? 'You' : 'Golem'}** (${stamp(m.t)})\n\n${m.text}`).join('\n\n') }); }) }, '-',
    { label: 'Delete', icon: 'trash', danger: true, run: run(async () => { if (await confirmBox('Delete this chat?', `"${c.title}" will be gone for good.`, 'Delete', true)) { await call('chats:delete', { id: c.id }); if (current.id === c.id) nav.go('chat'); } }) }]);
}

on('chat', e => {
  if (e.chatId !== current.id || !current.chat) return;
  if (e.type === 'delta') { const waiting = !!queued; queued = e.message; if (!waiting) { requestAnimationFrame(() => { if (!queued || !liveEl?.isConnected) { queued = null; return; } const stick = atEnd(), next = messageEl(queued, true); liveEl.replaceWith(next); liveEl = next; emit('context', queued); queued = null; if (stick) toEnd(); }); } }
  if (e.type === 'done') { queued = null; current.chat.messages.push(e.message); current.chat.running = false; const stick = atEnd(); draw(); if (stick) toEnd(); emit('context', e.message); if (state.prefs.speakReplies && e.message.text) emit('speak', e.message.text); }
  if (e.type === 'end') { current.chat.running = false; if (liveEl) { liveEl = null; draw(); } drawBox(); }
});
export function chatView(root, id) {
  const sc = scope(); box = buildBox(); list = h('div.messages', { role: 'log' }); scroller = h('div.scroll', list); root.append(scroller, box.wrap); emit('composer', box);
  sc.on('ai', drawBox); sc.on('today', () => { if (!current.chat) draw(); });
  if (id) call('chats:get', { id }).then(c => { if (nav.current() === 'chat/' + id) { show(c); box.input.value = drafts.get(id) || ''; box.size(); drawBox(); } }).catch(e => { toast(e.message, { bad: true }); nav.go('chat'); });
  else { show(null); box.input.value = drafts.get('') || ''; box.size(); drawBox(); }
  setTimeout(() => box?.input.focus(), 30);
  return () => { sc.end(); list = scroller = box = liveEl = null; pics = []; };
}
export function searchView(root) {
  const out = h('div.list'), input = h('input.input.big', { placeholder: 'Search your chats', oninput: () => find() });
  const find = async () => { const q = input.value.trim(), rows = q ? await call('chats:search', { query: q }) : state.chats; fill(out, ...(rows.length ? rows.map(c => h('button.item', { onclick: () => nav.go('chat/' + c.id) }, h('div', h('b', c.title), c.snippet && h('div.muted.small', c.snippet)), h('span.muted.small', ago(c.updated)))) : [h('p.muted', q ? 'No chat contains that.' : 'No chats yet.')])); };
  root.append(h('div.page', h('div.page-head', h('h1', 'Search')), input, out)); find(); setTimeout(() => input.focus(), 30);
}
