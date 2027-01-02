'use strict';
// Timed assignment reminders use the already deployed High John Cloudflare worker.
// The worker keeps the Sendblue delivery alive while Golem is closed.
const DAY = 864e5;
function wall(at, tz) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(at)).map(p => [p.type, p.value]));
  return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` };
}
function reminderTime(assignment, tz) {
  const due = Date.parse(assignment.due || '');
  if (!Number.isFinite(due)) return null;
  const local = wall(due, tz), minute = Number(local.time.slice(0, 2)) * 60 + Number(local.time.slice(3));
  let at;
  if (minute === 495) { // 8:15 AM is the 7:15 AM briefing, never 6:15.
    const day = wall(due - 60 * 60e3, tz);
    at = due - 60 * 60e3;
    return { at, ...day };
  }
  if (minute <= 495 || minute > 900) return null;
  at = due - 2 * 60 * 60e3;
  return { at, ...wall(at, tz) };
}
function statusLine(a, checkedAt, now) {
  if (!Number.isFinite(Date.parse(checkedAt || '')) || now - Date.parse(checkedAt || '') > 3 * 60 * 60e3 || !['pages', 'token'].includes(a.source || '')) return 'Canvas status could not be verified (the available Canvas data may be stale).';
  if (['in', 'graded', 'excused'].includes(a.state)) return 'Canvas shows submitted.';
  return 'Canvas shows not submitted; completion is uncertain. Is it finished?';
}
function message(a, checkedAt, now, tz) {
  const due = new Date(a.due).toLocaleTimeString('en-US', { timeZone: tz, hour: 'numeric', minute: '2-digit' });
  return `Assignment reminder: ${a.title} — ${a.course || 'class'}; due ${due}. ${statusLine(a, checkedAt, now)}`;
}
async function syncCanvasReminders({ canvas, texts, store, now = () => new Date(), tz = Intl.DateTimeFormat().resolvedOptions().timeZone }) {
  const zone = tz; try { new Intl.DateTimeFormat('en', { timeZone: zone }); } catch { return { scheduled: 0, cancelled: 0, error: 'timezone' }; }
  try { await canvas.sync({ quick: true, dates: true }); } catch { /* stale data is reported in the scheduled message */ }
  const state = canvas.state(), at = +now(), wanted = new Map();
  for (const a of state.items || []) {
    const when = reminderTime(a, zone); if (!when || when.at <= at || ['in', 'graded', 'excused'].includes(a.state)) continue;
    const key = `${a.id}:${Date.parse(a.due)}:${when.at}`;
    wanted.set(key, { a, when });
  }
  const saved = store.get('canvas', {}).canvasTimedReminders || {}, next = {}, textsNow = texts.describe().reminders || [];
  let scheduled = 0, cancelled = 0;
  for (const [key, row] of wanted) {
    const prior = saved[key], text = message({ ...row.a, source: state.source }, state.checked, at, zone);
    if (prior && textsNow.some(r => r.id === prior)) { next[key] = prior; continue; }
    const result = await texts.remind('set_reminder', { what: text, date: row.when.date, time: row.when.time });
    const id = /\b([\w-]{20,})\b/.exec(result)?.[1] || (texts.describe().reminders || []).find(r => r.what === text)?.id;
    if (id) { next[key] = id; scheduled++; }
  }
  for (const [key, id] of Object.entries(saved)) if (!wanted.has(key) || next[key] !== id) {
    try { await texts.unremind(id); cancelled++; } catch { /* retry on the next pass */ next[key] = id; }
  }
  store.set('canvas', { ...store.get('canvas', {}), canvasTimedReminders: next });
  return { scheduled, cancelled };
}
module.exports = { reminderTime, statusLine, message, syncCanvasReminders };
