// Connecting the services inside a plugin: one sign-in on the service's own page wherever it allows that.
import { h, call, toast, dialog, badge } from './lib.js';
import { setClient, connectGoogle, waiting, calendarWay } from './accounts.js';
export const link = (label, url) => h('button.link', { onclick: () => call('app:open', { url }) }, label), letter = name => h('span.plug', { 'aria-hidden': 'true' }, name.replace(/^Google /, '')[0]);
const MAIL = { need: 'mail.read', want: ['mail.read', 'mail.draft'] }, CAL = { need: 'calendar.read', want: ['calendar.read', 'calendar.write'] };

// Makes sure a Google account gives these permissions. Two short steps the first time, one after that.
async function googleReady(need, want) {
  let g = await call('google:state'); const has = () => g.accounts.find(a => a.caps.includes(need) && a.status === 'ok' && !a.paused); if (has()) return true;
  if (!g.client) { if (!await setClient()) return false; g = await call('google:state'); } const old = g.accounts.find(a => a.role === 'personal') || g.accounts[0]; if (!await connectGoogle(g.caps, old?.role || 'personal', old, want)) return false; g = await call('google:state'); if (!has()) toast('That permission was not ticked on Google\'s page.', { bad: true }); return !!has();
}
async function askSecrets(s) {
  const one = s.sign === 'key', boxes = (one ? [{ id: 'key', label: 'Key' }] : s.fields).map(f => ({ ...f, el: h('input.input', { type: 'password', autocomplete: 'off', 'aria-label': f.label, placeholder: one ? 'Paste the key' : '' }) }));
  const ok = await dialog({ title: 'Connect ' + s.name, body: [h('p', s.keyHint || `${s.name} needs ${boxes.length > 1 ? 'these from you. You find them' : 'a key that you make'} on its own site.`, ' ', s.keyPage && link('Open the page', s.keyPage)), boxes.map(b => h('label.field', h('span', b.label), b.el)), h('p.muted.small', 'Stored locked by Windows. Never paste a key in a chat.')], actions: [{ label: 'Cancel', value: false }, { label: 'Connect', value: true, primary: true }], onopen: () => boxes[0].el.focus() });
  return ok ? one ? { secret: boxes[0].el.value.trim() } : { values: Object.fromEntries(boxes.map(b => [b.id, b.el.value.trim()])) } : null;
}
// Gives true when the service is connected, 'zapier' when the owner would rather go through Zapier, and false when they stopped.
export async function connectService(pack, s) {
  if (s.builtin === 'gmail') return await googleReady(MAIL.need, MAIL.want); if (s.builtin === 'gcal') { const way = await calendarWay(); return way === 'sign' ? googleReady(CAL.need, CAL.want) : way; }
  let more = {}; if (s.sign === 'google' && !await googleReady(s.need, s.need === 'files.read' ? ['files.read', 'files.write'] : [s.need])) return false; if (s.sign === 'key' || s.sign === 'fields') { more = await askSecrets(s); if (!more) return false; }
  const done = s.sign === 'oauth' ? waiting(`Your browser opens the page of ${s.name}. Sign in there and allow Golem. Golem never sees your password.`, 'plugins:cancel') : () => {};
  try { if (s.sign !== 'oauth') toast('Connecting…'); await call('packs:connect', { id: pack, key: s.key, ...more }); return true; } catch (e) { if (/cancelled/.test(e.message)) return false; throw e; } finally { done(); }
}
// One press in the store: the plugin is added and its sign-in starts. If that does not work out, nothing is left behind.
export async function addAndConnect(add) {
  const before = (await call('plugins:state')).packs.map(p => p.id), { id } = await add(), p = (await call('plugins:state')).packs.find(x => x.id === id), s = p.services[0], drop = async () => { if (!before.includes(id)) await call('packs:remove', { id }); };
  if (s.state === 'on') return id; let r; try { r = await connectService(id, s); } catch (e) { await drop(); throw e; }
  if (r === true) { toast(`${s.name} is connected.`); return id; } await drop(); return r === 'zapier' ? addAndConnect(() => call('packs:service', { id: 'zapier' })) : null;
}
export const serviceBadge = s => s.state === 'closed' ? badge('Claude only') : s.state === 'signin' ? badge('Sign in again', 'warn') : s.state === 'on' ? s.error ? badge('Problem', 'warn') : badge('Connected', 'ok') : badge('Not connected');
