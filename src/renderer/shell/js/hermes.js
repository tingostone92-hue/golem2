// Connecting Golem to the owner's own Hermes Agent.
import { h, fill, icon, call, run, toast, badge, dialog, toggle, row, confirmBox, ago } from './lib.js';
import { state } from './state.js';
import { contact } from './team.js';
const HOME = 'http://127.0.0.1:8642', code = t => h('code', t);
const refresh = async () => { state.team = await call('team:get'); };
// Says whether Hermes was connected.
export async function connectHermes() {
  const now = await call('hermes:get'), address = h('input.input', { value: now.address || HOME, 'aria-label': 'Hermes address' }), key = h('input.input', { type: 'password', autocomplete: 'off', placeholder: now.on ? 'Leave empty to keep the saved key' : 'The key from step 1', 'aria-label': 'Hermes key' }); let free = now.on && now.free;
  const ok = await dialog({ title: 'Connect Hermes', wide: true, body: [h('ol.steps-list', h('li', 'Open the settings file of Hermes, called ', code('.env'), '. On Windows it is in ', code('%LOCALAPPDATA%\\hermes'), '. With WSL it is in ', code('~/.hermes'), '. Add these two lines, with a long key you make up yourself (at least 16 letters and numbers):', h('pre', 'API_SERVER_ENABLED=true\nAPI_SERVER_KEY=your-own-long-key')), h('li', 'Start Hermes with ', code('hermes gateway'), ' and leave it running.'), h('li', 'Put the same key here. Never paste it in a chat.')),
    h('label.field', 'Hermes address', address), h('label.field', 'Hermes key', key), row('Let Golem send prompts without asking each time', 'Off: Golem shows you every prompt first. What Hermes wants to do itself, such as running a command, always asks you.', toggle(free, v => { free = v; }, 'Send without asking'))],
  actions: [{ label: 'Cancel', value: null }, { label: 'Connect', primary: true, value: async () => { try { if (!now.on && !key.value.trim()) throw new Error('Put the key in first.'); await call('hermes:connect', { address: address.value.trim(), key: key.value.trim(), free }); return true; } catch (e) { toast(e.message, { bad: true }); return undefined; } } }], onopen: () => key.focus() });
  if (ok) { await refresh(); toast('Hermes is connected.'); } return !!ok;
}
export async function dropHermes() { if (!await confirmBox('Disconnect Hermes?', 'Golem forgets the key. Hermes itself is not changed.', 'Disconnect', true)) return false; await call('hermes:disconnect'); await refresh(); toast('Disconnected.'); return true; }
export function hermesGroup() {
  const body = h('div'), draw = run(async () => { const s = await call('hermes:get'); fill(body, h('p.muted', 'Your own Hermes Agent. The Golem chat can send it prompts, you can write to it directly, and it can answer or ask back in the same chat.'), s.on ? [h('div.item', icon('team', 18), h('div.grow', h('b', 'Hermes'), h('div.muted.small', [s.address, s.checked && 'checked ' + ago(s.checked)].filter(Boolean).join(' · ')), s.error && h('div.badtext.small', s.error)), badge(s.free ? 'Sends by itself' : 'Asks before sending', 'ok')), h('div.row', h('button.btn.sm.primary', { onclick: () => contact('hermes') }, 'Message Hermes'), h('button.btn.sm', { onclick: run(async () => { if (await connectHermes()) draw(); }) }, 'Change'), h('button.btn.sm', { onclick: run(async () => { if (await dropHermes()) draw(); }) }, 'Disconnect'))] : h('button.btn.primary', { onclick: run(async () => { if (await connectHermes()) draw(); }) }, 'Connect Hermes')); }); draw();
  return h('section.group', h('h2', 'Hermes'), body);
}
