// Supermemory: connecting it, what goes there, and what it learned. A tab of Knowledge.
import { h, fill, icon, iconBtn, call, run, toast, badge, dialog, confirmBox, promptBox, toggle, row, empty, plural, ago } from './lib.js';
import { nav } from './state.js';
import { addKnowledgeTab } from './knowledge.js';
const CONSOLE = 'https://console.supermemory.ai', link = (label, url) => h('button.link', { onclick: () => call('app:open', { url }) }, label);
const SEND = [['memory', 'Memory', 'Facts about you, how Golem should work, and what your agents learned in the Classroom'], ['library', 'Notes, documents, saved pages and reports', 'Everything in Knowledge that is not marked Private'], ['chats', 'Learn from chats and agent findings', 'What you type to Golem and bounded findings from agent conversations, including Apollo’s team. Private chats and long pasted messages stay on this PC.'], ['habits', 'Golem\'s working habits', 'How your agents code, check and plan. They come with Golem and hold nothing about you'], ['build', 'How Golem is built', 'A list of where things are in Golem\'s code, and what each update request did. For agents that write code']];
// Says whether a key was saved. first: also asks what may go there.
export async function memoryKey(first = true) {
  const key = h('input.input', { type: 'password', autocomplete: 'off', placeholder: 'sm_…', 'aria-label': 'Supermemory key' }), send = { memory: true, library: true, chats: true, habits: true, build: true };
  const ok = await dialog({ title: 'Connect Supermemory', wide: true, body: [h('ol.steps-list', h('li', 'Open the Supermemory console, sign in and make an API key. ', link('Open the page', CONSOLE)), h('li', 'Copy the key and paste it here. Never paste a key in a chat.')), h('label.field', h('span', 'Supermemory key'), key),
    first && h('section.group', h('b', 'What Golem keeps there'), SEND.map(([k, t, about]) => row(t, about, toggle(true, v => { send[k] = v; }, t)))),
    first && h('div.warnline', icon('warning', 15), h('span', 'This leaves your PC. Supermemory is a company on the internet, and its servers store and read what is switched on above. Email, calendar, grades, tasks, passwords and keys are not sent. Its terms say you must be 18 or older, so ask a parent if you are not. ', link('Terms', 'https://supermemory.ai/terms/'), ' ', link('Privacy', 'https://supermemory.ai/privacy/')))],
  actions: [{ label: 'Cancel', value: null }, { label: 'Connect', primary: true, value: async () => { try { if (!key.value.trim()) throw new Error('Paste the key first.'); await call('supermemory:key', { key: key.value.trim(), ...(first ? { send } : {}) }); return true; } catch (e) { toast(e.message, { bad: true }); return undefined; } } }], onopen: () => key.focus() });
  if (ok) toast('Supermemory is connected. Golem is sending your memory now.'); return !!ok;
}
export async function dropMemoryKey() {
  const how = await dialog({ title: 'Disconnect Supermemory?', body: h('p', 'Your memory stays on this PC either way. What should happen to the copy in Supermemory?'), actions: [{ label: 'Cancel', value: null }, { label: 'Keep it there', value: 'keep' }, { label: 'Delete it there', value: 'wipe', danger: true }] }); if (!how) return false;
  if (how === 'wipe') { if ((await promptBox('Delete everything Golem keeps in Supermemory?', { note: 'What Golem learned from your chats is deleted for good. Your own memories stay on this PC. Type DELETE to go on.', label: 'Delete' }))?.trim() !== 'DELETE') return false; await call('supermemory:wipe', { sure: true }); } else await call('supermemory:key', { key: '' });
  toast(how === 'wipe' ? 'Deleted there and disconnected.' : 'Disconnected.'); return true;
}
async function tab(root, sc) {
  const top = h('div'), list = h('div'); root.append(top, list); let shown = '';
  const learned = run(async () => { const r = await call('supermemory:learned'); fill(list, h('section.group', h('h2', 'What it knows about you'), h('p.muted', 'Worked out from what you saved and typed. Golem treats these as not confirmed. Forget what is wrong.'), r.items.length ? r.items.map(m => h('div.item', h('div.grow', m.text, h('div.muted.small', [m.fixed ? 'Lasting fact' : '', m.guess ? 'Its own guess' : '', m.updated ? ago(m.updated) : ''].filter(Boolean).join(' · '))), iconBtn('trash', 'Forget this', run(async () => { await call('supermemory:forget', { id: m.id }); toast('Forgotten.'); learned(); })))) : empty('Nothing yet. It needs a minute or two after the first sending.'), r.total > r.items.length && h('p.muted.small', `The newest ${r.items.length} of ${r.total}.`))); });
  const draw = async () => {
    const s = await call('supermemory:get'); if (!root.isConnected) return;
    if (!s.on) { shown = ''; list.replaceChildren(); fill(top, h('div.empty', icon('memory', 32), h('h2', 'Give Golem a memory that learns'), h('p', 'Supermemory keeps Golem\'s memory and knowledge, works out lasting facts about you, and finds the right ones for each answer. This PC keeps its own full copy.'), h('button.btn.primary', { onclick: run(async () => { if (await memoryKey()) draw(); }) }, 'Connect Supermemory'))); return; }
    const total = s.count.memory + s.count.library + s.count.chats;
    fill(top, h('section.group', h('div.row.between', h('h2', 'Supermemory'), s.busy ? badge('Sending', 'accent') : s.refused ? badge('Needs a new key', 'warn') : s.error ? badge('Not up to date', 'warn') : badge('Connected', 'ok')),
      h('p.muted', `${plural(s.count.memory, 'memory', 'memories')}, ${plural(s.count.library, 'document')}, ${plural(s.count.chats, 'chat')} and ${plural(s.count.habits, 'habit')} are there.`, !s.busy && s.waiting > 0 && ` ${s.waiting} still to send.`, s.at && ` Last sent ${ago(s.at)}.`, s.held.private > 0 && ` ${plural(s.held.private, 'private item')} stay only on this PC.`), s.error && h('div.warnline', icon('warning', 15), s.error),
      s.extra > 0 && h('div.warnline', icon('memory', 15), h('span.grow', `${plural(s.extra, 'item')} from before ${s.extra === 1 ? 'is' : 'are'} in Supermemory but not on this PC.`), h('button.btn.sm', { onclick: run(async () => { const r = await call('supermemory:bring-back'); toast(`Brought back ${plural(r.count, 'item')}.`); draw(); }) }, 'Bring back')),
      SEND.map(([k, t, about]) => row(t, about, toggle(s.send[k], v => run(async () => { if (!v && s.count[k] > 0 && !await confirmBox('Stop keeping this in Supermemory?', 'Golem also deletes what it already sent there. The copy on this PC stays.', 'Stop and delete there', true)) { draw(); return; } await call('supermemory:settings', { [k]: v }); draw(); })(), t))),
      h('div.row', h('button.btn.sm', { onclick: run(async () => { const r = await call('supermemory:sync'); if (!r.error) toast('Up to date.'); draw(); learned(); }) }, icon('retry', 15), 'Send now'), h('button.btn.sm', { onclick: run(async () => { if (await memoryKey(false)) draw(); }) }, 'Replace key'), h('button.btn.sm', { onclick: () => call('app:open', { url: CONSOLE }) }, 'Open Supermemory'), h('button.btn.sm.danger', { onclick: run(async () => { if (await dropMemoryKey()) draw(); }) }, 'Disconnect Supermemory'))));
    if (!s.busy && !s.refused && s.at && s.at !== shown) { shown = s.at; if (total) learned(); else list.replaceChildren(); }
  };
  let wait = 0; sc.on('supermemory', () => { clearTimeout(wait); wait = setTimeout(() => { draw().catch(() => {}); }, 300); }); await draw();
}
addKnowledgeTab('supermemory', 'Supermemory', tab);
export const openMemory = () => nav.go('knowledge/supermemory');
