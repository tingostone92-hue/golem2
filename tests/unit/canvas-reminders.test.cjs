'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { reminderTime, statusLine, syncCanvasReminders } = require('../../src/main/school/canvas-reminders.cjs');
const TZ = 'America/Los_Angeles';
const due = (day, hh, mm, offset) => new Date(Date.parse(`${day}T${hh}:${mm}:00${offset}`)).toISOString();

test('Canvas reminder windows: 8:15 briefing, two hours before 10:30 and 3 PM only', () => {
  assert.deepEqual(reminderTime({ due: due('2027-01-15', '08', '15', '-08:00') }, TZ), { at: Date.parse('2027-01-15T15:15:00Z'), date: '2027-01-15', time: '07:15' });
  assert.deepEqual(reminderTime({ due: due('2027-01-15', '10', '30', '-08:00') }, TZ), { at: Date.parse('2027-01-15T16:30:00Z'), date: '2027-01-15', time: '08:30' });
  assert.deepEqual(reminderTime({ due: due('2027-01-15', '15', '00', '-08:00') }, TZ), { at: Date.parse('2027-01-15T19:00:00Z'), date: '2027-01-15', time: '13:00' });
  assert.equal(reminderTime({ due: due('2027-01-15', '08', '14', '-08:00') }, TZ), null);
  assert.equal(reminderTime({ due: due('2027-01-15', '15', '01', '-08:00') }, TZ), null);
});
test('reminder wall time follows DST and handles a due date on the next local day', () => {
  assert.equal(reminderTime({ due: '2027-03-14T15:15:00.000Z' }, TZ).time, '07:15');
  assert.deepEqual(reminderTime({ due: '2027-03-14T00:15:00.000Z' }, TZ), { at: Date.parse('2027-03-13T23:15:00Z'), date: '2027-03-13', time: '14:15' });
});
test('submitted and uncertain Canvas states are reported without claiming completion', () => {
  const now = Date.parse('2027-01-15T17:00:00Z'), checked = new Date(now - 60e3).toISOString();
  assert.match(statusLine({ state: 'in', source: 'token' }, checked, now), /shows submitted/);
  assert.match(statusLine({ state: 'open', source: 'pages' }, checked, now), /completion is uncertain.*Is it finished/);
  assert.match(statusLine({ state: 'open', source: 'feed' }, checked, now), /could not be verified/);
  assert.match(statusLine({ state: 'open', source: 'token' }, '', now), /could not be verified/);
});
test('duplicate scheduling is idempotent and cancels reminders after submission or due-date change', async () => {
  let items = [{ id: 'a1', title: 'Essay', course: 'English', due: '2027-01-15T18:30:00Z', state: 'open' }];
  const saved = { canvas: {} }, sent = [], cancelled = [];
  const store = { get: k => saved[k] || {}, set: (k, v) => { saved[k] = v; } };
  const texts = { describe: () => ({ reminders: sent.map(x => ({ id: x.id, what: x.what })) }), remind: async (_name, args) => { const row = { id: 'rem-' + (sent.length + 1), what: args.what }; sent.push(row); return row.what; }, unremind: async id => { cancelled.push(id); const i = sent.findIndex(x => x.id === id); if (i >= 0) sent.splice(i, 1); } };
  const canvas = { sync: async () => {}, state: () => ({ items, source: 'token', checked: '2027-01-15T17:00:00Z' }) }, now = () => new Date('2027-01-15T17:00:00Z');
  await syncCanvasReminders({ canvas, texts, store, now, tz: TZ });
  await syncCanvasReminders({ canvas, texts, store, now, tz: TZ });
  assert.equal(sent.length, 1);
  items = [{ ...items[0], due: '2027-01-15T19:00:00Z' }];
  await syncCanvasReminders({ canvas, texts, store, now, tz: TZ });
  assert.equal(cancelled.length, 1, 'old due-date reminder is cancelled');
  assert.equal(sent.length, 1, 'replacement due-date reminder is scheduled');
  items = [{ ...items[0], state: 'in' }];
  await syncCanvasReminders({ canvas, texts, store, now, tz: TZ });
  assert.equal(sent.length, 0, 'a newly submitted assignment no longer has a warning queued');
});
test('Canvas failures do not trigger a live Sendblue request', async () => {
  let sends = 0;
  const r = await syncCanvasReminders({ canvas: { sync: async () => { throw Error('offline'); }, state: () => ({ items: [], source: '', checked: '' }) }, texts: { describe: () => ({ reminders: [] }), remind: async () => { sends++; } }, store: { get: () => ({}), set: () => {} }, now: () => new Date('2027-01-15T17:00:00Z'), tz: TZ });
  assert.equal(r.scheduled, 0);
  assert.equal(sends, 0);
});
