'use strict';
// Builds Golem without a window, so tests and the app start exactly the same thing.
const { openKeyring } = require('./keyring.cjs'), { Store } = require('./store.cjs'), { Audit } = require('./audit.cjs'), { Vault } = require('./vault.cjs');
const { Permissions } = require('./permissions.cjs'), { Actions } = require('./actions.cjs'), { Backups } = require('./backup.cjs'), { Files } = require('./files.cjs');
const { Prefs } = require('./prefs.cjs'), { Records } = require('./records.cjs'), { Sentry } = require('./sentry.cjs'), { Notices } = require('./notices.cjs');
const { golemActions } = require('./golem-actions.cjs'), { Memory } = require('../knowledge/memory.cjs'), { AI } = require('../ai/service.cjs'), { Boost } = require('../ai/boost.cjs'), { Chats } = require('../ai/chats.cjs');
const { Reminders } = require('../proactive/reminders.cjs'), { verifyPolicy } = require('../ai/policy.cjs');
// Upgrade steps per collection. Only ever add to the end of a list.
const MIGRATIONS = {};

function createCore({ dir, protector, fetcher, showNotice = () => {}, now = () => new Date() }) {
  verifyPolicy();
  const key = openKeyring(dir, protector), store = new Store({ dir, key, migrations: MIGRATIONS });
  const audit = new Audit(store), vault = new Vault(store, protector), permissions = new Permissions({ store, audit, now: () => +now() }), actions = new Actions({ permissions, audit });
  const files = new Files({ store, key, dir }), backups = new Backups({ store, key, dir, files }), prefs = new Prefs(store), records = new Records({ store, audit }), sentry = new Sentry({ store, audit });
  const memory = new Memory(store, audit), ai = new AI({ store, vault, audit, fetcher }), notices = new Notices({ store, prefs: () => prefs.get(), show: showNotice, now });
  for (const a of golemActions({ records, store, memory, now })) actions.add(a);
  const chats = new Chats({ store, ai, actions, memory, audit, prefs: () => prefs.get(), now });
  const boost = chats.boost = new Boost({ store, ai, audit, now });
  const reminders = new Reminders({ records, notify: n => notices.add(n), now: () => +now() });
  const jobs = [], core = { dir, key, store, audit, vault, permissions, actions, files, backups, prefs, records, sentry, memory, ai, boost, notices, chats, reminders, now, jobs, fetcher };
  // Small background jobs. every: minutes. A failing job never stops the others.
  core.addJob = (name, every, run) => jobs.push({ name, every: every * 60e3, last: 0, run, busy: false });
  core.addJob('reminders', 0.25, () => { reminders.tick(); notices.tick(); });
  core.addJob('daily backup', 30, () => { if (backups.due()) backups.auto('daily'); });
  core.addJob('tidy memory', 720, () => memory.purge());
  core.tick = async () => {
    const t = Date.now();
    await Promise.all(jobs.map(async j => { if (j.busy || t - j.last < j.every - 500) return; j.busy = true; j.last = t; try { await j.run(); } catch (e) { audit.add({ actor: 'golem', action: 'Background job failed', target: j.name, outcome: 'failed', detail: e.message }); } finally { j.busy = false; } }));
  };
  // Pause, lock and the tray all stop the same things.
  core.stopEverything = why => { core.team?.stopAll(); core.classroom?.stopAll(why); chats.stopAll(); core.research?.stopAll(); core.automations?.stopAll(); core.computer?.stop(why); };
  // Sentry hides the screen, so what the owner was watching stops. Background work they switched on carries on.
  core.stopForLock = () => { core.team?.stopAll('Golem was locked.'); core.classroom?.stopAll('Golem was locked.'); chats.stopAll(); core.computer?.stop('Golem was locked'); };
  // Answers an approval. If the task that asked is gone (Golem was restarted), the action runs now.
  core.answerApproval = async (id, yes, how) => {
    const row = permissions.answer(id, yes, how);
    if (!yes || row.handled) return { status: row.status };
    return actions.runApproved(row);
  };
  // Buttons on a notification, pressed in the window or on a paired phone.
  core.actOnNotice = async (id, act, by = 'owner') => {
    if (by === 'phone') audit.add({ actor: 'phone', action: 'Notification answered', target: notices.list().find(x => x.id === id)?.title || '' }); const n = notices.list().find(x => x.id === id); if (!n) return undefined; if (act === 'later') { notices.snooze(id, 60); return undefined; }
    if (act === 'do') { if (!n.proposal || n.taken) throw new Error('That suggestion is gone.'); const r = await actions.execute(n.proposal.action, n.proposal.input, { actor: by }); if (r.status !== 'done') throw new Error(r.message); store.update('notices', [], rows => { const x = rows.find(y => y.id === id); if (x) x.taken = true; }); notices.read(id); core.mind?.react(n, 'acted'); return { note: r.result.note, undo: r.result.undo }; }
    if (act === 'open') { notices.read(id); core.mind?.react(n, 'acted'); return undefined; } if (act === 'dismiss') { notices.read(id); core.mind?.react(n, 'dismissed'); return undefined; }
    if (n.ref?.loop) { const r = core.follow.change(n.ref.loop, act); notices.read(id); core.mind.react(n, 'acted'); return r; } if (['push', 'drop'].includes(act)) return undefined;
    if (['on_track', 'behind'].includes(act)) return n.ref?.target ? core.progress.answer(n, act) : undefined;
    if (['turned_in', 'not_yet', 'finished'].includes(act)) return n.ref?.work ? core.turnedIn.answer(n, act) : undefined;
    if (n.ref?.task) reminders.answer(n.ref, act); notices.read(id); return undefined;
  };
  return core;
}
module.exports = { createCore, MIGRATIONS };
