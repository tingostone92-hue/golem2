'use strict';
// The Apollo agents' browsers for Canvas: what the window may ask for, the tool of the agents, and the word to the owner when Canvas signs out.
const { s, id } = require('../core/schema.cjs'), { localDate, clip } = require('../core/util.cjs'), { CanvasWeb, CREW, PAGES } = require('./canvas-web.cjs');
const { syncCanvasReminders } = require('./canvas-reminders.cjs');
const HALF = 30 * 6e4;
function install({ core, on, ui, app }) {
  const { canvas, mind } = core; let pretend = ''; try { pretend = !app?.isPackaged && process.env.GOLEM_TEST_CANVAS ? new URL(process.env.GOLEM_TEST_CANVAS).origin : ''; } catch { /* only for tests */ }
  const web = core.canvasWeb = new CanvasWeb({ core, pretend }); canvas.pages = o => web.read(o); canvas.whyPages = () => web.state().why; canvas.offPages = () => web.state().on ? web.remove() : undefined; if (core.browser) core.browser.onpage = p => web.arrived(p); web.report();
  // High John's Cloudflare alarm delivers these through Sendblue even while this computer is asleep.
  core.addJob('Canvas assignment texts', 1, () => core.texts?.on ? syncCanvasReminders({ canvas, texts: core.texts, store: canvas.store, now: () => core.now() }).catch(() => {}) : undefined);
  // Whoever needs a due date gets one from the browser. What was read in the last half hour is good enough. After that the agents open the pages with
  // due dates first, one look for everybody who asks, and the answer waits for them a moment. A look that failed is not tried again right away.
  let tried = 0, look = null; canvas.fresh = async ({ signal, wait = 45000 } = {}) => {
    const st = canvas.state(), t = +core.now(), lv = core.permissions.settings(); if (!st.pages || !st.webIn || st.paused || lv.paused || core.away?.() || lv.levels.canvas < 1 || t - (Date.parse(st.checked) || 0) < HALF || (!look && t - tried < HALF / 3)) return;
    if (!look) tried = t; look ||= canvas.sync({ quick: true, dates: true }).then(() => core.refreshToday?.(), e => { if (e.name !== 'AbortError') canvas.patch({ error: clip(e.message, 200) }); }).finally(() => { look = null; }); let timer; await Promise.race([look, new Promise(ok => { timer = setTimeout(ok, wait); signal?.addEventListener('abort', ok, { once: true }); })]); clearTimeout(timer);
  };
  // An email from Canvas says that something is new. The agents look at the page once, a little later, because these emails come in bunches.
  let bell = null; canvas.soon = () => { bell ||= setTimeout(() => { bell = null; const st = canvas.state(); if (st.pages && st.webIn && !st.paused) canvas.sync({ quick: true, dates: true }).then(() => core.refreshToday?.(), () => {}); }, 60000); bell.unref?.(); };
  // Google refused the sign-in inside Golem. That is Google's word, so nothing goes round it: a saved link or token gives the due dates again, right away.
  web.no = link => { core.notices.add({ key: 'cv-google-' + localDate(core.now()), title: 'Google did not allow the Canvas sign-in in Golem', body: link ? 'Your calendar link or token goes on giving Golem the due dates, as before.' : 'Golem sees no due dates from Canvas this way. A calendar link from Canvas still works.', open: 'canvas', source: 'Canvas browsers', why: 'Google allows a sign-in only in some browsers' }); if (link) core.proactive.run('canvas').catch(() => {}); };
  // Canvas ended the sign-in, or something else stopped the reading. Said once a day, and never at night.
  web.lost = st => mind.tell([{ key: 'cv-web-' + localDate(core.now()), kind: 'other', title: st.code === 'out' ? 'Sign in to Canvas again' : 'The agents cannot read Canvas', body: st.code === 'out' ? 'Canvas ended your sign-in, so nothing in Golem sees new due dates until you are in again. One click opens the sign-in page.' : st.why, open: 'canvas', source: 'Canvas browsers', why: 'Without it Golem cannot see what is due and what is turned in' }]);

  core.actions.add({ id: 'look_in_canvas', title: 'Look in Canvas itself', about: 'Your own browser for the owner\'s real Canvas, signed in as the owner, only for looking: class pages, modules, announcements, files, instructions, and what is turned in. do "open" with class and page, or with the name of an assignment; "link" with the number of a link on the open page, also for a file; "more" for the next part of a long page; "back" for the page before. Without a class it names the classes. Assignments and due dates are quicker with look_at_canvas and rubrics with look_at_rubric, so use this for what those do not have. It never submits, posts, types or changes anything, and quizzes are never started with it.', scope: 'canvas', level: 1, untrusted: true, only: Object.keys(CREW), use: ['chat'],
    input: s.obj({ do: s.str({ enum: ['open', 'link', 'more', 'back'] }), class: s.str({ max: 200, optional: true, description: 'The name of the class' }), page: s.str({ enum: Object.keys(PAGES), optional: true, description: 'Which page of the class. front is its start page' }), assignment: s.str({ max: 300, optional: true, description: 'The name of an assignment, in place of class and page' }), link: s.num({ int: true, min: 1, max: 100, optional: true }) }),
    summary: i => i.do === 'open' ? i.assignment || [i.class, i.page].filter(Boolean).join(', ') || 'Your classes' : { link: `Link ${i.link || ''}`, more: 'The next part of the page', back: 'The page before' }[i.do], run: (i, ctx) => web.lookUp(i, ctx) });

  // Changes go to the window a few times a second. The pictures are on the Round Table page, with those of all other agents.
  let timer = null; const tell = () => { timer ||= setTimeout(() => { timer = null; if (!core.sentry.locked) ui.send('canvas-web', web.view()); }, 120); timer.unref?.(); };
  web.listeners.add((who, what) => { core.screens.heard(who, what); if (what !== 'shot') tell(); }); canvas.listeners.add(tell);
  const none = s.none(), round = all => { web.all = !!all; return core.proactive.run('canvas', { byHand: true }).finally(() => { web.all = false; }); };
  on('canvasweb:get', none, () => web.view());
  on('canvasweb:setup', s.obj({ site: s.str({ min: 4, max: 300 }), account: id({ optional: true }) }), v => web.setup(v)); on('canvasweb:signin', s.obj({ look: s.bool({ optional: true }) }, { optional: true }), async v => v?.look && await web.known() ? web.view() : web.signIn());
  on('canvasweb:read', s.obj({ all: s.bool({ optional: true }) }), async v => { if (!['in', 'checking'].includes(web.state().status)) web.patch({ status: 'checking', code: '', why: '' }); web.report(); await round(v.all); return web.view(); });
  on('canvasweb:stop', none, () => { web.stop(); return web.view(); }); on('canvasweb:signout', none, () => web.signOut()); on('canvasweb:remove', none, () => web.remove()); on('canvasweb:open', s.obj({ id: id() }), v => web.openClass(v.id)); on('canvasweb:class', s.obj({ id: id(), on: s.bool() }), v => web.choose(v.id, v.on));
}
module.exports = { install };
