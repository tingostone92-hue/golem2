'use strict';
// Progress report bot: how far along each assignment is, how far it should be by when, and what is still missing right before it is due.
// It knows three things: what the owner said, how long the linked Google Doc is, and what GradeBot last found. The rest it asks.
// Reading a linked Doc uses no AI. GradeBot looks at it by itself only when the owner switched that on for this assignment.
const { clip, localDate, localTime, addDays, nice } = require('../core/util.cjs'), { words, wants } = require('./grader.cjs');
const BOOK = 'progress', MIN = 6e4, HOUR = 36e5, DAY = 24 * HOUR, MOST = 8, DONE = ['in', 'graded', 'excused'];
const HOW = { 0: 'not started', 25: 'started', 50: 'about half done', 75: 'almost done', 100: 'finished' }, how = n => HOW[Math.max(0, Math.min(100, Math.round(n / 25) * 25))];
const localStamp = d => `${localDate(d)}T${localTime(d)}`, clock = t => new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }), list = l => l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' and ' + l.at(-1);
const DOC = /^https:\/\/docs\.google\.com\/document\/(?:u\/\d+\/)?d\/([\w-]{20,120})(?:[/?#]|$)/;
class Progress {
  // read: the text of a Google Doc. check: GradeBot. rubric, state: what is kept about the assignment. All of them are given from outside.
  constructor({ store, audit, read, check, rubric, state, now = () => new Date() }) { Object.assign(this, { store, audit, read, check, rubric, state, now }); this.listeners = new Set(); }
  all() { return this.store.get(BOOK, {}); }
  get(id) { return { far: null, targets: [], doc: null, auto: false, last: null, ...this.all()[id] }; }
  put(id, patch) { this.store.update(BOOK, {}, b => { b[id] = { ...this.get(id), ...patch, t: this.now().toISOString() }; const ids = Object.keys(b); if (ids.length > 300) for (const old of ids.sort((x, y) => b[x].t.localeCompare(b[y].t)).slice(0, ids.length - 300)) delete b[old]; }); for (const fn of this.listeners) fn(id); return this.get(id); }
  say(id, n) { return this.put(id, { far: { n: Math.max(0, Math.min(100, Math.round(n))), at: this.now().toISOString() } }); }
  plan(id, targets) { const seen = new Set(); return this.put(id, { targets: targets.filter(t => t.n > 0 && Number.isFinite(Date.parse(t.at)) && !seen.has(t.n) && seen.add(t.n)).map(t => ({ at: new Date(t.at).toISOString(), n: t.n })).sort((a, b) => a.at.localeCompare(b.at)).slice(0, MOST) }); }
  link(id, url, title = '') { if (!url) return this.put(id, { doc: null, auto: false }); const m = DOC.exec(url.trim()); if (!m) throw new Error('That is not the address of a Google Doc. Copy it from the browser while the document is open.'); return this.put(id, { doc: { id: m[1], title: clip(title, 120) } }); }
  // Targets spread out between now and the due time, at five in the afternoon. Work due soon gets fewer.
  suggest(due) {
    const now = +this.now(), end = +new Date(due), days = Math.round((new Date(localDate(new Date(end)) + 'T00:00') - new Date(localDate(new Date(now)) + 'T00:00')) / DAY); if (!(end > now) || days < 1) return [];
    const at = d => localStamp(new Date(new Date(localDate(addDays(new Date(now), d)) + 'T17:00'))), rows = days < 3 ? [[Math.max(0, days - 1), 50]] : [[Math.round(days / 4), 25], [Math.round(days / 2), 50], [Math.max(1, days - 1), 100]]; if (days < 3 && days > 1) rows.push([days - 1, 100]);
    const by = new Map(); for (const [d, n] of rows) if (+new Date(at(d)) > now + HOUR && +new Date(at(d)) < end) by.set(d, { at: at(d), n }); return [...by.values()];
  }
  when(t) { const d = localDate(new Date(t)), today = localDate(this.now()); return d === today ? `today at ${clock(t)}` : d === localDate(addDays(this.now(), -1)) ? 'yesterday' : 'on ' + nice(d); }
  // What can be found out about this one now: { stage: 'ready' | 'open' | 'part' | 'done' | '', say, parts, words }
  async look(id, { signal } = {}) {
    const r = this.get(id), rub = this.rubric(id), least = rub ? wants(rub).find(w => w.what === 'words')?.min : 0; let text = '', out = null, trouble = '', n = 0;
    if (r.doc) try { const d = await this.read(r.doc.id, signal); text = d.text; if (d.title && d.title !== r.doc.title) this.put(id, { doc: { ...r.doc, title: clip(d.title, 120) } }); } catch (e) { if (signal?.aborted) throw e; trouble = clip(e.message, 160); }
    if (r.doc && !trouble) { n = words(text); if (n < 3) out = { stage: 'part', say: 'Your Google Doc is still empty.' }; else if (least && n < least) out = { stage: 'part', say: `Your Google Doc has ${n.toLocaleString('en-US')} of at least ${least.toLocaleString('en-US')} words.` }; else if (r.auto && rub) try { await this.check(id, { text, from: r.doc.title || 'Google Doc', signal }); } catch (e) { if (signal?.aborted) throw e; trouble = clip(e.message, 160); } }
    if (!out) {
      const s = this.state(id), f = r.far, later = f && (!s.state || f.at > s.at);
      if (later && f.n < 100) out = { stage: 'part', say: `You said ${this.when(f.at)} that it is ${how(f.n)}.` };
      else if (s.state === 'open') out = { stage: 'open', parts: s.open, say: `GradeBot looked ${this.when(s.at)} and still misses: ${list(s.open.slice(0, 4))}${s.open.length > 4 ? ' and more' : ''}.` };
      else if (s.state === 'ready' && !s.old) out = { stage: 'ready', say: `GradeBot looked ${this.when(s.at)} and found every part${s.unsure.length ? ' it could see. It could not tell about: ' + list(s.unsure.slice(0, 3)) : ''}.` };
      else if (f?.n === 100) out = { stage: 'done', say: `You said ${this.when(f.at)} that it is finished.${rub && !s.state ? ' GradeBot has not checked it yet.' : ''}` };
      else out = { stage: '', say: n ? `Your Google Doc has ${n.toLocaleString('en-US')} words.` : '' };
    }
    if (trouble && !out.say) out.say = `I could not look at your work: ${trouble}`; const done = { parts: [], words: n, least: least || 0, ...out }; this.put(id, { last: { at: this.now().toISOString(), stage: done.stage, say: done.say } }); return done;
  }
}

function install({ core, on, s }) {
  const { store, audit, school, mind, proactive: pro } = core, now = () => core.now(), key = a => a.same || a.id, ID = s.str({ min: 1, max: 400, pattern: /^[^\n\r]+$/ });
  const progress = core.progress = new Progress({ store, audit, now, rubric: id => { const r = core.rubrics.get(id); return r && (r.criteria.length || r.instructions) ? r : null; }, state: id => core.grader.state(id), check: (id, v) => core.checkWork(id, v), read: async (doc, signal) => {
    const g = core.google, a = g.find('files.read'); if (!a) throw new Error('Golem cannot read Google Docs yet. Open Plugins, connect Google Docs and tick Read files.');
    const about = await g.api(a.id, 'drive', '/files/' + encodeURIComponent(doc), { query: { fields: 'name,mimeType', supportsAllDrives: true }, signal }); if (about.mimeType !== 'application/vnd.google-apps.document') throw new Error('That file is not a Google Doc.');
    return { title: about.name, text: clip(await g.api(a.id, 'drive', `/files/${encodeURIComponent(doc)}/export`, { query: { mimeType: 'text/plain' }, text: true, signal }), 200000).replace(/^\uFEFF/, '').trim() };
  } });
  const find = id => school.assignments().find(a => a.id === id || key(a) === id), open = () => { const have = new Set(); return school.assignments().filter(a => !a.done && !DONE.includes(a.turned.state) && !have.has(key(a)) && have.add(key(a))); };
  const day = t => { const d = localDate(new Date(t)), n = now(); return d === localDate(n) ? 'today' : d === localDate(addDays(n, 1)) ? 'tomorrow' : nice(d); }, label = n => n >= 100 ? 'finished' : HOW[n] || `${n}% done`;
  // A target that has come: it is quiet when the work is there, and asks once when it is not. A target that was missed by a day is let go.
  pro.add({ id: 'progress', title: 'Progress check', about: 'Asks how far along you are at the times you set for an assignment. It reads a Google Doc only when you linked it there, and says nothing when you are on track.', scope: 'golem', data: 'Your School list, your targets, and Google Docs that you linked to an assignment', every: 15, async run({ signal }) {
    const t = +now(), due = []; for (const a of open()) { const r = progress.get(key(a)), D = Date.parse(a.due), x = r.targets.filter(x => Date.parse(x.at) <= t && t - Date.parse(x.at) < DAY && (!D || t < D - 90 * MIN)).at(-1); if (x && !((r.far?.n || 0) >= x.n) && !store.get('mind-seen', {})[tag(a, x)]) due.push({ a, x, r }); }
    if (!due.length || mind.asleep() || mind.quiet()) return { note: 'On track, or nothing to check yet' }; const items = [];
    for (const { a, x, r } of due) { const v = r.doc ? await progress.look(key(a), { signal }) : null; if (signal?.aborted) return { note: 'Stopped' }; if (v && (v.stage === 'ready' || (v.least && v.words >= v.least * x.n / 100))) { mind.remember(tag(a, x)); continue; } items.push({ key: tag(a, x), kind: 'due', due: Date.parse(a.due) || null, title: `${clip(a.title, 90)} should be ${label(x.n)} by now`, body: [[a.course, a.due && 'due ' + day(a.due)].filter(Boolean).join(', ') + '.', v?.say || (r.far && r.far.n ? `You said ${progress.when(r.far.at)} that it is ${label(r.far.n)}.` : ''), 'Are you there?'].filter(Boolean).join(' '), why: 'You set this target', open: 'school/' + encodeURIComponent(key(a)), source: 'Progress report bot', who: 'progress-report-bot', actions: ['on_track', 'behind'], ref: { work: key(a), title: a.title, target: x.n } }); }
    const found = mind.tell(items); return { found, note: found ? `Asked about ${found}` : 'On track' };
  } });
  const tag = (a, x) => `progress-${key(a).slice(0, 180)}-${x.at}-${x.n}`;
  progress.answer = (n, act) => {
    const id = n.ref.work, a = find(id); for (const x of core.notices.list()) if (x.ref?.work === id && x.ref.target && !x.read) core.notices.read(x.id); mind.react(n, 'acted'); if (!a) return { note: 'That assignment is not on the list any more.' };
    if (act === 'on_track') { progress.say(id, n.ref.target); return { note: n.ref.target >= 100 ? 'Well done. GradeBot can check it on its page.' : 'Nice, you are on track.' }; }
    const next = progress.get(id).targets.find(x => Date.parse(x.at) > +now()); return { note: next ? `All right. Next: ${label(next.n)} by ${day(next.at)} at ${clock(next.at)}.` : a.due ? `All right. It is due ${day(a.due)}${/T/.test(a.due) ? ' at ' + clock(a.due) : ''}.` : 'All right.' };
  };
  const one = id => { const a = find(id); return a ? key(a) : id; }, N = s.num({ min: 0, max: 100 }), when = s.str({ max: 40, pattern: /^\d{4}-\d\d-\d\dT\d\d:\d\d/ });
  on('work:far', s.obj({ id: ID, n: N }), ({ id, n }) => { progress.say(one(id), n); return core.workView(id); });
  on('work:plan', s.obj({ id: ID, targets: s.arr(s.obj({ at: when, n: N }), { max: MOST }) }), ({ id, targets }) => { progress.plan(one(id), targets); return core.workView(id); });
  on('work:doc', s.obj({ id: ID, url: s.str({ max: 600 }) }), async ({ id, url }) => { const k = one(id), was = progress.get(k); progress.link(k, url); if (url) try { const d = await progress.read(progress.get(k).doc.id); progress.link(k, url, d.title); } catch (e) { progress.put(k, { doc: was.doc }); throw e; } return core.workView(id); });
  on('work:auto', s.obj({ id: ID, on: s.bool() }), ({ id, on: yes }) => { progress.put(one(id), { auto: yes }); return core.workView(id); });
  on('work:read-doc', s.obj({ id: ID }), async ({ id }) => { const r = progress.get(one(id)); if (!r.doc) throw new Error('Link the document first.'); return progress.read(r.doc.id); });

  // For the agents: "I'm half done with my essay", "the draft has to be finished on Thursday", "how are my assignments going?"
  const named = q => { const x = core.namedWork(q).find(x => find(x.id)); if (!x) throw new Error('There is no assignment with that name on the list.'); return find(x.id); }, spell = r => r.targets.map(x => ({ by: localStamp(new Date(x.at)), should_be: label(x.n) }));
  core.actions.add({ id: 'look_at_progress', title: 'Look at progress', about: 'How far along the open assignments are: what the owner said, the targets, what GradeBot last found, and the length of a linked Google Doc from the last look. Say plainly when nothing is known, and ask the owner then.', scope: 'golem', level: 1, untrusted: true, input: s.obj({ assignment: s.str({ max: 200, optional: true, description: 'Leave it out for all open ones' }) }), summary: i => i.assignment || 'All open assignments', run: ({ assignment }) => {
    const rows = assignment ? [named(assignment)] : open().slice(0, 20); return { note: rows.length === 1 ? rows[0].title : `${rows.length} open assignments`, open: 'school', found: rows.map(a => { const r = progress.get(key(a)), g = core.grader.state(key(a)); return { title: a.title, course: a.course, due: a.due, turned_in: DONE.includes(a.turned.state) ? 'yes' : a.turned.state === 'said' ? 'the owner says so' : 'no', progress: r.far ? `${label(r.far.n)}, the owner said ${progress.when(r.far.at)}` : 'not known', targets: spell(r), ...(r.last?.say ? { last_look: r.last.say } : {}), ...(g.state ? { gradebot: g.state === 'ready' ? 'every part it could see is there' : 'not yet: ' + g.open.join(', ') } : {}) }; }) };
  } }).add({ id: 'set_progress', title: 'Note progress', about: 'Write down how far along the owner says an assignment is, or how far it should be by when. percent: 0 not started, 25 started, 50 half, 75 almost, 100 finished. targets replaces all targets of this assignment. Only what the owner said, never a guess.', scope: 'golem', level: 3, input: s.obj({ assignment: s.str({ min: 2, max: 200 }), percent: s.num({ min: 0, max: 100, optional: true }), targets: s.arr(s.obj({ by: s.str({ max: 16, pattern: /^\d{4}-\d\d-\d\d(T\d\d:\d\d)?$/, description: 'YYYY-MM-DD, or with THH:MM' }), percent: N }), { max: MOST, optional: true }) }), summary: i => [i.assignment, i.percent !== undefined && label(i.percent), i.targets && `${i.targets.length} targets`].filter(Boolean).join(', '), run: i => {
    const a = named(i.assignment), k = key(a); if (i.percent === undefined && !i.targets) throw new Error('Say how far along it is, or by when it should be.'); if (i.targets) progress.plan(k, i.targets.map(x => ({ at: x.by.length > 10 ? x.by : x.by + 'T17:00', n: x.percent }))); if (i.percent !== undefined) progress.say(k, i.percent);
    const r = progress.get(k); return { note: `${a.title}: ${[i.percent !== undefined && label(i.percent), i.targets && (r.targets.length ? r.targets.map(x => `${label(x.n)} by ${day(x.at)}`).join(', ') : 'no targets')].filter(Boolean).join('. ')}`, open: 'school/' + encodeURIComponent(k) };
  } });
  return progress;
}
module.exports = { Progress, install, how, DOC };
