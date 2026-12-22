'use strict';
// Reads Google's own public holiday calendar with Golem's code, and checks what Google says to a wrong key.
const { CalendarLinks } = require('../../src/main/integrations/calendar-links.cjs');
const box = new Map(), store = { get: (k, d) => box.has(k) ? box.get(k) : d, set: (k, v) => box.set(k, v), update: (k, d, fn) => { const v = box.has(k) ? box.get(k) : d; fn(v); box.set(k, v); } }, vault = { get: k => box.get('v' + k), set: (k, v) => box.set('v' + k, v), delete: k => box.delete('v' + k) };
(async () => {
  const L = new CalendarLinks({ store, vault, audit: { add() {} } }), c = await L.add({ kind: 'link', text: 'https://calendar.google.com/calendar/ical/en.usa%23holiday%40group.v.calendar.google.com/public/basic.ics' }), now = new Date(), events = await L.events(c, now, new Date(+now + 300 * 864e5));
  console.log(`Read "${c.name}": ${events.length} events, first ${events[0]?.summary} on ${events[0]?.start.date}`); if (events.length < 5) throw new Error('Too few events.');
  const said = await L.setKey('AIzaSy' + 'B'.repeat(33)).then(() => 'accepted', e => e.code); console.log('A wrong key:', said); if (said !== 'key') throw new Error('Google\'s answer to a wrong key was not understood.');
})().catch(e => { console.error(e); process.exit(1); });
