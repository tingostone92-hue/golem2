'use strict';
const crypto = require('node:crypto');
const newId = (prefix = '') => prefix + crypto.randomUUID().replace(/-/g, '').slice(0, 20);
const nowIso = () => new Date().toISOString();
const pad = n => String(n).padStart(2, '0');
// Local calendar date, never UTC, so "today" matches the owner's clock.
const localDate = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const localTime = (d = new Date()) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
// "Wed, Dec 23 at 4:00 PM", for text people read
const nice = (date, time) => { const [y, m, d] = String(date).split('-').map(Number), t = time ? new Date(2000, 0, 1, +time.slice(0, 2), +time.slice(3)).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) : ''; return new Date(y, m - 1, d).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', ...(y === new Date().getFullYear() ? {} : { year: 'numeric' }) }) + (t ? ' at ' + t : ''); };
const clip = (text, max) => { const t = String(text ?? ''); return t.length > max ? t.slice(0, max - 1) + '…' : t; };
const sha256 = data => crypto.createHash('sha256').update(data).digest('hex');
// Stable JSON, so the same input always gives the same approval hash.
const canonical = v => Array.isArray(v) ? '[' + v.map(canonical).join(',') + ']'
  : v && typeof v === 'object' ? '{' + Object.keys(v).sort().filter(k => v[k] !== undefined).map(k => JSON.stringify(k) + ':' + canonical(v[k])).join(',') + '}'
  : JSON.stringify(v) ?? 'null';
const sleep = (ms, signal) => new Promise((resolve, reject) => {
  if (signal?.aborted) return reject(signal.reason ?? new Error('Stopped'));
  const t = setTimeout(() => { signal?.removeEventListener('abort', stop); resolve(); }, ms);
  const stop = () => { clearTimeout(t); reject(signal.reason ?? new Error('Stopped')); };
  signal?.addEventListener('abort', stop, { once: true });
});
module.exports = { newId, nowIso, localDate, localTime, addDays, clip, nice, sha256, canonical, sleep, pad };
