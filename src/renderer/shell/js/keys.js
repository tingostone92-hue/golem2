// Systems, Keys and sign-ins: everything Golem is connected to on one page, with the button to change it.
import { h, icon, call, run, row, badge, plural } from './lib.js';
import { state, nav } from './state.js';
import { addSection } from './settings.js';
import { serviceKey, dropKey } from './usage.js';
const go = (to, label = 'Open') => h('button.btn.sm', { onclick: () => nav.go(to) }, label), saved = on => on ? badge('Saved', 'ok') : badge('Not added');
export function installKeys() {
  addSection('keys', 'Keys and sign-ins', 'key', async root => {
    const [g, r, u, up, p] = await Promise.all(['google:state', 'research:list', 'usage:get', 'updates:state', 'plugins:state'].map(c => call(c))), again = () => nav.go('settings/keys'), brain = state.ai.providers.filter(x => x.hasKey || x.id === state.ai.provider), tidy = (...x) => h('div.row', ...x);
    const mine = (id, has) => tidy(saved(has), h('button.btn.sm', { 'aria-label': (has ? 'Replace ' : 'Add ') + id + ' key', onclick: run(async () => { if (await serviceKey(id)) again(); }) }, has ? 'Replace' : 'Add'), has && h('button.btn.sm', { 'aria-label': `Remove ${id} key`, onclick: run(async () => { if (await dropKey(id)) again(); }) }, 'Remove'));
    root.append(h('p.muted', icon('lock', 14), ' Windows locks every key to your account. Golem never shows a saved key again, and never sees a password.'),
      h('section.group', h('h2', 'API keys'), row('AI key', brain.length ? brain.map(x => x.label).join(', ') : 'Golem needs one to chat', tidy(saved(brain.some(x => x.hasKey || !x.needsKey)), go('settings/ai', brain.length ? 'Change' : 'Add'))), row('Tavily key for web search', 'Also shows your usage', mine('tavily', u.tavily.hasKey)), row('Gemini key for Crew', 'Only for the Usage page', mine('crew', u.crew.hasKey)), row('Steel key', 'Only for the Usage page', mine('steel', u.steel.hasKey)), row('Google Calendar key', 'For public calendars', tidy(saved(g.calendars.key), go('settings/accounts'))), row('Update key', 'Lets Golem update itself', tidy(saved(up.hasKey), go('settings/updates'))), r.settings.providers.filter(x => x.id === 'brave' && x.hasKey).map(() => row('Brave Search key', '', tidy(saved(true), go('settings/research'))))),
      h('section.group', h('h2', 'Sign-ins'), g.accounts.map(a => h('div.item', icon('mail', 17), h('b.grow', a.email), a.status === 'reconnect' ? badge('Sign in again', 'warn') : a.paused ? badge('Paused') : badge('Connected', 'ok'))), row('Email and calendar accounts', g.accounts.length ? plural(g.accounts.length, 'Google account') : 'None connected yet', go('settings/accounts', g.accounts.length ? 'Manage' : 'Connect')), row('Canvas account', g.canvas.on ? g.canvas.school : 'Not connected', go('settings/accounts', g.canvas.on ? 'Manage' : 'Connect'))),
      h('section.group', h('h2', 'Installed plugins'), p.packs.map(x => h('button.item', { onclick: () => nav.go('plugins/' + x.id) }, icon('plugin', 17), h('b.grow', x.title), !x.on ? badge('Off') : x.services.some(s => ['off', 'signin'].includes(s.state)) ? badge('Sign in to finish', 'warn') : badge('On', 'ok'))), h('div.row', go('plugins', p.packs.length ? 'All plugins' : 'Add a plugin'))));
  });
}
