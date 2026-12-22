'use strict';
// Google calendars without a Google sign-in, read only. Two ways in: an API key, which Google only accepts for public
// calendars, and the "secret address" Google gives the owner of every calendar. Key and addresses stay in the vault.
const ICAL = require('ical.js'), { newId, nowIso, clip, addDays } = require('../core/util.cjs');
const SAMPLE = 'en.usa#holiday@group.v.calendar.google.com', MAX = 15_000_000, STEPS = 30000;
const problem = (message, code) => Object.assign(new Error(message), { code });
// What people paste for a public calendar: its ID, or a share or embed link that has the ID inside.
function calendarId(text) {
  let t = String(text || '').trim(); if (/^https?:/i.test(t)) { let u; try { u = new URL(t); } catch { u = null; } if (!u || u.hostname !== 'calendar.google.com') throw new Error('That is not a Google Calendar link.'); const cid = u.searchParams.get('cid') || ''; t = u.searchParams.get('src') || (cid.includes('@') ? cid : Buffer.from(cid, 'base64').toString()); }
  if (!/^[^\s@/?<>"]{1,200}@[\w.-]{3,100}$/.test(t)) throw new Error('That does not look like a calendar ID. It has an @ in it, like abc123@group.calendar.google.com.'); return t;
}
const day = t => t.toString().slice(0, 10), stamp = d => `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}${String(d.getUTCDate()).padStart(2, '0')}`;
// Years of finished events are dropped before the real reading starts, so a big calendar cannot hold Golem up.
function trim(text, from) { const old = stamp(addDays(from, -60)); return text.replace(/BEGIN:VEVENT\r?\n[\s\S]*?END:VEVENT\r?\n/g, b => { if (/^(RRULE|RDATE|RECURRENCE-ID)/m.test(b)) return b; const m = /^DTSTART[^:\r\n]*:(\d{8})/m.exec(b); return m && m[1] < old ? '' : b; }); }
// Turns a calendar file into the same shape Google's API gives, with repeating events written out between two moments.
function readCalendar(text, from, to, owner = '') {
  if (!/^\uFEFF?\s*BEGIN:VCALENDAR/.test(text)) throw new Error('That address did not return a calendar.');
  const root = new ICAL.Component(ICAL.parse(trim(text.replace(/^\uFEFF?\s*/, ''), from))), all = root.getAllSubcomponents('vevent'), masters = new Map(), changed = new Map(), out = []; let left = STEPS;
  for (const c of all) { const uid = String(c.getFirstPropertyValue('uid') || newId('ev')), id = c.getFirstPropertyValue('recurrence-id'); if (id) { if (!changed.has(uid)) changed.set(uid, []); changed.get(uid).push(c); } else masters.set(uid, c); }
  const put = (c, uid, s, e) => {
    const a = s.isDate ? new Date(s.year, s.month - 1, s.day) : s.toJSDate(), b = !e ? a : e.isDate ? new Date(e.year, e.month - 1, e.day) : e.toJSDate(); if (!(a < to) || (b > a ? b <= from : a < from)) return; if (String(c.getFirstPropertyValue('status')).toUpperCase() === 'CANCELLED') return;
    const text = n => String(c.getFirstPropertyValue(n) || ''), me = owner && c.getAllProperties('attendee').find(p => String(p.getFirstValue()).toLowerCase() === 'mailto:' + owner.toLowerCase()), when = (t, d) => t.isDate ? { date: day(t) } : { dateTime: d.toISOString() };
    out.push({ id: `${uid}_${s.isDate ? day(s) : a.toISOString()}`, summary: text('summary'), location: text('location'), description: text('description'), start: when(s, a), end: when(e || s, b), ...(text('transp').toUpperCase() === 'TRANSPARENT' ? { transparency: 'transparent' } : {}), ...(me ? { attendees: [{ self: true, responseStatus: String(me.getParameter('partstat') || '').toLowerCase() }] } : {}) });
  };
  const span = ev => ev.startDate && [ev.startDate, ev.endDate];
  for (const [uid, c] of masters) try {
    const ev = new ICAL.Event(c), s = ev.startDate; if (!s) continue; if (!ev.isRecurring()) { put(c, uid, ...span(ev)); continue; }
    const moved = new Set((changed.get(uid) || []).map(x => x.getFirstPropertyValue('recurrence-id').toUnixTime())), length = ev.duration, it = ev.iterator();
    for (let t; left-- > 0 && (t = it.next());) { if ((t.isDate ? new Date(t.year, t.month - 1, t.day) : t.toJSDate()) >= to) break; if (moved.has(t.toUnixTime())) continue; const e = t.clone(); e.addDuration(length); put(c, uid, t, e); }
  } catch { /* one broken event does not hide the rest */ }
  for (const [uid, list] of changed) for (const c of list) try { put(c, uid, ...span(new ICAL.Event(c))); } catch { /* the same */ }
  return { name: clip(String(root.getFirstPropertyValue('x-wr-calname') || ''), 60), events: out.sort((x, y) => (x.start.dateTime || x.start.date).localeCompare(y.start.dateTime || y.start.date)) };
}

class CalendarLinks {
  constructor({ store, vault, audit, fetcher, now = () => new Date(), base = '' }) { Object.assign(this, { store, vault, audit, now, base }); this.fetch = fetcher || ((...a) => fetch(...a)); this.api = base ? base + '/calendar' : 'https://www.googleapis.com/calendar/v3'; this.files = new Map(); this.listeners = new Set(); }
  emit() { for (const fn of this.listeners) fn(); }
  // ref is the calendar's own Google ID, so the same calendar is recognised when an account shows it too.
  list() { return this.store.get('calendar-links', []); }
  find(ref) { return this.list().find(c => c.ref === ref); }
  key() { return this.vault.get('calendar-key') || ''; }
  describe() { const k = this.key(); return { key: !!k, keyHint: k ? '…' + k.slice(-4) : '', items: this.list() }; }
  patch(id, p) { const old = this.list().find(c => c.id === id); if (!old || Object.entries(p).every(([k, v]) => old[k] === v)) return; this.store.update('calendar-links', [], rows => { Object.assign(rows.find(c => c.id === id), p); }); this.emit(); }
  async get(url, headers) { try { return await this.fetch(url, { headers, redirect: 'manual', signal: AbortSignal.timeout(30000) }); } catch { throw problem('Google could not be reached. Check your internet.', 'offline'); } }
  // The key travels in a header, never in the address.
  async ask(key, ref, query) {
    const r = await this.get(`${this.api}/calendars/${encodeURIComponent(ref)}/events?${new URLSearchParams(query)}`, { 'X-Goog-Api-Key': key }), j = await r.json().catch(() => ({})); if (r.ok) return j; const why = JSON.stringify(j.error || '');
    if (/API_KEY_INVALID|API key not valid|API_KEY_EXPIRED/i.test(why)) throw problem('Google does not accept this API key. Copy it again from Google Cloud, under Credentials.', 'key');
    if (/SERVICE_DISABLED|accessNotConfigured/i.test(why)) throw problem('This key works, but the Google Calendar API is switched off in its project. Switch it on, wait a few minutes and try again.', 'api-off');
    if (/API_KEY_\w+_BLOCKED/.test(why)) throw problem('This key is limited to something else. In Google Cloud, set its application restriction to None and its API restriction to Google Calendar API.', 'blocked');
    if (r.status === 404 || r.status === 403) throw problem('Google does not show this calendar to an API key. Keys only open public calendars. If it is your own private calendar, add its secret link instead.', 'private');
    throw problem(r.status === 429 ? 'Google is busy. Golem tries again later.' : `Google answered with a problem (${r.status}).`, String(r.status));
  }
  async setKey(text) {
    const key = String(text || '').trim(); if (!key) { this.vault.delete('calendar-key'); this.audit.add({ actor: 'owner', action: 'Google Calendar API key removed' }); this.emit(); return; }
    if (/\.apps\.googleusercontent\.com$/.test(key) || /^GOCSPX-/.test(key)) throw new Error('That is a client ID or secret. An API key is a different thing: in Google Cloud choose Create credentials, then API key.'); if (!/^[\w.-]{30,200}$/.test(key)) throw new Error('That does not look like a Google API key. Copy all of it, without spaces.');
    await this.ask(key, SAMPLE, { maxResults: 1 }); this.vault.set('calendar-key', key, { label: 'Google Calendar API key' }); this.audit.add({ actor: 'owner', action: 'Google Calendar API key saved' }); this.emit();
  }
  address(text) {
    const t = String(text || '').trim().replace(/^webcal:/i, 'https:'); let u; try { u = new URL(t); } catch { throw new Error('Paste the whole link. It starts with https://calendar.google.com/calendar/ical/'); }
    const ok = this.base ? u.origin === this.base : u.protocol === 'https:' && u.hostname === 'calendar.google.com' && !u.port && !u.username, m = ok && /^\/calendar\/ical\/([^/]+)\/(public|private-[\w-]+)\/(basic|full)\.ics$/.exec(u.pathname);
    if (!m) throw new Error('That is not the right link. Copy "Secret address in iCal format" from the calendar\'s settings. It ends in basic.ics.'); let ref; try { ref = decodeURIComponent(m[1]); } catch { throw new Error('That link is damaged. Copy it again.'); } return { url: u.origin + u.pathname, ref };
  }
  async file(url) {
    const have = this.files.get(url); if (have && have.until > Date.now()) return have.text; const r = await this.get(url, {});
    if (!r.ok) throw problem([301, 302, 303, 307, 400, 401, 403, 404, 410].includes(r.status) ? 'Google no longer opens this link. It may have been reset, or a school or work account may block it. Copy it again from the calendar\'s settings.' : `Google answered with a problem (${r.status}).`, String(r.status));
    if (+r.headers.get('content-length') > MAX) throw new Error('That calendar is too large.'); const text = await r.text(); if (text.length > MAX) throw new Error('That calendar is too large.'); this.files.clear(); this.files.set(url, { text, until: Date.now() + 60e3 }); return text;
  }
  async add({ kind, text, name = '' }) {
    if (this.list().length >= 30) throw new Error('That is the most calendars Golem can follow this way.'); const from = this.now(), to = addDays(from, 60); let ref, found, url = '';
    if (kind === 'public') { const key = this.key(); if (!key) throw new Error('Add your API key first.'); ref = calendarId(text); found = (await this.ask(key, ref, { maxResults: 1 })).summary; } else { ({ url, ref } = this.address(text)); found = readCalendar(await this.file(url), from, to).name; }
    const old = this.find(ref), row = { id: old?.id || newId('cl'), kind, ref, name: clip(name.trim() || found || ref, 60), added: nowIso(), checked: '', error: '' }; if (url) this.vault.set('calendar-link-' + row.id, url, { label: 'Calendar: ' + row.name }); else this.vault.delete('calendar-link-' + row.id);
    this.store.update('calendar-links', [], rows => { const i = rows.findIndex(c => c.id === row.id); if (i < 0) rows.push(row); else rows[i] = row; }); this.audit.add({ actor: 'owner', action: kind === 'public' ? 'Public calendar added' : 'Calendar link saved', target: row.name }); this.emit(); return row;
  }
  remove(id) { const c = this.list().find(x => x.id === id); if (!c) return; this.vault.delete('calendar-link-' + id); this.files.clear(); this.store.update('calendar-links', [], rows => rows.filter(x => x.id !== id)); this.audit.add({ actor: 'owner', action: 'Calendar removed from Golem', target: c.name }); this.emit(); }
  // Events in Google's own shape.
  async events(c, from, to) {
    try {
      let out = []; if (c.kind === 'link') { const url = this.vault.get('calendar-link-' + c.id); if (!url) throw new Error('Paste this calendar\'s link again.'); out = readCalendar(await this.file(url), from, to, c.ref).events; }
      else { const key = this.key(); if (!key) throw new Error('This calendar needs your API key. Add it again.'); let page = ''; for (let i = 0; i < 8; i++) { const r = await this.ask(key, c.ref, { singleEvents: true, orderBy: 'startTime', timeMin: from.toISOString(), timeMax: to.toISOString(), maxResults: 250, ...(page ? { pageToken: page } : {}) }); out.push(...(r.items || [])); page = r.nextPageToken; if (!page) break; } }
      this.patch(c.id, { checked: nowIso(), error: '' }); return out;
    } catch (e) { this.patch(c.id, { error: clip(e.message, 300) }); throw e; }
  }
}
module.exports = { CalendarLinks, readCalendar, calendarId };
