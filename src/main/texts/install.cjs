'use strict';
// Texting and video calls with High John: channels for Systems, Texting and calls, and the tool to text the owner.
const { s } = require('../core/schema.cjs'), { Texts, SHARES } = require('./texts.cjs'), { code } = require('../phone/install.cjs');
function install({ core, on, ui, app }) {
  const test = !app?.isPackaged && process.env.GOLEM_TEST_TEXTS ? JSON.parse(process.env.GOLEM_TEST_TEXTS) : null, real = core.fetcher || ((...a) => fetch(...a));
  // Automated tests answer for Cloudflare and the worker too.
  const fetcher = test ? (u, o) => real(String(u).replace('https://api.cloudflare.com', test.cloudflare).replace(/^https:\/\/[^/]+\.workers\.dev/, test.worker), o) : real;
  const texts = core.texts = new Texts({ ...core, fetcher, base: test ? { sendblue: test.sendblue, gemini: test.gemini } : {}, school: () => core.school, calendar: () => core.calendar, now: () => core.now(), ...(test ? { wait: async () => {} } : {}) }), TOKEN = () => s.str({ min: 20, max: 300, pattern: /^\S+$/ }), KEY = () => s.str({ max: 300, pattern: /^\S*$/, optional: true });
  const tell = () => { if (!core.sentry.locked) ui.send('texts', texts.describe()); }; texts.listeners.add(tell); core.addJob('texts with high john', 1, () => texts.on ? texts.sync().catch(() => {}) : undefined);
  on('texts:state', s.none(), () => texts.describe()); on('texts:setup', s.obj({ token: TOKEN(), id: KEY(), secret: KEY(), line: s.str({ max: 30, optional: true }), owner: s.str({ max: 30, optional: true }) }), v => texts.setup(v)); on('texts:remove', s.obj({ token: TOKEN() }), v => texts.remove(v.token));
  on('texts:share', s.obj({ id: s.str({ enum: Object.keys(SHARES) }), on: s.bool() }), async v => { texts.share(v.id, v.on); if (texts.on) await texts.sync().catch(() => {}); return texts.describe(); }); on('texts:sync', s.none(), async () => { await texts.sync(); return texts.describe(); }); on('texts:clear', s.none(), () => { texts.save({ log: [] }); return texts.describe(); });
  // here: opens the call page in this PC's own browser, because Golem's browser never gets the camera. phone: a code to scan.
  on('texts:call', s.obj({ who: s.str({ enum: ['john', 'tutor'] }), where: s.str({ enum: ['here', 'phone'] }) }), async v => { const url = await texts.callLink(v.who); if (v.where === 'phone') return { code: code(url) }; if (test) texts.opened = globalThis.__golemCall = url; else ui.callPage(url); return { opened: true }; });
  on('texts:forget', s.obj({ id: s.str({ max: 20, pattern: /^[\w-]+$/ }) }), v => texts.forget(v.id));
  on('texts:test', s.none(), async () => { await texts.text('This is High John. Text me back and I will answer, also when your computer is off.'); return texts.describe(); });
  core.actions.add({ id: 'text_me', title: 'Text the owner', about: 'Send the owner one short text message to their own phone. Use it only when the owner asks to be texted something. It can never write to anybody else.', scope: 'mail', level: 1, use: ['chat'], input: s.obj({ text: s.str({ min: 1, max: 1000, description: 'Plain text, short' }) }), summary: i => i.text.slice(0, 120), run: async (i, ctx) => { await texts.text(i.text, { tainted: !!ctx.tainted }); return { note: 'Sent to the owner\'s phone.' }; } });
}
module.exports = { install };
