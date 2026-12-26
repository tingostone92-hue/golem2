// The Group Chat tab: one chat for each project with every message between the agents, the saved chats, and a box to write to any of them.
import { h, fill, icon, iconBtn, call, run, toast, dialog, confirmBox, badge, empty, menu, markdown, stamp, clock, plural } from './lib.js';
import { state, on, emit, nav, scope } from './state.js';
import { approvalCard, mentioned } from './chat.js';
import { COLORS } from './colors.js';
import { loaders } from './loaders.js';
import { agentsView, lockerView } from './locker.js';
// Chronos offers something. With code in it the owner also chooses who writes that.
function offerButtons(offer, room) {
  const kind = data.kinds?.[offer] || {}, start = code => run(async () => { const r = await call('groupchat:start', { id: offer, ...(code ? { code } : {}) }); await loadGroups(); if (r.research) { researchWith(r.research); return; } toast('Titan has it.'); if (r.room !== room) nav.go('group/' + r.room); });
  if (kind.research) return [h('button.btn.primary', { onclick: start() }, icon('research', 15), 'Open the browser'), h('span.muted.small', 'Chronos sits beside the page and helps.')];
  if (!kind.code) return [h('button.btn.primary', { onclick: start() }, 'Start project'), h('span.muted.small', 'Nothing starts before you press this.')];
  return [h('button.btn.primary', { onclick: start('codebot') }, 'Start project'), h('button.btn', { onclick: start('chatgpt') }, 'Start, ChatGPT writes the code'), h('span.muted.small', 'With the first one, CodeBot writes the code. With the second one, you get a prompt to copy.')];
}
const ORDER = { testing: 'Reviewer is testing it.', asked: 'It passed. Gid Bot asks for your yes below.', used: 'This code is in the project.', closed: 'This is over.' };
// CodeBot has a prompt for ChatGPT, or the code that came back does not work yet.
function orderButtons(m) {
  const id = m.ref.order, o = data.orders?.[id]; if (!o || o.state !== 'waiting') return h('span.muted.small', ORDER[o?.state] || ORDER.closed);
  const paste = run(async () => {
    const box = h('textarea.input', { rows: 12, maxLength: 800000, 'aria-label': 'Answer from ChatGPT', placeholder: 'Paste the whole answer here' });
    const r = await dialog({ title: `The code for "${o.title}"`, wide: true, body: [h('p.muted', 'Paste the whole answer. Golem takes the code out of it, tests it, and asks you before it goes into the project.'), box], actions: [{ label: 'Cancel', value: null }, { label: 'Test it', primary: true, value: async () => { try { return await call('orders:paste', { id, text: box.value }); } catch (e) { toast(e.message, { bad: true }); return undefined; } } }], onopen: () => box.focus() }); if (r) { await loadGroups(); toast(r.ok ? 'It works. Gid Bot asks for your yes.' : 'It does not work yet. Copy what is wrong.', { bad: !r.ok }); }
  });
  return [h('button.btn.primary', { onclick: run(async () => { await navigator.clipboard.writeText(await call('orders:copy', { id })); toast('Copied. Paste it into ChatGPT.'); }) }, icon('copy', 15), o.problem ? 'Copy what is wrong' : 'Copy the prompt'), h('button.btn', { onclick: paste }, 'Paste the answer'), h('button.link.small', { onclick: run(() => call('app:open', { url: 'https://chatgpt.com/' })) }, 'Open ChatGPT')];
}
const KIND = { task: 'Task', result: 'Result', question: 'Question', status: 'Status', start: 'Start', stop: 'Stop', approval: 'Approval', email: 'Email', offer: 'Offer' }, MOST = 600, SIDE = 'other';
import { researchWith } from './research-with.js';
let data = { rooms: [], people: {}, offers: [], kinds: {}, orders: {} }; on('groupchat', d => { data = d; });
export const loadGroups = async () => { data = await call('groupchat:get'); };
export const groupOf = project => data.rooms.find(r => r.project === project);
const roomBy = id => data.rooms.find(r => r.id === id), who = id => data.people[id] || { name: 'Someone', icon: 'user', color: 1 }, tint = (el, id) => { const [dark, light] = COLORS[who(id).color] || COLORS[1]; el.style.setProperty('--on-dark', dark); el.style.setProperty('--on-light', light); return el; };
const STATE = { done: ['Finished', 'ok'], cancelled: ['Cancelled', 'warn'] }, WORK = { planning: ['Planning', 'accent'], working: ['Working', 'accent'], failed: ['Stuck', 'bad'], stopped: ['Stopped', 'warn'], code: ['Waits for code', 'warn'], open: ['Open'], done: ['Finished', 'ok'], cancelled: ['Cancelled', 'warn'] };
const sign = r => STATE[r.state] ? badge(...STATE[r.state]) : r.kind === 'project' ? badge(...(WORK[r.busy.status] || WORK.open)) : null;
const LOCKED = new Set(['you', 'chatgpt', 'teacher', 'anansi']), locker = id => !LOCKED.has(id) && !id.startsWith('in-') && !who(id).gone;
const face = id => { const p = who(id); return tint(h('span.gc-name', { title: p.gone ? 'This agent was removed' : p.email || '' }, icon(p.icon, 14), p.name), id); };
// A name opens the locker of that agent.
const person = id => locker(id) ? tint(h('button.gc-name', { title: 'Open the locker of ' + who(id).name, onclick: () => nav.go('group/agent/' + id) }, icon(who(id).icon, 14), who(id).name), id) : face(id);
const help = () => dialog({ title: 'How the Group Chat works', body: [h('p', 'Each project has one chat with all its agents. Golem writes every message down when it really happens: tasks, results, questions, approvals, start and stop signals. No AI writes or invents messages here, and showing them costs nothing.'), h('p', h('b', 'Private chats stay private and do not appear here.'), ' Chats with Golem or one agent under Chats are not shown either, unless one of them becomes a project or asks another agent.'), h('p', 'What an agent does inside its own task stays in that task. Agents marked "outside" are not part of Golem. You only see their messages when these pass through Golem.'), h('p', 'When a project is finished or cancelled, its chat is saved. Saved chats are for reading, and they stay until you delete them. "Follow up" starts a new chat that knows the goal and the result.'), h('p', 'Write to an agent by picking its name or by starting with @ and its name. Without a name, your message goes to Chronos, who says what is possible and can offer to start a project. An agent gets only what was said between you and it, and what the project needs.'), h('p', 'An agent cannot approve anything here. Only your own click on "Allow once" does.')] });

// ---- the list on the left ----
export function groupList(route, link, heading) {
  const open = data.rooms.filter(r => r.state === 'open' && r.kind !== 'side'), saved = data.rooms.filter(r => r.state !== 'open'), row = r => link('group/' + r.id, r.title, r.kind === 'project' ? 'projects' : 'chats', { n: 0 });
  return [h('div.makers', h('button.maker', { onclick: fresh }, icon('plus', 20), 'New chat')), heading('Open'), open.length ? open.map(row) : h('p.none', 'No chat is open.'), link('group/' + SIDE, 'Not part of a project', 'inbox'), heading('Development team'), state.team.agents.filter(a => a.dept === 'development').sort((a, b) => b.leads - a.leads).map(a => link('group/agent/' + a.id, a.name, a.icon)), link('group/agents', 'Agents and lockers', 'team'), heading('Saved'), link('group/saved', 'All saved chats', 'search'), saved.slice(0, 30).map(row)];
}
const fresh = run(async () => { const r = await call('groupchat:new'); await loadGroups(); nav.go('group/' + r.id); });
const follow = r => run(async () => { const n = await call('groupchat:follow', { id: r.id }); await loadGroups(); nav.go('group/' + n.id); });
const cancel = r => run(async () => { if (await confirmBox('Cancel this project?', 'Nobody works on it any more. What was done and said is kept, and this chat is saved.', 'Cancel project', true)) await call('team:cancel', { id: r.project }); });
const remove = r => run(async () => { if (await confirmBox(r.kind === 'side' ? 'Empty this chat?' : 'Delete this chat?', `Everything in "${r.title}" will be gone for good. This does not change any project.`, 'Delete', true)) { await call('groupchat:delete', { id: r.id }); await loadGroups(); nav.go('group/saved'); } });

// ---- one chat ----
function room(root, id, at) {
  const sc = scope(), here = nav.current(), log = h('div.gc-log', { role: 'log', 'aria-label': 'Messages' }), scroller = h('div.scroll', log), now = h('div.gc-now', { role: 'status' }), foot = h('div'), older = h('button.btn.sm', { hidden: true, onclick: run(() => more('before')) }, 'Show earlier messages'), newer = h('button.btn.sm', { hidden: true, onclick: run(() => more('after')) }, 'Show newer messages');
  let list = [], ready = false, back = false, ahead = false, shape = '', to = '';
  const atEnd = () => scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 90, toEnd = () => { stay = true; scroller.scrollTop = last = scroller.scrollHeight - scroller.clientHeight; };
  // A message gets its real height only when it is drawn. So the chat stays at its end until the owner scrolls up.
  let stay = false, last = 0; scroller.addEventListener('scroll', () => { const top = scroller.scrollTop; if (atEnd()) stay = true; else if (top < last - 1) stay = false; last = top; }, { passive: true });
  const size = new ResizeObserver(() => { if (stay) toEnd(); }); size.observe(log); size.observe(scroller);
  const body = (m, text) => m.from === 'you' || m.kind === 'email' || who(m.from).outside ? h('div.plain', text) : markdown(text);
  const message = m => {
    const text = h('div', body(m, m.text)), bubble = tint(h('div.gc-bubble', text), m.from), ask = m.ref?.approval && m.to === 'you' && state.approvals.find(a => a.id === m.ref.approval), out = [m.from, m.to].filter(x => who(x).outside);
    if (m.long) { let all = false; const b = h('button.gc-more', { onclick: run(async () => { stay = false; all = !all; fill(text, body(m, all ? await call('groupchat:message', { room: id, id: m.id }) : m.text)); b.textContent = all ? 'Show less' : 'Show all of it'; }) }, 'Show all of it'); bubble.append(b); }
    return h('article.gc-msg', { class: m.from === 'you' ? 'mine' : '', data: { id: m.id, n: String(m.n) } }, h('div.gc-head', person(m.from), h('span', { 'aria-label': 'to' }, '→'), person(m.to), out.length > 0 && h('span.gc-tag', { title: out.map(x => who(x).name).join(', ') + ' is not part of Golem' }, 'outside'), KIND[m.kind] && h('span.gc-tag', KIND[m.kind]), h('time', { title: stamp(m.t) }, clock(m.t))), bubble, ask && approvalCard(ask, true), m.ref?.undo && h('button.btn.sm', { onclick: run(async e => { const b = e.currentTarget; await call('undo:run', { id: m.ref.undo }); b.replaceWith(h('span.muted.small', 'Undone')); }) }, 'Undo'), m.ref?.offer && h('div.gc-offer', data.offers?.includes(m.ref.offer) ? offerButtons(m.ref.offer, id) : h('span.muted.small', 'This offer is no longer open.')), m.ref?.order && h('div.gc-offer', orderButtons(m)), m.ref?.open && !m.ref.open.endsWith('undefined') && h('button.link.small', { onclick: () => nav.go(m.ref.open) }, m.kind === 'result' ? 'See the work' : 'Open'));
  };
  const withBreaks = (rows, prev) => rows.flatMap(m => { const gap = !prev || new Date(prev.t).toDateString() !== new Date(m.t).toDateString(); prev = m; return gap ? [h('div.break', h('span', stamp(m.t))), message(m)] : [message(m)]; });
  const draw = () => { fill(log, older, list.length ? withBreaks(list) : h('div.gc-empty', icon('team', 30), h('p', id === SIDE ? 'What agents say to each other outside of a project shows up here, such as questions to Hermes, update requests and email between their inboxes.' : 'Nothing was said here yet. Ask Chronos if something is possible. It says how, and gives you a button to start the project.'), h('p.muted.small', 'Private chats stay private and do not appear here.')), newer); older.hidden = !back; newer.hidden = !ahead; };
  const more = async dir => {
    stay = false;
    const p = await call('groupchat:page', { id, [dir]: dir === 'before' ? list[0].n : list.at(-1).n }), was = scroller.scrollHeight - scroller.scrollTop; list = dir === 'before' ? [...p.messages, ...list] : [...list, ...p.messages]; if (dir === 'before') back = p.older; else ahead = p.newer; draw(); if (dir === 'before') scroller.scrollTop = scroller.scrollHeight - was;
  };
  const load = async around => { const p = await call('groupchat:page', { id, ...(around !== undefined ? { around } : {}) }); if (nav.current() !== here) return; list = p.messages; back = p.older; ahead = p.newer; ready = true; draw(); toEnd(); if (around !== undefined) { stay = false; const el = log.querySelector(`[data-n="${around}"]`); el?.scrollIntoView({ block: 'center' }); el?.classList.add('found'); } };
  const head = () => {
    const r = roomBy(id); if (!r) { emit('top', {}); fill(root, h('div.page.narrow', empty('That group chat is gone.'), h('button.link', { onclick: () => nav.go('group/saved') }, 'All saved chats'))); sc.end(); return; } const project = r.project && !r.lost, active = ['planning', 'working'].includes(r.busy.status);
    emit('top', { title: r.title, icon: r.kind === 'project' ? 'projects' : 'chats', note: r.state === 'open' ? r.fromTitle && `Follows up on "${r.fromTitle}"` : 'Saved ' + stamp(r.ended), tools: [sign(r), r.state !== 'open' ? h('button.btn.sm.primary', { onclick: follow(r) }, 'Follow up') : project && [active ? h('button.btn.sm', { onclick: run(() => call('team:stop', { id: r.project })) }, icon('stop', 15), 'Stop') : ['failed', 'stopped'].includes(r.busy.status) && h('button.btn.sm.primary', { onclick: run(() => call('team:resume', { id: r.project })) }, 'Continue'), h('button.btn.sm', { onclick: cancel(r) }, 'Cancel project')]],
      actions: e => menu(e.currentTarget, [{ label: 'How this works', icon: 'eye', run: help }, project && { label: 'Open the project', icon: 'projects', run: () => nav.go('projects/' + r.project) }, r.fromTitle && { label: 'Open the earlier chat', icon: 'back', run: () => nav.go('group/' + r.from) }, (r.state !== 'open' || !r.project) && '-', (r.state !== 'open' || !r.project) && { label: r.kind === 'side' ? 'Empty this chat' : 'Delete', icon: 'trash', danger: true, run: remove(r) }]) });
    const names = [r.busy.talking && `${who(r.busy.talking).name} is answering you`, r.busy.working.length > 0 && `${r.busy.working.map(x => who(x).name).join(', ')} ${r.busy.working.length === 1 ? 'is' : 'are'} working`].filter(Boolean); now.hidden = !names.length; fill(now, loaders([r.busy.talking, ...r.busy.working].filter(Boolean)), names.join('. ') + '.', r.busy.talking && h('button.link', { onclick: run(() => call('groupchat:stop', { id })) }, 'Stop the answer'));
    const next = r.kind === 'side' ? 'side' : r.state; if (next !== shape) { shape = next; fill(foot, next === 'open' ? composer(r) : h('div.gc-closed', next === 'side' ? 'This one is only for reading.' : 'This chat is saved. It is only for reading.', h('button.btn.sm', { onclick: next === 'side' ? fresh : follow(r) }, next === 'side' ? 'New chat' : 'Follow up'))); }
  };
  const composer = () => {
    const crew = () => [...(state.team.staff || []), ...state.team.agents, { id: 'golem', name: 'Golem', icon: 'orb' }], input = h('textarea', { rows: 1, 'aria-label': 'Message to an agent', maxLength: 20000, oninput: () => { input.style.height = 'auto'; input.style.height = Math.min(input.scrollHeight, innerHeight * 0.3) + 'px'; look(); }, onkeydown: e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(); } } });
    const pick = h('button.gc-to', { 'aria-label': 'Who gets this message', onclick: e => menu(e.currentTarget, crew().map(a => ({ label: a.name, icon: a.icon, on: a.id === target(), run: () => { to = a.id; if (mentioned(input.value, true)) input.value = input.value.replace(/^@/, ''); look(); input.focus(); } }))) }), button = h('button.send', { 'aria-label': 'Send', title: 'Send', onclick: () => send() }, icon('send', 18));
    const target = () => mentioned(input.value, true)?.id || (/^@golem\b/i.test(input.value) ? 'golem' : to || (state.team.staff?.some(a => a.id === 'chronos' && !a.off) ? 'chronos' : 'orchestrator')), look = () => { const t = target(); fill(pick, h('span.muted', 'To'), face(t), icon('down', 13)); input.placeholder = `Write to ${who(t).name}, or type @ and a name`; button.disabled = !input.value.trim(); };
    const send = run(async () => { const text = input.value.trim(), t = target(); if (!text) return; if (!['hermes', 'eshu', 'gidbot'].includes(t) && !state.ai.ready) { nav.go('settings/ai'); toast('Choose an AI provider first.'); return; } button.disabled = true; try { await call('groupchat:say', { id, text, to: t }); input.value = ''; input.style.height = 'auto'; if (ahead) await load(); toEnd(); } finally { look(); input.focus(); } });
    const el = h('div.composer', input, h('div.bar', pick, h('span.grow'), button)); emit('composer-group', { el, input, group: true }); look(); setTimeout(() => input.focus(), 30); return h('div.composer-wrap', el, h('div.under', h('span.muted.small', 'Private chats stay private and do not appear here.'), h('button.link.small', { onclick: help }, 'How this works')));
  };
  root.append(scroller, now, foot); head(); if (!roomBy(id)) return () => sc.end(); load(at === undefined ? undefined : +at).catch(e => toast(e.message, { bad: true }));
  sc.on('groupchat', d => {
    if (!roomBy(id)) { head(); return; } head(); const rows = (d.added || []).filter(x => x.room === id).map(x => x.message).filter(m => !list.length || m.n > list.at(-1).n); if (!ready || !rows.length || ahead) return;
    if (rows[0].n !== (list.length ? list.at(-1).n + 1 : 0)) { load().catch(() => {}); return; } const stick = stay || atEnd() || rows.some(m => m.from === 'you'), first = !list.length, prev = list.at(-1); list.push(...rows);
    if (first || (stick && list.length > MOST)) { if (list.length > MOST) { list = list.slice(-MOST / 2); back = true; } draw(); } else for (const el of withBreaks(rows, prev)) newer.before(el); if (stick) toEnd();
  });
  let offers = JSON.stringify([data.offers, data.orders]); sc.on('groupchat', d => { const next = JSON.stringify([d.offers, d.orders]); if (next !== offers) { offers = next; for (const m of list) if (m.ref?.offer || m.ref?.order) log.querySelector(`[data-id="${m.id}"]`)?.replaceWith(message(m)); } });
  sc.on('approvals', () => { const end = atEnd(); for (const m of list) if (m.ref?.approval) { const el = log.querySelector(`[data-id="${m.id}"]`), has = !!el?.querySelector('.approval'); if (el && has !== state.approvals.some(a => a.id === m.ref.approval)) el.replaceWith(message(m)); } if (end) toEnd(); });
  return () => { size.disconnect(); sc.end(); };
}

// ---- the saved chats ----
function saved(root) {
  const sc = scope(), out = h('div'), box = h('input.input', { type: 'search', placeholder: 'Search in all group chats', 'aria-label': 'Search in all group chats', maxLength: 200, oninput: () => { clearTimeout(timer); timer = setTimeout(look, 200); } }); let timer = null, turn = 0;
  root.append(h('div.page.groups', h('div.page-head', h('div', h('h1', 'Saved group chats'), h('p.muted', 'One for each project that is finished or cancelled. They stay until you delete them. Private chats never appear here.')), h('button.btn', { onclick: help }, 'How this works')), box, out));
  const line = (r, hits = []) => h('div.gc-saved', h('div.item', h('button.grow', { onclick: () => nav.go('group/' + r.id) }, h('b', r.title), h('div.muted.small', [stamp(r.ended || r.updated), plural(r.count, 'message')].join(' · ')), r.result && h('div.gc-result', r.result.replace(/[#*`_>]/g, '').replace(/\s+/g, ' ').slice(0, 220))), sign(r), iconBtn('trash', `Delete ${r.title}`, remove(r), r.state === 'open' && r.project ? 'hidden' : '')), hits.map(x => h('button.gc-hit', { onclick: () => nav.go(`group/${r.id}/${x.n}`) }, h('span.muted.small', `${who(x.from).name} → ${who(x.to).name}: `), x.text)));
  const look = run(async () => { const q = box.value.trim(), mine = ++turn; if (!q) { const rows = data.rooms.filter(r => r.state !== 'open'); fill(out, rows.length ? rows.map(r => line(r)) : empty('No project is finished yet. Its chat shows up here when it is.')); return; } const found = await call('groupchat:search', { query: q }); if (mine === turn) fill(out, found.length ? found.map(x => line(x.room, x.hits)) : empty('Nothing found.')); });
  look(); sc.on('groupchat', () => { if (!box.value.trim()) look(); }); return () => { clearTimeout(timer); sc.end(); };
}
export function groupView(root, where) {
  if (where === 'saved') return saved(root); if (where === 'agents') return agentsView(root); if (where?.startsWith('agent/')) return lockerView(root, where.slice(6), face); if (where) { const [id, n] = where.split('/'); return room(root, id, n); }
  const r = data.rooms.find(x => x.state === 'open' && x.kind !== 'side'); if (r) setTimeout(() => nav.current() === 'group' && nav.go('group/' + r.id), 0); else fresh(); return null;
}
export function installGroupChat(addView) { addView('group', groupView); }
export const groupRooms = () => data.rooms;
