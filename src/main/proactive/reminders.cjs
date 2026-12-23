'use strict';
// Planner reminders. Runs in the main process, so they arrive even when the window is hidden in the tray.
const P = require('../../shared/planner-core.js');
class Reminders {
  constructor({ records, notify, now = Date.now }) { this.records = records; this.notify = notify; this.now = now; }
  state() { const v = this.records.all().remind; return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
  tick() {
    const st = this.state(), now = this.now(), first = !st.lastCheck, { due, missed } = P.collectReminders(this.records.list('plan'), st, now, { tz: P.localZone() });
    if (missed.length) { P.recordMissed(st, missed, now); if (!first) this.notify({ id: 'missed-' + now, kind: 'reminder', title: missed.length === 1 ? 'Missed while Golem was closed' : `${missed.length} reminders were missed while Golem was closed`, body: missed.slice(0, 3).map(m => m.title).join(', '), important: true }); }
    for (const r of due) {
      P.claim(st, r, now, 'pc'); let result = 'delivered', detail = '';
      try { this.notify({ id: 'rem-' + r.key, kind: 'reminder', title: r.title, body: (r.occ.time || 'Today') + (r.late ? ' (late)' : ''), actions: ['done', 'snooze'], ref: { key: r.key, task: r.task, orig: r.occ.orig }, important: true }); } catch (e) { result = 'failed'; detail = e.message; }
      P.recordDelivery(st, r.key, result, now, detail);
    }
    if (now - (st.pruned || 0) > 864e5) { P.prune(st, now); st.pruned = now; }
    st.lastCheck = now; this.records.save({ remind: st }); if (due.length || missed.length) this.records.emit();
    return { due: due.length, missed: missed.length };
  }
  answer({ key, task, orig }, act) {
    const st = this.state(), now = this.now();
    if (act === 'snooze') P.snooze(st, key, 10, now); else P.dismiss(st, key, now);
    this.records.save({ remind: st });
    if (act === 'done') { const t = this.records.list('plan').find(x => x.id === task); if (t) this.records.change('plan', 'Done: ' + t.title, l => P.completeOcc(l.find(x => x.id === task), orig, now)); }
    this.records.emit();
  }
}
module.exports = { Reminders };
