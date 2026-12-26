'use strict';
// Texting with High John, and live video calls with High John or Tutor bot. Both come from a small worker in the owner's own Cloudflare account
// (john-worker.js and live-worker.js, with the call page in live/), so they also work while this PC is off. Golem sets it up, tells it what is due and planned, and fetches the conversation. The keys are kept in the vault.
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto'), { upload, undeploy } = require('../phone/link.cjs'), { nowIso, clip, localDate, addDays, newId } = require('../core/util.cjs'), { scrub } = require('../core/redact.cjs'), { openTasks } = require('../core/golem-actions.cjs'), { noticeFacts } = require('../knowledge/memory.cjs');
const SENDBLUE = 'https://api.sendblue.com', GEMINI = 'https://generativelanguage.googleapis.com/v1beta', SECRET = 'high-john-texts', BOOK = 'texts', MODEL = 'gemini-3.5-flash-lite', LIVE = 'gemini-3.8-live', HELPER = 5, KEEP = 300, FRESH = 36e5, MOST = 20;
const SHARES = { school: ['Schoolwork', 'What is due in the next two weeks and whether it is turned in. No grades'], calendar: ['Calendar', 'The next seven days: title, time and place'], tasks: ['Tasks', 'What is open in your planner for the next two weeks'] };
// The male voices that Gemini has, for Tutor bot, the calm ones first. Google gives each a word; the rest says the same in plain words.
const VOICES = [['Schedar', 'Calm and even'], ['Umbriel', 'Easy-going'], ['Algieba', 'Smooth'], ['Enceladus', 'Soft and breathy'], ['Iapetus', 'Clear'], ['Achird', 'Friendly'], ['Zubenelgenubi', 'Casual'], ['Sadaltager', 'Knowing'], ['Rasalgethi', 'Informative'], ['Charon', 'Informative, the voice of High John'], ['Alnilam', 'Firm'], ['Orus', 'Firm'], ['Algenib', 'Gravelly'], ['Puck', 'Upbeat'], ['Sadachbia', 'Lively'], ['Fenrir', 'Excitable']];
const SAMPLE = 'Hi, I am Tutor bot. Show me the problem, and we will take it one step at a time. Et si tu veux, on peut aussi parler français ensemble.', SPEECH = 'gemini-3.8-flash-lite-tts';
// American numbers may be typed any way. Everything else needs the + and the country.
function number(text, what) { const t = String(text || '').trim(), d = t.replace(/\D/g, ''), n = t.startsWith('+') ? '+' + d : d.length === 10 ? '+1' + d : d.length === 11 && d[0] === '1' ? '+' + d : ''; if (!/^\+[1-9]\d{9,14}$/.test(n)) throw new Error(`${what} does not look right. Write it like (555) 123-4567, or with + and the country.`); return n; }
// What Google asks for a million tokens on its paid plan (aistudio.google.com/docs/pricing, December 2026). Only for the estimate that Golem shows.
const PRICE = { 'in:audio': 3, 'in:video': 1, 'in:text': 0.75, 'out:audio': 12, 'out:text': 4.5 }, dollars = use => Object.entries(PRICE).reduce((n, [k, p]) => n + (use?.[k] || 0) / 1e6 * p, 0);
// The helper as one file: the texts, the calls, and the call page with its files inside.
function helper() {
  const read = f => fs.readFileSync(path.join(__dirname, f), 'utf8'), js = 'text/javascript; charset=utf-8', page = { '/live': ['text/html; charset=utf-8', read('live/index.html')], '/live/live.css': ['text/css; charset=utf-8', read('live/live.css')], '/live/live.js': [js, read('live/live.js')], '/live/track.js': [js, read('live/track.js')], '/live/mic.js': [js, read('../../renderer/shell/js/recorder.js')] };
  return read('john-worker.js').replace(/^\/\/ LIVE: .*$/m, () => read('../school/algebra.cjs').replace(/^'use strict';$/m, '').replace(/^module\.exports = .*$/m, '') + read('live-worker.js').replace('PAGE = {};', () => `PAGE = ${JSON.stringify(page)};`));
}
const hosts = rows => [...new Set(rows.map(x => { try { return new URL(x).host; } catch { return ''; } }).filter(Boolean))];

class Texts {
  constructor({ store, vault, audit, notices, records, prefs, permissions, school, calendar, calls = null, fetcher = (...a) => fetch(...a), base = {}, now = () => new Date(), wait = ms => new Promise(r => setTimeout(r, ms)) }) { Object.assign(this, { store, vault, audit, notices, records, prefs, permissions, school, calendar, calls, fetcher, base: { sendblue: SENDBLUE, gemini: GEMINI, ...base }, now, wait }); this.listeners = new Set(); this.busy = null; this.memo = null; this.learn = null; }
  emit() { for (const fn of this.listeners) fn(); }
  book() { return { shares: { school: true, calendar: true, tasks: true }, log: [], got: 0, checked: '', sent: '', error: '', bad: '', others: { n: 0 }, voice: VOICES[0][0], ...this.store.get(BOOK, {}) }; }
  save(v) { this.store.set(BOOK, { ...this.book(), ...v }); this.emit(); }
  secret() { try { return JSON.parse(this.vault.get(SECRET)); } catch { return null; } }
  get on() { return this.vault.has(SECRET); }
  describe() { const b = this.book(), s = this.secret(), l = b.live; return { on: !!s, texting: !!s?.sbId, calls: s && l ? { phones: l.phones || [], left: Math.floor((l.left || 0) / 60), busy: !!l.busy, minutes: Math.round((l.use?.sec || 0) / 60), cost: dollars(l.use), month: l.month || '' } : null, old: !!s && !!b.helper && b.helper < HELPER, line: s?.line || '', owner: s?.owner || '', hasKeys: !!s?.sbId, gemini: this.vault.has('gemini'), live: !!b.checked && !b.error, checked: b.checked, sent: b.sent, error: b.error, bad: b.bad, others: b.others, elsewhere: b.elsewhere || [], shares: Object.entries(SHARES).map(([id, [label, about]]) => ({ id, label, about, on: b.shares[id] !== false })), log: b.log.slice(-100), voice: b.voice, voices: VOICES.map(([id, about]) => ({ id, about })) }; }

  // ---- Sendblue ----
  async blue(what, { method = 'GET', body, keys = this.secret() } = {}) {
    let r, d; try { r = await this.fetcher(`${this.base.sendblue}/api/${what}`, { method, redirect: 'error', signal: AbortSignal.timeout(20000), headers: { 'sb-api-key-id': keys.sbId, 'sb-api-secret-key': keys.sbSecret, ...(body ? { 'Content-Type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) }); d = await r.json().catch(() => ({})); } catch { throw new Error('Sendblue could not be reached.'); }
    if (!r.ok || ['ERROR', 'DECLINED'].includes(d.status)) throw new Error(r.status === 401 || r.status === 403 ? 'Sendblue did not accept the keys. Copy both again from its dashboard.' : 'Sendblue said: ' + clip(String(d.error_reason || d.error_message || d.message || r.status), 200)); return d;
  }
  // Where Sendblue already passes incoming texts on to.
  async hooks(keys) { const d = await this.blue('account/webhooks', { keys }), l = d.webhooks?.receive || d.data?.receive || d.receive || []; return [].concat(l).map(x => typeof x === 'string' ? x : x?.url).filter(Boolean); }

  // ---- setting up ----
  // The Cloudflare token is used here once and never kept. Left empty, the Sendblue keys stay the ones from before. With nothing of Sendblue
  // at all, only the video calls are set up.
  async setup({ token, id = '', secret = '', line = '', owner = '' }) {
    const old = this.secret(), keys = { sbId: id.trim() || old?.sbId, sbSecret: secret.trim() || old?.sbSecret }, texting = !!(keys.sbId || keys.sbSecret || line.trim() || owner.trim()); if (texting && (!keys.sbId || !keys.sbSecret)) throw new Error('Paste both Sendblue keys. For video calls without texting, leave everything about Sendblue empty.'); const mine = texting ? number(owner, 'Your own number') : '', its = texting ? number(line, 'The Sendblue number') : ''; if (texting && mine === its) throw new Error('Your own number and the Sendblue number cannot be the same.');
    if (!this.vault.has('gemini')) throw new Error('High John answers with Gemini. Add your Gemini key in Systems, AI first.'); const had = texting ? await this.hooks(keys) : [];
    const name = old?.name || 'golem-john-' + crypto.randomBytes(5).toString('hex'), pc = crypto.randomBytes(32).toString('base64url'), hook = crypto.randomBytes(32).toString('base64url'), hide = (n, text) => ({ type: 'secret_text', name: n, text });
    const url = await upload(token, { name, first: !old, code: helper(), room: 'John', bindings: [{ type: 'plain_text', name: 'MODEL', text: MODEL }, { type: 'plain_text', name: 'LIVE', text: LIVE }, { type: 'plain_text', name: 'SENDBLUE', text: this.base.sendblue }, { type: 'plain_text', name: 'GEMINI', text: this.base.gemini }, hide('PC', crypto.createHash('sha256').update(pc).digest('hex')), hide('AI_KEY', this.vault.get('gemini')), ...(texting ? [hide('HOOK', hook), hide('OWNER', mine), hide('LINE', its), hide('SB_ID', keys.sbId), hide('SB_SECRET', keys.sbSecret)] : [])] }, this.fetcher);
    this.vault.set(SECRET, JSON.stringify({ name, url, token: pc, line: its, owner: mine, ...(texting ? keys : {}) }), { label: 'Texting with High John' }); const to = url + '/text';
    if (texting && had.includes(to)) await this.blue('account/webhooks', { method: 'DELETE', body: { webhooks: [to], type: 'receive' } }); if (texting) await this.blue('account/webhooks', { method: 'POST', body: { webhooks: [{ url: to, secret: hook }], type: 'receive' } });
    this.audit.add({ actor: 'owner', action: texting ? 'Texting and video calls with High John set up' : 'Video calls with High John set up' }); this.save({ error: '', bad: '', sent: '', stamp: '', memo: '', elsewhere: hosts(had.filter(x => x !== to)) });
    for (let i = 0; i < 12; i++) { if (await this.sync().catch(() => false)) { if (this.memo?.()) await this.sync().catch(() => {}); break; } await this.wait(5000); } return this.describe(); // a new address at Cloudflare can take a minute
  }
  // Everything that Golem put online goes away again: the worker with its copy, and the way from Sendblue to it.
  async remove(token) {
    const s = this.secret(); if (!s) return this.describe(); await undeploy(token, s.name, this.fetcher).catch(e => { if (e.status !== 404) throw e; }); let left = ''; if (s.sbId) try { await this.blue('account/webhooks', { method: 'DELETE', body: { webhooks: [s.url + '/text'], type: 'receive' } }); } catch (e) { left = e.message; }
    this.vault.delete(SECRET); this.save({ got: 0, checked: '', sent: '', stamp: '', memo: '', error: '', bad: '', elsewhere: [], others: { n: 0 }, live: null, helper: 0 }); this.audit.add({ actor: 'owner', action: 'Texting with High John removed' }); if (left) throw new Error(`High John is offline now. Sendblue still has the old address: ${left} You can remove it in Sendblue's dashboard.`); return this.describe();
  }
  share(id, on) { if (!Object.hasOwn(SHARES, id)) throw new Error('There is no such choice.'); this.save({ shares: { ...this.book().shares, [id]: on }, stamp: '' }); this.audit.add({ actor: 'owner', action: 'What High John knows by text changed', target: SHARES[id][0], detail: on ? 'On' : 'Off' }); }

  // ---- how Tutor bot sounds ----
  setVoice(name) { if (!VOICES.some(v => v[0] === name)) throw new Error('There is no such voice.'); this.save({ voice: name, stamp: '' }); this.audit.add({ actor: 'owner', action: 'Voice of Tutor bot chosen', target: name }); }
  // A few seconds of a voice, in English and French. Gemini says it once; after that it is played from this PC.
  async sample(name) {
    const kept = this.store.get('voice-' + name.toLowerCase()); if (kept) return kept; const key = this.vault.get('gemini'); if (!key) throw new Error('Add your Gemini key in Systems, AI first.');
    let r, d; try { r = await this.fetcher(`${this.base.gemini}/interactions`, { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(40000), headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify({ model: SPEECH, input: [{ type: 'user_input', content: [{ type: 'text', text: SAMPLE }] }], response_format: { type: 'audio' }, generation_config: { speech_config: [{ voice: name }] } }) }); d = await r.json().catch(() => ({})); } catch { throw new Error('Gemini could not be reached.'); }
    if (!r.ok) throw new Error(r.status === 429 ? 'Gemini has reached its limit for voices for now. Try again later.' : 'Gemini could not say this sample: ' + clip(String(d.error?.message || r.status).split(key).join('[key]'), 160)); const wav = (d.steps || d.outputs || []).flatMap(x => x.content || [x]).filter(c => c.type === 'audio' && typeof c.data === 'string').at(-1)?.data || '';
    if (!wav.startsWith('UklGR') || wav.length > 3_000_000) throw new Error('Gemini sent no sound.'); this.store.set('voice-' + name.toLowerCase(), wav); return wav;
  }

  // ---- what High John knows while the PC is off ----
  plans() {
    const { shares } = this.book(), now = this.now(), today = localDate(now), end = localDate(addDays(now, 14)), week = localDate(addDays(now, 7)), out = [], add = (title, rows) => out.push(`${title}:\n${rows.length ? rows.map(r => '- ' + clip(r.filter(Boolean).join(', ').replace(/\s+/g, ' '), 300)).join('\n') : '- Nothing'}`), from = localDate(addDays(now, -7)), how = a => ({ in: 'turned in', graded: 'turned in and graded', excused: 'excused', said: 'ticked off by the owner, but Canvas does not say that it is turned in' })[a.turned?.state] || (a.done ? 'done' : a.turned?.by === 'Canvas' ? 'Canvas shows nothing turned in' : 'not ticked off') + (a.late ? ', past due' : '');
    if (shares.school !== false) add('Schoolwork', this.school().assignments().filter(a => a.due && a.due.slice(0, 10) >= from && a.due.slice(0, 10) <= end).sort((a, b) => a.due.localeCompare(b.due)).slice(0, 60).map(a => [a.title, a.course, 'due ' + a.due.replace('T23:59', '').replace('T', ' '), how(a)]));
    if (shares.calendar !== false) add('Calendar', (this.calendar()?.saved().events || []).filter(e => e.day >= today && e.day <= week).sort((a, b) => (a.day + (a.time || '')).localeCompare(b.day + (b.time || ''))).slice(0, 80).map(e => [e.title, e.day, e.allDay || !e.time ? 'all day' : e.time + (e.end ? ' to ' + e.end : ''), e.place]));
    if (shares.tasks !== false) add('Planner', openTasks(this.records, 14, now).slice(0, 60).map(t => [t.title, t.date, t.time, t.overdue && 'overdue'])); return scrub(out.join('\n\n')).slice(0, 50000);
  }
  // Sends what changed and fetches what was said. True when the worker answered.
  sync() { return this.busy ||= this.talk().finally(() => { this.busy = null; }); }
  async talk() {
    const s = this.secret(); if (!s || this.permissions.settings().paused) return false; // Memory goes only to a helper that knows what to do with it, and only while its switch is on. null takes it away again.
    const b = this.book(), memo = b.helper >= 4 ? this.memo?.() || null : null, print = memo ? crypto.createHash('sha256').update(JSON.stringify(memo)).digest('hex') : '', change = b.helper >= 4 && print !== (b.memo || ''), text = this.plans(), name = this.prefs.get().nick || '', tz = Intl.DateTimeFormat().resolvedOptions().timeZone, stamp = crypto.createHash('sha256').update(JSON.stringify([text, name, tz, b.voice, !!memo])).digest('hex'), fresh = stamp !== b.stamp || +this.now() - Date.parse(b.sent || 0) > FRESH;
    let d; const ask = body => this.pc(s, body);
    try { d = await ask({ got: b.got, ...(fresh ? { state: { text, name, tz, voice: b.voice, memory: !!memo } } : {}), ...(change ? { memo } : {}) }); } catch (e) { if (this.on) this.save({ error: e.message }); throw e; } if (!this.on) return false;
    this.calls?.merge(d.live?.calls || [], d.log.filter(m => m.call).map(m => ({ t: new Date(m.t).toISOString(), who: m.who, call: m.call, cid: m.cid, text: clip(String(m.text || ''), 6000) })));
    const log = [...b.log, ...d.log.map(m => ({ t: new Date(m.t).toISOString(), who: ['owner', 'tutor'].includes(m.who) ? m.who : 'john', ...(['john', 'tutor'].includes(m.call) ? { call: m.call } : {}), text: clip(String(m.text || ''), 6000), ...(m.failed ? { failed: clip(String(m.failed), 200) } : {}) }))].sort((x, y) => x.t.localeCompare(y.t)).slice(-KEEP); this.save({ log, got: d.log.at(-1)?.n ?? b.got, checked: nowIso(), error: '', bad: d.bad || '', others: d.others || { n: 0 }, live: d.live || null, helper: Number(d.version) || 1, ...(fresh ? { sent: nowIso(), stamp } : {}), ...(change ? { memo: print } : {}) });
    // What the owner wanted saved. It came by text or in a call, so it is offered here with a button and nothing is added by itself.
    // Facts about the owner wait for the same review as in a chat.
    const facts = (d.saved || []).filter(x => x.fact); if (this.learn) for (const x of facts) this.learn(clip(x.title, 300)); if (this.learn && !facts.length) for (const m of d.log) if (m.who === 'owner') for (const note of noticeFacts(m.text)) this.learn(note);
    for (const x of (d.saved || []).filter(x => !x.fact)) this.notices.add({ key: 'john-' + x.id, title: 'You asked High John: ' + clip(x.title, 120), body: [x.date, x.time].filter(Boolean).join(' at ') || 'You asked High John to keep this.', open: 'planner', source: 'High John', why: 'You asked for it by text or on a call', proposal: { action: 'add_task', input: { title: clip(x.title, 200), date: /^\d{4}-\d\d-\d\d$/.test(x.date) && !isNaN(new Date(x.date)) ? x.date : localDate(this.now()), ...(/^([01]\d|2[0-3]):[0-5]\d$/.test(x.time) ? { time: x.time, remind: 'at time' } : {}) }, label: 'Add to planner' } });
    if (d.saved?.length) { this.store.flush?.(); await ask({ got: this.book().got, done: d.saved.map(x => x.id) }).catch(() => {}); } return true;
  }

  async pc(s, body) { let r; try { r = await this.fetcher(s.url + '/pc', { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(20000), headers: { Authorization: 'Bearer ' + s.token, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); } catch { throw new Error('High John\'s helper online could not be reached.'); } if (!r.ok) throw new Error(r.status === 403 ? 'High John\'s helper online does not know this PC. Set it up again.' : 'High John\'s helper online does not answer right now.'); return r.json(); }

  // ---- video calls ----
  // A link that works once, for ten minutes. It is never written down.
  async callLink(who) {
    const s = this.secret(); if (!s) throw new Error('Set up video calls first, in Systems, Texting and calls.'); if (this.permissions.settings().paused) throw new Error('Golem is paused.'); await this.sync().catch(() => {}); // so High John knows the newest plans
    const d = await this.pc(s, { got: Number.MAX_SAFE_INTEGER, link: true }); if (!/^[\w-]{43}$/.test(d.live?.code || '')) throw new Error('Set it up again first, in Systems, Texting and calls. The helper online is from an older Golem and cannot do calls yet.'); this.audit.add({ actor: 'owner', action: 'Link for a video call made', target: who === 'tutor' ? 'Tutor bot' : 'High John' }); return `${s.url}/live#${d.live.code}.${who === 'tutor' ? 'tutor' : 'john'}`;
  }
  async forget(id) { const s = this.secret(); if (!s) return this.describe(); const d = await this.pc(s, { got: Number.MAX_SAFE_INTEGER, forget: id }); this.save({ live: d.live || null }); this.audit.add({ actor: 'owner', action: 'Device signed out of video calls' }); return this.describe(); }

  // ---- High John writes first ----
  // Straight from this PC, only to the owner's own phone.
  async text(words, { tainted = false } = {}) {
    const s = this.secret(); if (!s?.sbId) throw new Error('Texting is not set up yet. The owner does that in Systems, Texting and calls.'); if (this.permissions.settings().paused) throw new Error('Golem is paused.'); const day = localDate(this.now()), b = this.book(), n = b.day === day ? b.texts || 0 : 0; if (n >= MOST) throw new Error('Golem sent enough texts today. Say it in Golem instead.');
    let t = scrub(String(words)).trim().slice(0, 1500); if (tainted) t = 'This has text from outside Golem in it, so its links are taken out.\n' + t.replace(/\b(?:https?:\/\/|www\.)\S+/gi, '[link]');
    await this.blue('send-message', { method: 'POST', body: { number: s.owner, from_number: s.line, content: t } }); this.save({ day, texts: n + 1, log: [...this.book().log, { t: nowIso(), who: 'john', text: t, id: newId('tx') }].slice(-KEEP) }); this.audit.add({ actor: 'golem', action: 'Text sent to you', target: clip(t, 80), who: 'golem' });
  }
}
module.exports = { Texts, SHARES, VOICES, number, helper, dollars };
