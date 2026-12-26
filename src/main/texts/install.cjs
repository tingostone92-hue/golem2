'use strict';
// Texting with High John: channels for Systems, Texting, and the tool to text the owner.
const { s } = require('../core/schema.cjs'), { Texts, SHARES } = require('./texts.cjs');
function install({ core, on, ui, app }) {
  const test = !app?.isPackaged && process.env.GOLEM_TEST_TEXTS ? JSON.parse(process.env.GOLEM_TEST_TEXTS) : null, real = core.fetcher || ((...a) => fetch(...a));
  // Automated tests answer for Cloudflare and the worker too.
  const fetcher = test ? (u, o) => real(String(u).replace('https://api.cloudflare.com', test.cloudflare).replace(/^https:\/\/[^/]+\.workers\.dev/, test.worker), o) : real;
  const texts = core.texts = new Texts({ ...core, fetcher, base: test ? { sendblue: test.sendblue, gemini: test.gemini } : {}, school: () => core.school, calendar: () => core.calendar, now: () => core.now(), ...(test ? { wait: async () => {} } : {}) }), TOKEN = () => s.str({ min: 20, max: 300, pattern: /^\S+$/ }), KEY = () => s.str({ max: 300, pattern: /^\S*$/, optional: true });
  const tell = () => { if (!core.sentry.locked) ui.send('texts', texts.describe()); }; texts.listeners.add(tell); core.addJob('texts with high john', 1, () => texts.on ? texts.sync().catch(() => {}) : undefined);
  on('texts:state', s.none(), () => texts.describe()); on('texts:setup', s.obj({ token: TOKEN(), id: KEY(), secret: KEY(), line: s.str({ min: 5, max: 30 }), owner: s.str({ min: 5, max: 30 }) }), v => texts.setup(v)); on('texts:remove', s.obj({ token: TOKEN() }), v => texts.remove(v.token));
  on('texts:share', s.obj({ id: s.str({ enum: Object.keys(SHARES) }), on: s.bool() }), async v => { texts.share(v.id, v.on); if (texts.on) await texts.sync().catch(() => {}); return texts.describe(); }); on('texts:sync', s.none(), async () => { await texts.sync(); return texts.describe(); }); on('texts:clear', s.none(), () => { texts.save({ log: [] }); return texts.describe(); });
  on('texts:test', s.none(), async () => { await texts.text('This is High John. Text me back and I will answer, also when your computer is off.'); return texts.describe(); });
  core.actions.add({ id: 'text_me', title: 'Text the owner', about: 'Send the owner one short text message to their own phone. Use it only when the owner asks to be texted something. It can never write to anybody else.', scope: 'mail', level: 1, use: ['chat'], input: s.obj({ text: s.str({ min: 1, max: 1000, description: 'Plain text, short' }) }), summary: i => i.text.slice(0, 120), run: async (i, ctx) => { await texts.text(i.text, { tainted: !!ctx.tainted }); return { note: 'Sent to the owner\'s phone.' }; } });
}
module.exports = { install };
