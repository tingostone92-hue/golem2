// Conversations: messages, streaming replies, what Golem did, approvals in place, and the message box.
import { h, fill, icon, iconBtn, call, run, toast, menu, markdown, promptBox, confirmBox, stamp, readImage, safeLink } from './lib.js';
import { state, on, emit, nav, scope } from './state.js';
import { loader } from './loaders.js';
import { golemBall } from './ball.js';
export const current = { chat: null, id: '', isPrivate: false, agent: '' };
const agentBy = id => [...state.team.agents, ...(state.team.staff || [])].find(a => a.id === id), agentOf = () => agentBy(current.chat?.agent || current.agent);
const tokenCount = text => Math.ceil(String(text || '').length / 4);
const tokenLabel = n => `~${Number(n || 0).toLocaleString()} tokens`;
// Where a chat lives: a project's conversation is on the page of the project.
const home = c => c?.talk && c.project ? 'projects/' + c.project : c?.id ? 'chat/' + c.id : 'chat';
// "@Writer make it shorter" goes to the Writer.
export const mentioned = (text, staff = false) => { const t = text.toLowerCase(); return [...state.team.agents, ...(staff && state.team.staff || [])].sort((a, b) => b.name.length - a.name.length).find(a => [a.name, a.was].some(n => n && t.startsWith('@' + n.toLowerCase()) && !/[\p{L}\p{N}]/u.test(t[n.length + 1] || ' '))); };
const drafts = new Map();
const STATUS = { done: ['check', 'Done'], running: ['', 'Working'], waiting: ['shield', 'Needs your OK'], failed: ['warning', 'Did not work'], blocked: ['shield', 'Blocked'], denied: ['close', 'You said no'], expired: ['clock', 'No answer in time'], stopped: ['stop', 'Stopped'] };

export function approvalCard(a, compact = false) {
  const facts = Object.entries(a.input || {}).filter(([, v]) => v !== undefined && v !== '' && !(Array.isArray(v) && !v.length)).map(([k, v]) => h('div.fact', h('span', k.replace(/_/g, ' ')), h('b', typeof v === 'object' ? JSON.stringify(v) : String(v))));
  const answer = yes => run(async e => { const box = e.target.closest('.approval'); box.querySelectorAll('button').forEach(b => { b.disabled = true; }); try { const r = await call('approvals:answer', { id: a.id, yes }); if (r.status === 'failed') toast(r.message, { bad: true }); } catch (err) { box.querySelectorAll('button').forEach(b => { b.disabled = false; }); throw err; } });
  return h('div.approval', { class: compact ? 'compact' : '', data: { id: a.id } }, h('div.approval-title', icon('shield', 17), h('b', a.title), a.level >= 4 && h('span.badge.warn', 'always asks')), a.summary && h('p', a.summary), facts.length > 0 && h('details', h('summary', 'Exactly what will happen'), h('div.facts', facts)), h('p.muted.small', a.reason + '.'), h('div.row', h('button.btn.primary.sm', { onclick: answer(true) }, 'Allow once'), h('button.btn.sm', { onclick: answer(false) }, 'Don\'t allow')));
}
function stepRow(s, who = 'golem') {
  const [ic, word] = STATUS[s.status] || STATUS.done, ap = s.status === 'waiting' && state.approvals.find(a => a.id === s.approvalId);
  if (ap) return approvalCard(ap);
  if (s.creation && s.status === 'done') return state.features.madeCard(s.creation);
  return h('div.step', { class: s.status }, ic ? icon(ic, 15) : loader(who), h('div.step-text', h('span', s.title, s.status !== 'done' && s.status !== 'running' ? h('em', ' · ' + word) : ''), s.detail && h('div.muted.small', s.detail), s.warning && h('div.warnline', icon('warning', 14), s.warning),
    s.sources?.length && h('div.sources', s.sources.map(x => h('span.source', safeLink(x.url, x.title || x.url)))),
    s.checks?.length > 0 && h('details.checks', { open: s.checks.some(c => !c.ok) }, h('summary', 'What Golem checked'), s.checks.map(c => h('div.checkrow', { class: c.ok ? 'ok' : 'bad' }, icon(c.ok ? 'check' : 'close', 13), h('span', c.name, c.why && h('em', ' · ' + c.why))))) ), s.open && h('button.link', { onclick: () => nav.go(s.open) }, 'Open'), s.undo && h('button.link', { onclick: run(async e => { await call('undo:run', { id: s.undo }); e.target.replaceWith(h('span.muted.small', 'Undone')); }) }, 'Undo'));
}
function messageEl(m, live = false) {
  if (m.role === 'user') return h('div.msg.user', { data: { id: m.id } }, h('div.bubble', m.images?.length && h('div.shots', m.images.map(src => h('img', { src, alt: 'Attached picture' }))), m.text && h('div.plain', m.text)), h('div.msg-tools', iconBtn('copy', 'Copy', () => { navigator.clipboard.writeText(m.text); toast('Copied.'); }), h('span.muted.small', tokenLabel(tokenCount(m.text))), h('span.muted.small', stamp(m.t))));
  const el = h('div.msg.golem', { data: { id: m.id } }), who = current.chat?.talk ? m.agent || current.chat.agent || 'orchestrator' : m.agent || current.chat?.agent || 'golem';
  if (current.chat?.talk || m.agent) { const a = agentBy(m.agent || current.chat.agent || 'orchestrator') || { name: m.agent && m.agent !== 'golem' ? 'An agent that was removed' : 'High John', icon: 'orb' }; el.append(h('div.byline', icon(a.icon, 15), a.name)); }
  if (m.steps?.length) el.append(h('div.steps', m.steps.map(s => stepRow(s, who))));
  if (m.text) el.append(markdown(m.text));
  if (m.creations?.length) el.append(h('div.madecards', m.creations.map(state.features.madeCard)));
  if (live && !m.text && !m.steps?.some(s => ['running', 'waiting'].includes(s.status))) el.append(h('div.thinking', loader(who, { size: 28, label: `${agentBy(who)?.name || 'High John'} is working` })));
  const habit = m.used?.find(u => u.title?.startsWith('Habit: ')); if (m.model && !live) el.append(h('p.muted.small.madeby', `Written with ${m.model}${habit ? ' · ' + habit.title : ''}`));
  if (m.note) el.append(h('p.muted.small', m.note));
  if (m.cut) el.append(h('p.muted.small', 'The answer hit the length limit. Ask Golem to carry on.'));
  if (m.stopped) el.append(h('p.muted.small', 'You stopped this reply.'));
  if (m.error) el.append(h('div.problem', icon('warning', 16), h('span', m.error), ['no-key', 'no-provider', 'config', 'auth', 'private', 'model'].includes(m.code) && h('button.link', { onclick: () => nav.go('settings/ai') }, 'Open AI settings')));
  if (m.remembered?.length) el.append(h('div.step', icon('memory', 15), h('div.step-text', 'Worth remembering? ', h('span.muted', m.remembered.join(' · '))), h('button.link', { onclick: () => nav.go('knowledge') }, 'Review')));
  el.append(h('div.msg-tools', h('span.muted.small', tokenLabel(tokenCount(m.text))), !live && m.text && iconBtn('copy', 'Copy', () => { navigator.clipboard.writeText(m.text); toast('Copied.'); }), !live && m.text && iconBtn('speaker', 'Read aloud', () => emit('speak', m.text)), !live && iconBtn('retry', 'Try again', run(async () => { show(await call('chats:retry', { id: current.id })); })), !live && h('span.muted.small', stamp(m.t))));
  return el;
}

let list = null, scroller = null, box = null, liveEl = null, queued = null;
const atEnd = () => !scroller || scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 90;
const toEnd = () => { if (scroller) scroller.scrollTop = scroller.scrollHeight; };
function daybreak(m, prev) { if (prev && Date.parse(m.t) - Date.parse(prev.t) < 3 * 3600e3) return null; return h('div.break', h('span', stamp(m.t))); }
function draw() {
  if (!list) return; const c = current.chat; liveEl = null;
  if (!c) { ball ||= golemBall(); if (!ball.el.isConnected || current.isPrivate !== wasPrivate) fill(list, welcome()); list.classList.add('new'); return; }
  dropBall(); list.classList.remove('new'); const kids = []; c.messages.forEach((m, i) => { kids.push(daybreak(m, c.messages[i - 1]), messageEl(m)); });
  if (c.running) { liveEl = messageEl(c.partial || { role: 'assistant', id: 'live', text: '', steps: [] }, true); kids.push(liveEl); }
  fill(list, ...kids.filter(Boolean)); drawBox();
}
// A new chat shows only the Golem ball with the assignments around it.
let ball = null, wasPrivate = false; const dropBall = () => { ball?.end(); ball = null; };
function welcome() {
  wasPrivate = current.isPrivate;
  return h('div.welcome', ball.el, !state.ai.ready && h('button.btn', { onclick: () => nav.go('settings/ai') }, 'Choose a provider to start chatting'), current.isPrivate && h('p.muted.small', icon('ghost', 15), ' Private chat. It is not saved, and Golem will not suggest memories from it.'));
}
export function show(chat) { current.chat = chat; current.id = chat?.id || ''; if (chat) current.isPrivate = !!chat.private; if (chat) current.agent = ''; draw(); toEnd(); drawTop(); drawBox(); emit('chat-open', chat); }

export async function send(text, images = []) {
  try {
    const had = current.id, to = !current.isPrivate && mentioned(text)?.id, first = !had && (to || current.agent), chat = await call('chats:send', { chatId: had || undefined, text, images, isPrivate: current.isPrivate, ...(first ? { agent: first } : {}), ...(had && to ? { to } : {}) }), moved = had && home(chat) !== nav.current();
    if (moved) { drafts.delete(had); state.team = await call('team:get'); if (current.id === had) nav.go(home(chat)); return true; }
    show(chat); if (!had) nav.go('chat/' + chat.id, { quiet: true }); return true;
  } catch (e) { toast(e.message, { bad: true }); return false; }
}

// ---- message box ----
let pics = [];
function buildBox() {
  const input = h('textarea', { rows: 1, placeholder: 'Message Golem', 'aria-label': 'Message', oninput: () => { size(); drafts.set(current.id, input.value); drawBox(); },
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
  box.input.placeholder = current.chat?.talk ? 'Message your team, or @ one of them' : agentOf() ? `Message ${agentOf().name}` : 'Message Golem'; const p = state.ai.providers?.find(x => x.id === state.ai.provider); fill(box.model, p ? h('span', (state.ai.model || p.model) + (p.local ? ' · on this PC' : '')) : 'No AI chosen');
}
export function focusBox(text) { if (!box) return; if (text) { box.input.value = text; box.size(); drawBox(); } box.input.focus(); }
export const boxVoice = () => box?.voice;
export const boxSend = () => box?.go();

// Brings another agent into the conversation, which makes it a project.
export function loopMenu(anchor, c, members = []) {
  menu(anchor, state.team.agents.filter(a => !members.includes(a.id) && a.id !== c.agent).map(a => ({ label: a.name, icon: a.icon, run: run(async () => { const p = await call('team:loop-in', { chatId: c.id, agent: a.id }); state.team = await call('team:get'); emit('team', state.team); toast(`${a.name} is in. This is now a project.`); nav.go('projects/' + p.id); }) })));
}
function drawTop() {
  const c = current.chat; if (c?.talk) return; // the page of the project draws its own
  const total = (c?.messages || []).reduce((n, m) => n + tokenCount(m.text), 0) + (c?.partial ? tokenCount(c.partial.text) : 0);
  emit('top', { tools: c && !c.private && !c.project ? [h('button.btn.sm', { title: 'Bring another agent into this chat. It then becomes a project.', onclick: e => loopMenu(e.currentTarget, c) }, icon('team', 15), 'Loop in')] : [], clear: !c, title: c ? c.title : current.isPrivate ? 'Private chat' : agentOf()?.name || '', note: c ? `${agentOf()?.name ? agentOf().name + ' · ' : ''}${tokenLabel(total)}` : '', icon: c?.private || current.isPrivate ? 'ghost' : !c && agentOf()?.icon || '', actions: c && !c.private ? e => chatMenu(e.currentTarget, c) : null });
}
export function chatMenu(anchor, c) {
  menu(anchor, [{ label: c.pinned ? 'Unpin' : 'Pin', icon: 'pin', run: run(async () => { await call('chats:pin', { id: c.id, pinned: !c.pinned }); if (current.chat?.id === c.id) current.chat.pinned = !c.pinned; }) },
    { label: 'Rename', icon: 'edit', run: run(async () => { const t = await promptBox('Rename chat', { value: c.title }); if (t?.trim()) { await call('chats:rename', { id: c.id, title: t.trim().slice(0, 80) }); if (current.chat?.id === c.id) { current.chat.title = t.trim(); drawTop(); } } }) },
    { label: 'Save as a file', icon: 'download', run: run(async () => { const full = await call('chats:get', { id: c.id }); await call('files:save-text', { name: c.title.replace(/[^\w -]/g, '').slice(0, 60).trim() + '.md', text: `# ${c.title}\n\n` + full.messages.map(m => `**${m.role === 'user' ? 'You' : 'Golem'}** (${stamp(m.t)})\n\n${m.text}`).join('\n\n') }); }) }, '-',
    { label: 'Delete', icon: 'trash', danger: true, run: run(async () => { if (await confirmBox('Delete this chat?', `"${c.title}" will be gone for good.`, 'Delete', true)) { await call('chats:delete', { id: c.id }); if (current.id === c.id) nav.go('chat'); } }) }]);
}

on('chat', e => {
  if (e.chatId !== current.id || !current.chat || !list) return;
  if (e.type === 'add') { current.chat.messages.push(e.message); const stick = atEnd(); draw(); if (stick) toEnd(); return; }
  if (e.type === 'delta') { current.chat.partial = e.message; drawTop(); }
  if (e.type === 'delta') { const waiting = !!queued; queued = e.message; if (!waiting) { requestAnimationFrame(() => { if (!queued || !liveEl?.isConnected) { queued = null; return; } const stick = atEnd(), next = messageEl(queued, true); liveEl.replaceWith(next); liveEl = next; emit('context', queued); queued = null; if (stick) toEnd(); }); } }
  if (e.type === 'done') { queued = null; current.chat.messages.push(e.message); current.chat.running = false; delete current.chat.partial; const stick = atEnd(); draw(); drawTop(); if (stick) toEnd(); emit('context', e.message); if (state.prefs.speakReplies && e.message.text) emit('speak', e.message.text); }
  if (e.type === 'end') { current.chat.running = false; delete current.chat.partial; if (liveEl) { liveEl = null; draw(); } drawBox(); }
});
// A direct message that Golem turned into a project moves to the project's page.
on('team', () => { const c = current.chat; if (!list || !c || c.talk || nav.current() !== 'chat/' + c.id) return; const p = state.team.projects.find(x => x.talkId === c.id); if (p) nav.go('projects/' + p.id); });
// above: something to show over the conversation. ready: called with the chat once it is there.
export function chatView(root, id, { above, ready } = {}) {
  const sc = scope(), at = nav.current(); box = buildBox(); list = h('div.messages', { role: 'log' }); scroller = h('div.scroll', list); if (above) root.append(above); root.append(scroller, box.wrap); emit('composer', box);
  sc.on('ai', drawBox); sc.on('today', () => ball?.update());
  if (id) { current.chat = null; current.id = ''; call('chats:get', { id }).then(c => { if (nav.current() !== at) return; if (!ready && home(c) !== at) { nav.go(home(c)); return; } show(c); ready?.(c); box.input.value = drafts.get(id) || ''; box.size(); drawBox(); }).catch(e => { toast(e.message, { bad: true }); nav.go('chat'); }); }
  else { show(null); box.input.value = drafts.get('') || ''; box.size(); drawBox(); }
  setTimeout(() => box?.input.focus(), 30);
  return () => { sc.end(); dropBall(); emit('chat-closed'); list = scroller = box = liveEl = null; pics = []; };
}
