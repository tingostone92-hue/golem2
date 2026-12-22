{
/* ---------- helpers ---------- */
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const safeUrl = u => /^https:\/\//i.test(String(u || '')) ? String(u) : '';
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
const pad = n => String(n).padStart(2, '0');
const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const parseYmd = s => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, (m || 1) - 1, d || 1); };
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const today = () => ymd(new Date());
const daysUntil = s => Math.round((parseYmd(s) - parseYmd(today())) / 864e5);
const fmtDate = s => s ? parseYmd(s).toLocaleDateString(undefined, {weekday: 'short', day: 'numeric', month: 'short'}) : '';
const fmtTime = d => d.toLocaleTimeString(undefined, {hour: 'numeric', minute: '2-digit'});
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const toast = m => { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('on'), 2600); };
const KINDS = ['wallball', 'faceoff', 'shooting', 'gym', 'practice', 'game', 'other'];
const KL = {wallball: 'Wall ball', faceoff: 'Faceoffs', shooting: 'Shooting', gym: 'Gym', practice: 'Practice', game: 'Game', other: 'Other'};
const DTN = {1: 'Practice day', 2: 'Picked up early · home training', 3: 'Bus day', W: 'Weekend', O: 'Day off school · planner mode'};

/* ---------- state ---------- */
const DEFAULTS = () => ({
  settings: {nick: 'Big bro', canvas: '', ball: 'white', skin: 'navy', accent: 'sunset', sunset: 1, sass: '2', weekmap: {}, override: {}, cals: []},
  plans: {types: {
    1: [['After school', 'Team practice', 'practice'], ['Evening', 'Wall ball · 100 reps', 'wallball']],
    2: [['After pickup', 'Faceoffs at home · 50 clamps', 'faceoff'], ['After pickup', 'Wall ball · 200 reps', 'wallball']],
    3: [['After the bus', 'Wall ball · 150 reps', 'wallball'], ['Evening', 'Gym · Emerald City Athletics', 'gym']],
    W: [['Morning', 'Shooting · 100 shots', 'shooting']],
    O: [['9:30 AM', 'Get ahead on schoolwork · 60 min', 'other'], ['11:00 AM', 'Shooting · 150 shots', 'shooting'], ['12:30 PM', 'Wall ball · 200 reps', 'wallball'], ['2:30 PM', 'Gym · Emerald City Athletics', 'gym'], ['4:30 PM', 'Faceoffs · 50 clamps', 'faceoff']]},
    days: {4: [['6:00 PM', 'Faceoff Factory · 6:00–7:30', 'faceoff']], 5: [['After school', 'Shooting at Genesee Playfield · 150 shots', 'shooting']]}},
  logs: [],
  tourn: [], assign: [],
  plan: [],
  colleges: [],
  highs: [], awards: [], bsess: [], bgames: [],
  wbaTasks: [], wbaChap: [],
  wbaIdeas: [], wbaPlay: [],
  vibes: [
    {id: 'v1', name: 'Pre-game hype', c1: '#3a1c4a', c2: '#14233f', links: [['Don Toliver', 'https://music.apple.com/us/search?term=Don%20Toliver'], ['Drake', 'https://music.apple.com/us/search?term=Drake']]},
    {id: 'v2', name: 'Wall ball grind', c1: '#1c3a52', c2: '#0e1830', links: [['Workout playlists', 'https://music.apple.com/us/search?term=workout%20hip%20hop']]},
    {id: 'v3', name: 'Homework focus', c1: '#163a36', c2: '#0e1830', links: [['Lo-fi', 'https://music.apple.com/us/search?term=lofi%20beats']]},
    {id: 'v4', name: 'Baking session', c1: '#4a2c1c', c2: '#14233f', links: [['R&B chill', 'https://music.apple.com/us/search?term=chill%20r%26b']]},
    {id: 'v5', name: 'Late night drive', c1: '#1c1f4a', c2: '#0b1424', links: [['Don Toliver', 'https://music.apple.com/us/search?term=Don%20Toliver'], ['Night drive', 'https://music.apple.com/us/search?term=night%20drive']]}],
  recipes: [], cars: [], chats: [], pastGrades: [], foodMeal: [], foodSnack: [], foodDessert: [], syslog: [], study: [], actions: [], krillion: [], krillQs: [], compMem: [], compLessons: [], remind: {}
});
const KEYS = Object.keys(DEFAULTS());
let S = DEFAULTS();
let fresh = true, storeMode = 'starting', cal = {state: 'off', events: [], at: null, err: ''};

/* ---------- storage: the encrypted store in the main process ---------- */
const LS = 'golem.v1';
const lsGet = () => { try { return JSON.parse(golemStorage.getItem(LS) || 'null'); } catch (e) { return null; } };
const lsSet = keys => { const part = {}; for (const k of keys && keys.length ? keys : KEYS) part[k] = S[k]; golemShell.saveKeys(part); }; // only the changed lists go to the main process
function merge(src) { const d = DEFAULTS(); for (const k of KEYS) if (src && src[k] !== undefined) d[k] = src[k]; d.settings = Object.assign(DEFAULTS().settings, d.settings || {}); return d; }
function save(...keys) {
  if (fresh) { fresh = false; keys = KEYS; }
  lsSet(keys); render();
}
let sysExt = [];
// Read-only school data that the main process collects (Canvas feed, dates, grades from emails).
const extDoc = async name => { const all = JSON.parse(golemStorage.getItem('golem.ext.v1') || '{}'); return {exists: !!all[name], data: () => ({v: JSON.stringify(all[name])})}; };
async function loadExt() {
    try { const d = await extDoc('syslogExt'); if (d.exists) { const v = JSON.parse(d.data().v); sysExt = (Array.isArray(v.entries) ? v.entries : []).filter(x => x && typeof x === 'object' && x.t).map(x => ({t: String(x.t), account: String(x.account || ''), action: String(x.action || ''), by: String(x.by || ''), detail: String(x.detail || ''), n: +x.n || 1})); } } catch (e) {}
    try { const d = await extDoc('canvasAPlan'); if (d.exists) { const v = JSON.parse(d.data().v), strs = x => Array.isArray(x) ? x.filter(y => y != null).map(String) : [];
      aplan = {classes: (Array.isArray(v.classes) ? v.classes : []).filter(c => c && typeof c === 'object' && c.course).map(c => ({id: String(c.id || ''), course: String(c.course), weights: c.weights == null ? '' : String(c.weights), focus: strs(c.focus), fix: strs(c.fix)})), at: v.at && !isNaN(new Date(v.at)) ? new Date(v.at) : null}; } } catch (e) {}
    try { const arr = x => Array.isArray(x) ? x.filter(i => i && typeof i === 'object') : [], str = x => x == null ? '' : String(x), num = x => typeof x === 'number' ? x : null, byC = {}; let at = null;
      for (const n of [1, 2, 3]) { const d = await extDoc('canvasRubrics' + n); if (!d.exists) continue; const v = JSON.parse(d.data().v); if (v.at && !isNaN(new Date(v.at)) && (!at || new Date(v.at) > at)) at = new Date(v.at);
        arr(v.classes).forEach(c => { const k = str(c.course || c.id); if (!k) return; const o = byC[k] = byC[k] || {course: k, weighted: false, groups: [], rubrics: []};
          if (c.weighted) o.weighted = true; if (arr(c.groups).length) o.groups = arr(c.groups).map(g => ({name: str(g.name), weight: num(g.weight)}));
          arr(c.rubrics).forEach(r => o.rubrics.push({title: str(r.title), points: num(r.points), usedBy: Array.isArray(r.usedBy) ? r.usedBy.map(str) : [], criteria: arr(r.criteria).map(cr => ({name: str(cr.name), pts: num(cr.pts), desc: str(cr.desc), ratings: arr(cr.ratings).map(t => ({name: str(t.name), pts: num(t.pts), desc: str(t.desc)}))}))})); }); }
      rubrics = {classes: Object.values(byC).sort((a, b) => a.course.localeCompare(b.course)), at}; } catch (e) {}
    try { const gs = await extDoc('canvasGrades'); if (gs.exists) { const v = JSON.parse(gs.data().v), arr = x => Array.isArray(x) ? x.filter(i => i && typeof i === 'object') : [];
      grades = {classes: arr(v.classes).map(c => ({id: String(c.id || ''), name: String(c.name || ''), score: typeof c.score === 'number' ? c.score : null, grade: c.grade == null ? '' : String(c.grade)})),
        recent: arr(v.recent).filter(r => typeof r.title === 'string').map(r => ({id: String(r.id || ''), title: r.title, course: String(r.course || ''), score: typeof r.score === 'number' ? r.score : null, points: typeof r.points === 'number' ? r.points : null, grade: r.grade == null ? '' : String(r.grade), gradedAt: r.gradedAt && !isNaN(new Date(r.gradedAt)) ? new Date(r.gradedAt) : null, url: safeUrl(r.url), late: !!r.late, excused: !!r.excused, fromEmail: !!r.fromEmail})),
        missing: arr(v.missing).filter(m => typeof m.title === 'string').map(m => ({title: m.title, course: String(m.course || ''), due: m.due && !isNaN(new Date(m.due)) ? new Date(m.due) : null, url: safeUrl(m.url)})),
        at: v.at && !isNaN(new Date(v.at)) ? new Date(v.at) : null}; } } catch (e) {}
    try { const eg = await extDoc('emailGrades'); if (eg.exists) { const v = JSON.parse(eg.data().v), have = new Set(grades.recent.map(r => r.id));
      (Array.isArray(v.recent) ? v.recent : []).filter(r => r && typeof r.title === 'string' && !have.has(String(r.id || ''))).forEach(r => grades.recent.push({id: String(r.id || ''), title: r.title, course: String(r.course || ''), score: typeof r.score === 'number' ? r.score : null, points: typeof r.points === 'number' ? r.points : null, grade: r.grade == null ? '' : String(r.grade), gradedAt: r.gradedAt && !isNaN(new Date(r.gradedAt)) ? new Date(r.gradedAt) : null, url: safeUrl(r.url), late: !!r.late, excused: !!r.excused, fromEmail: true}));
      grades.recent.sort((a, b) => (b.gradedAt || 0) - (a.gradedAt || 0)); } } catch (e) {}
    try { const us = await extDoc('canvasUnlocks'); if (us.exists) { const v = JSON.parse(us.data().v); unlocks = {items: Array.isArray(v.items) ? v.items.filter(i => i && typeof i.title === 'string' && (!i.unlock || !isNaN(new Date(i.unlock)))).map(i => ({id: String(i.id || ''), title: i.title, course: String(i.course || ''), unlock: i.unlock ? new Date(i.unlock) : null, assigned: i.assigned && !isNaN(new Date(i.assigned)) ? new Date(i.assigned) : null, assignedKind: String(i.assignedKind || ''), done: i.done === true, due: i.due && !isNaN(new Date(i.due)) ? new Date(i.due) : null, url: safeUrl(i.url)})) : [], at: v.at && !isNaN(new Date(v.at)) ? new Date(v.at) : null}; } } catch (e) {}
    try { const cs = await extDoc('canvasFeed'); if (cs.exists) { const v = JSON.parse(cs.data().v); canvas = {items: Array.isArray(v.items) ? v.items.filter(i => i && typeof i.title === 'string' && typeof i.due === 'string').map(i => ({id: String(i.id), title: i.title, course: String(i.course || ''), due: i.due, url: safeUrl(i.url)})) : [], at: v.at ? new Date(v.at) : null}; } } catch (e) {}
    // Gee 2026-12-10: drop the History "Sumer, Mesopotamia, and State Theory" grade (0/5) from everything
    const IGN = r => /\bsumer\b/i.test(r.title || '') || String(r.id || '') === '3344/26729';
    grades.recent = grades.recent.filter(r => !IGN(r)); grades.missing = grades.missing.filter(m => !IGN(m));
    aplan.classes.forEach(c => { c.fix = c.fix.filter(x => !/\bsumer\b/i.test(x)); c.focus = c.focus.filter(x => !/\bsumer\b/i.test(x)); });
}
/* ---------- day logic ---------- */
const SPORT = /🥍|🏀|practice|lacrosse|\blax\b|basketball|bball|scrimmage|game|training|metro|faceoff|tournament|gym|shoot/i;
const OFFDAY = /no school|no classes|school closed|holiday|break\b|vacation|day off|in-?service|conferences?\b|teacher work|professional day|pd day/i;
function inferDay(d = new Date()) {
  const wd = d.getDay();
  if (wd === 0 || wd === 6) return {type: 'W', why: 'It\'s the weekend.'};
  const evs = calOn(d), off = evs.find(e => e.allDay && OFFDAY.test(e.title));
  if (off) return {type: 'O', why: `No school today (${off.title}), so it's a planner day.`};
  const ROT = /^(odd|even)\s+(rev|fwd)$/i, rot = cal.events.filter(e => e.allDay && ROT.test(e.title.trim()));
  if (rot.length && rot.some(e => e.day > ymd(d)) && rot.some(e => e.day < ymd(d)) && !evs.some(e => ROT.test(e.title.trim()))) return {type: 'O', why: 'Your school calendar has no class day today, so it\'s a planner day.'};
  if (cal.state !== 'ok') return {type: '2', why: cal.state === 'loading' ? 'Still reading your calendars, so Type 2 for now.' : 'I can\'t see your calendars yet, so I\'m going with your default.'};
  const bus = evs.find(e => !e.allDay && /\bbus\b/i.test(e.title));
  if (bus) return {type: '3', why: `"${bus.title}" is on your calendar, so it's a bus day.`};
  const prac = evs.find(e => { if (e.allDay || !SPORT.test(e.title) || /faceoff factory/i.test(e.title)) return false; const h = e.at.getHours() + e.at.getMinutes() / 60; return h >= 14.5 && h < (/\bvs\.?\b|\bgame\b/i.test(e.title) ? 18.01 : 17.5); });
  if (prac) return {type: '1', why: `"${prac.title}" at ${prac.time} after school, so it's ${/\bvs\.?\b|\bgame\b/i.test(prac.title) ? 'a game day (Type 1)' : 'a practice day'}.`};
  return {type: '2', why: 'Nothing after school on your calendars, so it\'s your default Type 2.'};
}
function dayType(d = new Date()) { const o = S.settings.override[ymd(d)]; return o || inferDay(d).type; }
const TOURN = /tournament|tourney|showcase|jamboree|playoff|invitational|classic|\bcup\b|championship|festival|sandstorm|shootout|combine|\bwars?\b|\bclash\b|\bbrawl\b|\bslam\b|\bbash\b/i;
const NOTOURN = /training|practice|\bcall\b|tryout|meeting|\bteam$|party|dinner/i;
const TEAMS = /city\s?side|seattle metro|hard\s?shells|mad\s?dogs?/i;
function calTourn() {
  const cands = [];
  cal.events.forEach(e => {
    if (e.k !== 0 && e.k !== undefined) return;
    const txt = e.title + ' ' + e.loc, lax = /🥍|lacrosse|\blax\b/i.test(txt), team = TEAMS.test(txt);
    const ok = (TOURN.test(e.title) && (lax || team || e.allDay)) || (e.allDay && !NOTOURN.test(e.title.replace(/[\u{1F300}-\u{1FAFF}☀-➿]/gu, '').trim()) && (team || (lax && e.span >= 2)));
    if (!ok) return;
    const name = e.title.replace(/[\u{1F300}-\u{1FAFF}☀-➿]/gu, '').trim() || 'Tournament';
    cands.push({name, start: e.day, end: ymd(addDays(parseYmd(e.day), (e.span || 1) - 1)), loc: e.loc, cal: e.cal, key: e.key});
  });
  cands.sort((a, b) => (a.name + a.start).localeCompare(b.name + b.start));
  const groups = [];
  for (const c of cands) {
    const g = groups[groups.length - 1];
    if (g && g.name.toLowerCase() === c.name.toLowerCase() && daysUntil(c.start) - daysUntil(g.end) <= 1) { if (c.end > g.end) g.end = c.end; if (!g.loc) g.loc = c.loc; }
    else groups.push({...c});
  }
  // same event on two calendars (e.g. "Sandstorm🥍🥍" all week + "Sandstorm Showcase" one day): fold into the longer one
  const first = n => n.toLowerCase().split(/[\s\-–]+/)[0];
  const KIND = n => /winter war|showcase/i.test(n) ? 'Showcase' : ''; // Gee 2026-12-10: Winter War is a showcase, not a Seattle Metro event
  for (let i = groups.length - 1; i >= 0; i--) { const a = groups[i], b = groups.find(o => o !== a && first(o.name) === first(a.name) && o.start <= a.end && a.start <= o.end); if (b && (daysUntil(b.end) - daysUntil(b.start)) >= (daysUntil(a.end) - daysUntil(a.start))) { if (!b.loc) b.loc = a.loc; groups.splice(i, 1); } }
  const manual = new Set(S.tourn.map(t => t.name.toLowerCase() + t.date));
  return groups.filter(g => !manual.has(g.name.toLowerCase() + g.start)).map(g => { const n = daysUntil(g.end) - daysUntil(g.start) + 1; return {id: 'cal' + g.key, name: g.name + (KIND(g.name) && !/showcase/i.test(g.name) ? ' Showcase' : ''), date: g.start, end: g.end, loc: g.loc, note: (n > 1 ? `${n} days (${fmtDate(g.start)} – ${fmtDate(g.end)}) · ` : '') + 'from your ' + g.cal + ' calendar', fromCal: true}; });
}
const BBALL = /🏀|basketball|\bbball\b|\bJV\b/i, LAXRX = /🥍|lacrosse|\blax\b|faceoff|seattle metro|city\s?side|hard\s?shells|mad\s?dogs?/i;
const isGame = t => /\bvs\.?\b|\bv\.?\s|\bgame\b/i.test(t);
function calSport(rx, days = 60) { const to = ymd(addDays(new Date(), days)), seen = new Set(); return cal.events.filter(e => e.day >= today() && e.day <= to && (e.k === 0 || e.k === undefined) && rx.test(e.title + ' ' + e.cal) && !/bedtime|tutoring/i.test(e.title) && (rx !== BBALL || /🏀|basketball|\bJV\b/i.test(e.title))).filter(e => { const k = e.title + e.day; if (seen.has(k)) return false; seen.add(k); return true; }); }
function renderBallSched() {
  const el = $('#c-bsched'); if (!el) return; const ev = calSport(BBALL, 90).filter(e => !LAXRX.test(e.title));
  const g = ev.filter(e => isGame(e.title)), p = ev.filter(e => !isGame(e.title));
  const row = e => `<div class="it"><div><div class="t">${esc(e.title.replace(/[\u{1F300}-\u{1FAFF}]/gu, '').trim())}</div><div class="m">${esc(fmtDate(e.day))} · ${esc(e.time)}${e.loc ? ' · ' + esc(e.loc) : ''}</div></div><div class="due ${daysUntil(e.day) <= 1 ? 'warm' : 'ok'}">${daysUntil(e.day) === 0 ? 'today' : daysUntil(e.day) === 1 ? 'tomorrow' : daysUntil(e.day) + 'd'}</div></div>`;
  el.innerHTML = `<div class="panel"><div class="sh"><h3>Upcoming games</h3><span class="dim">from your calendar · ${g.length}</span></div><div class="list">${g.length ? g.map(row).join('') : `<div class="empty">${cal.state === 'ok' ? 'No basketball games on your calendars in the next 3 months.' : 'Waiting for your calendars.'}</div>`}</div>${p.length ? `<div class="sh" style="margin-top:16px"><h3>Practices</h3><span class="dim">${p.length}</span></div><div class="list">${p.slice(0, 8).map(row).join('')}</div>` : ''}</div>`;
}
const allTourn = () => S.tourn.concat(calTourn());
function nextTourn() { return allTourn().filter(t => daysUntil(t.date) >= 0).sort((a, b) => a.date.localeCompare(b.date))[0]; }
function rampFor(t) {
  if (!t) return null; const n = daysUntil(t.date);
  if (n < 0 || n > 21) return {n, week: 0};
  if (n <= 1) return {n, week: 3, text: n === 0 ? 'Game day. Warm up properly and enjoy it.' : 'Rest, hydrate, pack your gear tonight.'};
  if (n > 14) return {n, week: 1, text: 'Ramp week 1 · Build: +50 wall ball reps, +25 shots on top of today'};
  if (n > 7) return {n, week: 2, text: 'Ramp week 2 · Peak: game-speed reps, +50 shots, live faceoff reps'};
  return {n, week: 3, text: 'Ramp week 3 · Taper: short sharp sessions, keep the legs fresh'};
}
const RAMP_PLAN = [
  ['Week 1 · Build', 'Add 50 wall ball reps and 25 shots to every session. Two gym sessions at Emerald City Athletics. Faceoff clamps every day you are home.'],
  ['Week 2 · Peak', 'Game-speed everything. 50 extra shots, live faceoff reps, conditioning finishers. Film one session and watch it back.'],
  ['Week 3 · Taper', 'Volume down, sharpness up. Short wall ball sets, quick-release shooting, sleep 9 hours. Full rest the day before.']];
function todayItems(d = new Date()) {
  const t = dayType(d), items = [];
  const OFFP = [['9:30 AM', 'Get ahead on schoolwork · 60 min', 'other'], ['11:00 AM', 'Shooting · 150 shots', 'shooting'], ['12:30 PM', 'Wall ball · 200 reps', 'wallball'], ['2:30 PM', 'Gym · Emerald City Athletics', 'gym'], ['4:30 PM', 'Faceoffs · 50 clamps', 'faceoff']];
  if (t) (S.plans.types[t] || (t === 'O' ? OFFP : [])).forEach((r, i) => items.push({key: 't' + t + i, tm: r[0], what: r[1], kind: r[2]}));
  const cs = calOn(d).filter(e => !e.allDay && SPORT.test(e.title));
  (S.plans.days[d.getDay()] || []).forEach((r, i) => { if (t === 'O' && /after school|after pickup/i.test(r[0])) return; if (/faceoff factory/i.test(r[1]) && cs.some(e => /faceoff factory/i.test(e.title))) return; items.push({key: 'd' + d.getDay() + i, tm: r[0], what: r[1], kind: r[2]}); });
  cs.forEach(e => items.push({key: 'c' + e.key, tm: e.time, what: e.title.replace(/[🥍🏀]/gu, '').trim() + (e.loc ? ' · ' + e.loc.split(',')[0].split('(')[0].trim() : ''), kind: /faceoff/i.test(e.title) ? 'faceoff' : /shoot/i.test(e.title) ? 'shooting' : /gym/i.test(e.title) ? 'gym' : /game|tournament/i.test(e.title) ? 'game' : 'practice', at: e.at}));
  const r = rampFor(nextTourn()); if (r && r.week) items.push({key: 'ramp', tm: 'Ramp', what: r.text, kind: 'other', ramp: true});
  if (ymd(d) === today()) mathTests().filter(t => t.days > 0).slice(0, 1).forEach(t => items.push({key: 'study' + t.id, tm: 'Evening', what: `Study for ${t.title} · ${t.days <= 2 ? 45 : 30} min (${t.days} day${t.days > 1 ? 's' : ''} out)`, kind: 'other'}));
  planOn(d).forEach(({p, o}) => items.push({key: 'p' + p.id, tm: o.time || 'Today', what: p.title, kind: p.kind || 'other', plan: true, occ: o.orig}));
  return items.sort((a, b) => (a.at ? a.at.getHours() * 60 + a.at.getMinutes() : tmin(a.tm)) - (b.at ? b.at.getHours() * 60 + b.at.getMinutes() : tmin(b.tm)));
}
const doneLog = key => S.logs.find(l => l.date === today() && l.src === key);
function tmin(t) { const m = String(t).match(/(\d{1,2}):(\d{2})\s*(AM|PM)?/i); if (m) { let h = +m[1]; if (m[3]) h = h % 12 + (/pm/i.test(m[3]) ? 12 : 0); return h * 60 + +m[2]; } return /morning/i.test(t) ? 420 : /after|pickup|bus/i.test(t) ? 930 : /evening/i.test(t) ? 1170 : /ramp/i.test(t) ? 1439 : 900; }
function streak() {
  const days = new Set(S.logs.filter(l => l.kind === 'wallball').map(l => l.date));
  let d = new Date(); if (!days.has(ymd(d))) d = addDays(d, -1); let n = 0;
  while (days.has(ymd(d))) { n++; d = addDays(d, -1); } return n;
}
function bestStreak() {
  const ds = [...new Set(S.logs.filter(l => l.kind === 'wallball').map(l => l.date))].sort(); let b = 0, c = 0, p = null;
  for (const s of ds) { c = p && daysUntil(s) - daysUntil(p) === 1 ? c + 1 : 1; b = Math.max(b, c); p = s; } return b;
}
function weekStart(d = new Date()) { const x = new Date(d); x.setHours(0, 0, 0, 0); return addDays(x, -((x.getDay() + 6) % 7)); }
const logsThisWeek = () => { const s = ymd(weekStart()); return S.logs.filter(l => l.date >= s && l.date <= today()); };
const ASSIGN = /\bdue\b|assignment|homework|\bhw\b|quiz|\btest\b|exam|essay|project|\blab\b|reading|worksheet|problem set|\bpset\b|presentation|paper|canvas|submit/i;
let canvas = {items: [], at: null};
let unlocks = {items: [], at: null};
let grades = {classes: [], recent: [], missing: [], at: null};
let rubrics = {classes: [], at: null};
let aplan = {classes: [], at: null}; // read-only: canvasAPlan, written by another Claude thread // read-only: canvasRubrics1..3, written by another Claude thread // read-only: data/users/<id>/canvasGrades, written by another Claude thread // read-only: written by another Claude thread into data/users/<id>/canvasUnlocks
const nrm = x => String(x || '').toLowerCase().replace(/\([^()]*block[^()]*(\([^()]*\))?[^()]*\)/g, '').replace(/[^a-z0-9]+/g, '');
function unlockFor(a) {
  const t = nrm(a.title), c = nrm(String(a.course || '').split(' · ')[0]); if (!t) return null;
  return unlocks.items.find(u => { const ut = nrm(u.title), uc = nrm(u.course); return (ut === t || (t.length > 6 && (ut.includes(t) || t.includes(ut)))) && (!c || !uc || uc.includes(c) || c.includes(uc)); }) || null;
}
// Gee: only show an assignment from 2 days before it opens (start of that local day)
const hideTill = u => { if (u.assignedKind !== 'available' || !u.unlock) return null; const x = new Date(u.unlock); x.setHours(0, 0, 0, 0); return addDays(x, -2); };
const unlockTag = a => { const u = unlocks.items.find(x => x.title === a.title && x.unlock) || unlockFor(a); return u && u.unlock && u.unlock > new Date() ? `<span class="tag-s" style="color:var(--ice);border-color:#8fc4ff88">🔓 opens ${esc(u.unlock.toLocaleString(undefined, {weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit'}))}</span>` : ''; };
const localDue = d => { if (!/Z$/.test(d)) return d; const x = new Date(d); return ymd(x) + 'T' + pad(x.getHours()) + ':' + pad(x.getMinutes()); };
const isD = v => !!v && v !== 'undo';
function calAssign() {
  const from = ymd(addDays(new Date(), -3)), done = S.settings.calDone || {};
  const live = cal.events.some(e => /canvas/i.test(e.cal));
  const cv = live ? [] : canvas.items.filter(i => i.due.slice(0, 10) >= ymd(addDays(new Date(), -1))).map(i => { const k = 'cv:' + i.id; return {id: k, key: k, title: i.title, course: i.course + ' · Canvas', due: localDue(i.due), link: i.url, cal: true, done: isD(done[k])}; });
  const seen = new Set(cv.map(i => i.title.toLowerCase()));
  const list = cv.concat(cal.events.filter(e => e.day >= from && (ASSIGN.test(e.title) || /\[[^\]]+\]\s*$/.test(e.title)) && (/canvas/i.test(e.cal) || !(SPORT.test(e.title) && !/\bdue\b|assignment|homework/i.test(e.title)))).map(e => {
    const cvm = e.title.match(/^(.*?)\s*\[([^\]]+)\]\s*$/);
    if (cvm) { const t = cvm[1].replace(/\s*\([^()]*Block[^()]*(\([^()]*\))?[^()]*\)\s*$/, '').trim(), k = 'cal:' + e.title + '|' + e.day; return {id: k, key: k, title: t, course: cvm[2].split(' - ')[0] + ' · Canvas', made: e.made, due: e.day + 'T' + (e.allDay ? '23:59' : pad(e.at.getHours()) + ':' + pad(e.at.getMinutes())), cal: true, done: isD(done[k])}; }
    const k = 'cal:' + e.title + '|' + e.day, m = e.title.match(/^\s*\[?([^\]:\-–|]{2,30})[\]:\-–|]\s*(.+)$/);
    return {id: k, key: k, title: m ? m[2] : e.title, course: (m ? m[1].trim() + ' · ' : '') + e.cal + ' calendar', due: e.day + 'T' + (e.allDay ? '23:59' : pad(e.at.getHours()) + ':' + pad(e.at.getMinutes())), cal: true, done: isD(done[k])};
  }).filter(a => !seen.has(a.title.toLowerCase())));
  const used = new Set(), toDue = x => ymd(x) + 'T' + pad(x.getHours()) + ':' + pad(x.getMinutes());
  list.forEach(a => { const u = unlockFor(a); if (!u) return; used.add(u); a.hideTill = hideTill(u); if (u.done) { a.canvasDone = true; a.done = done[a.key] !== 'undo'; } if (u.assigned) a.assigned = u.assigned; if (u.due) a.due = toDue(u.due); if (u.url && !a.link) a.link = u.url; });
  unlocks.items.filter(u => !used.has(u) && u.due && ymd(u.due) >= today()).forEach(u => { const k = 'cu:' + (u.id || u.title); list.push({id: k, key: k, title: u.title, course: (u.course.split(' - ')[0] || 'Canvas') + ' · Canvas', due: toDue(u.due), assigned: u.assigned, hideTill: hideTill(u), link: u.url, cal: true, canvasDone: !!u.done, done: u.done ? done[k] !== 'undo' : isD(done[k])}); });
  const now = new Date(); return list.filter(a => !a.hideTill || now >= a.hideTill);
}
const isNew = a => { const f = (a.assigned && ymd(a.assigned)) || a.made || (S.settings.seen || {})[a.key || a.id]; return !a.done && (!f || daysUntil(f) >= -2); };
const spotted = a => { if (a.assigned) return 'Assigned ' + a.assigned.toLocaleString(undefined, {weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'}); if (a.made) return 'posted ' + fmtDate(a.made); const f = (S.settings.seen || {})[a.key || a.id]; return f ? 'spotted ' + fmtDate(f) : ''; };
const newTag = a => isNew(a) ? '<span class="tag-s" style="color:var(--green);border-color:#6fe0a888">new</span>' : '';
function markSeen() {
  if (fresh || storeMode === 'starting') return; const sn = S.settings.seen = S.settings.seen || {}; let ch = false;
  for (const a of [...S.assign, ...calAssign()]) { const k = a.key || a.id; if (!sn[k]) { sn[k] = today(); ch = true; } }
  for (const k in sn) if (sn[k] < ymd(addDays(new Date(), -120))) { delete sn[k]; ch = true; }
  if (ch) save('settings');
}
const MATHC = /algebra|math|calc|geometry|trig|statistic|stats/i, TESTT = /assessment|\btest\b|exam|quiz|final/i;
function mathTests() { return openAssign().filter(a => MATHC.test(a.course + ' ' + a.title) && TESTT.test(a.title) && !/review|corrections|checkpoint|\bhw\b|cw\//i.test(a.title)).map(a => ({...a, days: daysUntil(a.due.slice(0, 10))})).filter(a => a.days >= 0 && a.days <= 7); }
const openAssign = () => [...S.assign, ...calAssign()].filter(a => !a.done).sort((a, b) => (a.due || '9').localeCompare(b.due || '9'));
const hoursTo = due => due ? (new Date(due) - new Date()) / 36e5 : Infinity;

// Gee's bedtime rule: from 7:30pm think about getting ready, after 8:30pm push harder the later it gets (until 5am)
function bedtime(d = new Date()) { const m = d.getHours() * 60 + d.getMinutes(); if (m < 300) return 4; if (m < 1170) return 0; if (m < 1230) return 1; if (m < 1260) return 2; if (m < 1320) return 3; return 4; }
function bedLine(nick) { const L = bedtime(), now = new Date().toLocaleTimeString(undefined, {hour: 'numeric', minute: '2-digit'});
  return [null, `It's ${now}, ${nick}. Start thinking about getting ready for bed: wrap up what you're doing, get your kit sorted for tomorrow, screens down soon.`,
    `${now} and you're still here? Time to actually get ready for bed, ${nick}. Teeth, bag packed, lights off soon. Recovery is training too.`,
    `Right, ${nick}, it's ${now}. Bed. Properly. Whatever this is can wait till morning.`,
    `It's ${now}, ${nick}! Absolutely not. Phone down, lights off, go to sleep. I'll still be here tomorrow.`][L]; }
function insights() {
  const out = [], nick = S.settings.nick || 'Big bro', sass = +S.settings.sass;
  if (bedtime()) out.push(bedLine(nick));
  const over = openAssign().filter(a => hoursTo(a.due) < 0), soon = openAssign().filter(a => hoursTo(a.due) >= 0 && hoursTo(a.due) < 24);
  if (over.length) out.push(sass > 1 ? `Right, ${nick}. ${over.length} assignment${over.length > 1 ? 's are' : ' is'} overdue. I'm not cross, just disappointed. Sort it before anything fun.` : `${over.length} assignment${over.length > 1 ? 's are' : ' is'} overdue. Worth clearing first.`);
  if (grades.missing.length) { const m = grades.missing[0]; out.unshift(`Canvas says ${grades.missing.length > 1 ? grades.missing.length + ' assignments are' : 'one assignment is'} missing, ${nick}: ${m.title}${m.course ? ' (' + m.course.split(' - ')[0] + ')' : ''}${grades.missing.length > 1 ? ' and more' : ''}. Hand it in today, even late beats a zero.`); }
  const low = grades.recent.find(r => r.score != null && r.points && !r.excused && r.score / r.points < 0.7 && r.gradedAt && (new Date() - r.gradedAt) < 7 * 864e5);
  if (low) out.push(`${low.title} came back ${fmtNum(low.score)}/${fmtNum(low.points)}. Not the end of the world, but worth asking ${low.course.split(' - ')[1] || 'your teacher'} what went wrong and whether you can fix it.`);
  else { const ace = grades.recent.find(r => r.score != null && r.points >= 20 && r.score / r.points >= 0.93 && r.gradedAt && (new Date() - r.gradedAt) < 7 * 864e5); if (ace) out.push(`${fmtNum(ace.score)}/${fmtNum(ace.points)} on ${ace.title}. Get in, ${nick}. That's how it's done.`); }
  const ut = unlocks.items.filter(u => u.unlock && ymd(u.unlock) === today()).sort((a, b) => a.unlock - b.unlock)[0];
  if (ut) { const tm = ut.unlock.toLocaleTimeString(undefined, {hour: 'numeric', minute: '2-digit'}); out.push(ut.unlock <= new Date() ? `Just opened: ${ut.title}${ut.course ? ' (' + ut.course + ')' : ''}, unlocked at ${tm}. You like to start these straight away.` : `Unlocks today: ${ut.title}${ut.course ? ' (' + ut.course + ')' : ''} at ${tm}. You like to start these straight away.`); }
  const mt = mathTests()[0];
  if (mt) out.push(mt.days === 0 ? `Math test today: ${mt.title}. Quick warm-up problems before class and you'll smash it.` : `Math test in ${mt.days} day${mt.days > 1 ? 's' : ''}: ${mt.title} (${new Date(mt.due).toLocaleDateString(undefined, {weekday: 'long'})}). Study block today, ${mt.days <= 2 ? '45 minutes of practice problems' : '30 minutes on the topics'}. No cramming the night before, ${nick}.`);
  const open = openAssign().filter(a => hoursTo(a.due) >= 0), nw = open.filter(isNew);
  if (nw.length) out.push(`New ${nw.length > 1 ? nw.length + ' assignments' : 'assignment'} just landed: ${nw[0].title}${nw.length > 1 ? ' and more' : ''}. You like to get these done straight away, so knock it out today.`);
  else if (soon.length) out.push(`${soon[0].title} is due in about ${Math.max(1, Math.round(hoursTo(soon[0].due)))} hours. That's cutting it fine for you, ${nick}. Crack on now.`);
  else if (open.length) out.push(`Next up: ${open[0].title} (${open[0].course.split(' · ')[0]}), due ${new Date(open[0].due).toLocaleDateString(undefined, {weekday: 'long'})}. Get it done early like you always say you want to.`);
  const r = rampFor(nextTourn());
  if (r && r.week) out.push(`${nextTourn().name} is ${r.n} days out. ${r.text.split('·')[1] ? 'This is the ' + r.text.split('·')[1].trim().split(':')[0].toLowerCase() + ' week' : r.text}, so no coasting.`);
  else if (!nextTourn()) out.push(`No tournaments on the books. Add the next one in Lacrosse HQ and I'll build the 3-week ramp for you.`);
  const st = streak();
  if (st >= 3) out.push(`Wall ball streak at ${st} days. Proper tidy. Don't you dare break it.`);
  else if (st === 0 && S.logs.some(l => l.kind === 'wallball')) out.push(sass > 1 ? `Wall ball streak's back to zero, mate. The wall misses you. 100 reps, go on.` : `Wall ball streak has reset. A quick 100 gets it going again.`);
  const shots = logsThisWeek().filter(l => l.kind === 'shooting').length;
  if (!shots && new Date().getDay() >= 3) out.push(`No shooting logged this week yet. Genesee on Friday, ${nick}. Bring the bucket.`);
  if (cal.state !== 'ok' && cal.state !== 'loading') out.push(`I can't read your calendars yet, so I'm guessing your day type. Check Settings → Calendars.`);
  if (!S.logs.length) out.push(`Tick off training on the timeline as you do it and I'll start keeping score.`);
  if (!out.length) out.push(`All quiet on the board. Suspiciously quiet. Perfect time to get ahead on something.`);
  return out.slice(0, 3);
}

/* ---------- nav ---------- */
const ICON = {krillion: '<path d="M3 12c3-5 9-6 13-2l5-3v10l-5-3c-4 4-10 3-13-2z"/><circle cx="8" cy="11" r="1"/>', syslog: '<path d="M5 4h14v16H5z"/><path d="M8 8h8M8 12h8M8 16h5"/>', home: '<circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r="9"/>', lacrosse: '<path d="M5 20L16 7"/><path d="M14 4h5v6c0 2-2 3-4 2l-3-3"/>', basketball: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3v18"/>', school: '<path d="M3 8l9-4 9 4-9 4z"/><path d="M7 10v5c3 2 7 2 10 0v-5"/>', planner: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/>', wba: '<path d="M4 18l5-6 4 3 7-9"/><path d="M15 6h5v5"/>', music: '<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>', baking: '<path d="M4 14h16l-2 6H6z"/><path d="M7 14c0-5 10-5 10 0"/>', cars: '<path d="M3 15l2-5c1-2 2-3 4-3h6c2 0 3 1 4 3l2 5v3H3z"/>', chats: '', 'golem-settings': '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2"/>'};
const NAV = [['home', 'Home'], ['chats', 'Saved chats', 1], ['h', 'Athletics'], ['lacrosse', 'Lacrosse HQ'], ['recruiting', 'Recruiting', 1], ['basketball', 'Basketball'], ['h', 'Life'], ['school', 'School'], ['grades', 'Grades', 1], ['planner', 'Planner'], ['wba', 'WBA Investor'], ['h', 'Vibes'], ['baking', 'Food'], ['cars', 'Cars'], ['krillion', 'Krillion'], ['golem-settings', 'Settings'], ['h', 'System'], ['syslog', 'System Log'], ['actions', 'Golem Actions', 1]];
$('#nav').innerHTML = '<div class="brand"><i></i>GOLEM</div>' + NAV.map(([id, n, sub]) => id === 'h' ? `<div class="nh">${n}</div>` : `<a class="ni${sub ? ' sub' : ''}" href="#${id}" data-v="${id}">${sub ? '' : `<svg viewBox="0 0 24 24">${ICON[id]}</svg>`}${id === 'grades' ? '<span class="gpab" id="nav-gpa" hidden></span>' : ''}${n}</a>`).join('') + '<div class="nfoot" id="nfoot"></div>';
function route() {
  const v = (location.hash || '#home').slice(1), el = v === 'workspace' || document.getElementById('v-' + v) ? v : 'home';
  $$('.view').forEach(s => s.classList.toggle('on', s.id === 'v-' + el));
  $$('.ni').forEach(a => a.classList.toggle('on', a.dataset.v === el));
  document.body.classList.toggle('onhome', el === 'home'); $('#nav').classList.remove('open');
  window.scrollTo(0, 0);
  if(el==='memory-tree') renderMemoryTree(); else window.GolemMemoryView?.stop();
}
window.addEventListener('hashchange', route);
/* slide-out menu: hover the top-left corner (or tap the lines) */
{ const nav = $('#nav'), hot = $('#hot'); let closeT;
  const open = () => { clearTimeout(closeT); nav.classList.add('open'); }, close = () => { closeT = setTimeout(() => nav.classList.remove('open'), 250); };
  hot.addEventListener('mouseenter', open); hot.addEventListener('click', open);
  nav.addEventListener('mouseenter', open); nav.addEventListener('mouseleave', close); hot.addEventListener('mouseleave', close);
  document.addEventListener('click', e => { if (nav.classList.contains('open') && e.target.isConnected && !nav.contains(e.target) && !hot.contains(e.target)) nav.classList.remove('open'); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') nav.classList.remove('open'); }); }
/* stippled night sky: moons, four-point stars, milky-way band, clouds (drawn once, seeded) */
{ const cv = $('#sky'), cx = cv.getContext('2d');
  function paint() {
    let seed = 20261210; const R = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296, G = () => (R() + R() + R() - 1.5) / 1.5;
    const dpr = Math.min(2, devicePixelRatio || 1), W = innerWidth, H = innerHeight; cv.width = W * dpr; cv.height = H * dpr; cx.setTransform(dpr, 0, 0, dpr, 0, 0); cx.clearRect(0, 0, W, H);
    const BG = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim() || '#0b1424', ink = '#dbe7ff', A = W * H / 1e6, dot = (x, y, a, s = 1) => { cx.globalAlpha = a; cx.fillRect(x, y, s, s); }; cx.fillStyle = ink;
    for (let i = 0; i < 9000 * A; i++) dot(R() * W, R() * H, R() * 0.22);                                   // grain
    for (let i = 0; i < 260 * A; i++) dot(R() * W, R() * H, 0.35 + R() * 0.6, R() < 0.15 ? 2 : 1.3);      // stars
    // milky-way band: quadratic curve from lower-left up to the right
    const bx = t => W * (-0.05 + 1.1 * t), by = t => H * (0.86 - 0.42 * t * t - 0.08 * t), bw = t => H * (0.03 + 0.07 * t);
    for (let i = 0; i < 52000 * A; i++) { const t = Math.pow(R(), 0.75), off = G() * bw(t) * 1.6; const a = (0.12 + 0.5 * t) * Math.max(0, 1 - Math.abs(off) / (bw(t) * 2.2)); dot(bx(t) + G() * 6, by(t) + off, a, R() < 0.05 ? 1.6 : 1); }
    // dark lane through the band
    cx.globalAlpha = 0.5; cx.strokeStyle = BG; cx.lineWidth = H * 0.012; cx.beginPath(); for (let k = 0; k <= 60; k++) { const t = 0.35 + k / 60 * 0.65; k ? cx.lineTo(bx(t), by(t) + bw(t) * 0.35) : cx.moveTo(bx(t), by(t) + bw(t) * 0.35); } cx.stroke();
    // crescent moons
    const moon = (mx, my, r, k) => { for (let i = 0; i < r * r * 1.4; i++) { const a = R() * 6.283, d = Math.sqrt(R()) * r, x = mx + Math.cos(a) * d, y = my + Math.sin(a) * d; const dx = x - (mx + r * k), dy = y - (my - r * k * 0.8); if (dx * dx + dy * dy < r * r * 0.92) continue; dot(x, y, 0.2 + 0.45 * (d / r), 1); } };
    moon(W * 0.27, H * 0.24, Math.min(W, H) * 0.075, 0.38); moon(W * 0.47, H * 0.37, Math.min(W, H) * 0.028, 0.42);
    // four-point sparkle stars
    const spark = (x, y, L) => { const g = cx.createRadialGradient(x, y, 0, x, y, L * 0.5); g.addColorStop(0, '#ffffffcc'); g.addColorStop(1, '#ffffff00'); cx.globalAlpha = 0.9; cx.fillStyle = g; cx.beginPath(); cx.arc(x, y, L * 0.5, 0, 6.283); cx.fill(); cx.fillStyle = ink;
      for (const [ux, uy] of [[1, 0], [0, 1]]) { const lg = cx.createLinearGradient(x - ux * L, y - uy * L, x + ux * L, y + uy * L); lg.addColorStop(0, '#ffffff00'); lg.addColorStop(0.5, '#ffffffee'); lg.addColorStop(1, '#ffffff00'); cx.strokeStyle = lg; cx.lineWidth = 1.2; cx.globalAlpha = 0.9; cx.beginPath(); cx.moveTo(x - ux * L, y - uy * L); cx.lineTo(x + ux * L, y + uy * L); cx.stroke(); } };
    [[0.14, 0.43, 22], [0.6, 0.26, 26], [0.35, 0.57, 16], [0.8, 0.2, 12], [0.71, 0.39, 10], [0.4, 0.1, 9], [0.97, 0.8, 12], [0.58, 0.61, 11]].forEach(([x, y, l]) => spark(W * x, H * y, l));
    // clouds along the bottom: dark puffs with stippled rims
    const bg = BG, puffs = []; for (let x = -40; x < W + 80; x += 22 + R() * 34) puffs.push([x, H * (0.95 + R() * 0.05) - (x / W < 0.3 ? H * 0.06 * (1 - x / W / 0.3) : 0), 26 + R() * 42]);
    for (const [x, y, r] of puffs) for (let i = 0; i < r * 6; i++) { const a = -Math.PI * R(), d = r * (0.86 + R() * 0.16); dot(x + Math.cos(a) * d, y + Math.sin(a) * d, 0.1 + R() * 0.35); }
    cx.globalAlpha = 1; cx.fillStyle = bg; for (const [x, y, r] of puffs) { cx.beginPath(); cx.arc(x, y, r * 0.88, 0, 6.283); cx.fill(); } cx.fillRect(0, Math.max(...puffs.map(p => p[1])), W, H);
    cx.globalAlpha = 1;
  }
  let rt; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(paint, 200); }); paint(); new MutationObserver(paint).observe(document.documentElement, {attributes: true, attributeFilter: ['data-skin']}); }
/* Scheduling drawer (right side) */
{ const d = $('#today'), b = $('#schedbtn'); const set = o => { d.classList.toggle('open', o); b.setAttribute('aria-expanded', o); };
  b.onclick = () => set(!d.classList.contains('open')); $('#schedx').onclick = () => set(false);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') set(false); });
  document.addEventListener('click', e => { if (d.classList.contains('open') && e.target.isConnected && !d.contains(e.target) && !b.contains(e.target) && !e.target.closest('dialog')) set(false); });
  addEventListener('hashchange', () => set(false)); }
/* idle home: particle rings around the orb */
{ const cv = $('#fx'), cx = cv.getContext('2d'), still = matchMedia('(prefers-reduced-motion: reduce)').matches, P = [];
  const rings = [{r: 0.26, w: 0.02, n: 700, sp: 0.0018, tilt: 0, c: 'a'}, {r: 0.31, w: 0.04, n: 1100, sp: -0.0012, tilt: 0.35, c: 'a'}, {r: 0.36, w: 0.03, n: 600, sp: 0.0009, tilt: -0.5, c: 'i'}, {r: 0.41, w: 0.05, n: 700, sp: -0.0006, tilt: 0.15, c: 'a'}];
  rings.forEach((g, gi) => { for (let k = 0; k < g.n; k++) P.push({g: gi, a: Math.random() * 6.283, d: (Math.random() - .5) * 2 * g.w, s: .6 + Math.random() * .8, z: Math.random()}); });
  let W = 0, H = 0, dpr = 1, t = 0;
  const size = () => { const r = cv.getBoundingClientRect(); dpr = Math.min(2, devicePixelRatio || 1); W = r.width; H = r.height; cv.width = W * dpr; cv.height = H * dpr; };
  const col = () => { const cs = getComputedStyle(document.documentElement); return {a: cs.getPropertyValue('--amber').trim() || '#ffb454', i: cs.getPropertyValue('--ice').trim() || '#8fc4ff'}; };
  let C = col();
  function draw() {
    if (!document.body.classList.contains('onhome') || document.hidden) { if (!still) requestAnimationFrame(draw); return; }
    if (!W) size(); cx.setTransform(dpr, 0, 0, dpr, 0, 0); cx.clearRect(0, 0, W, H); cx.globalCompositeOperation = 'lighter';
    const m = Math.min(W, H), ox = W / 2, oy = H / 2; t++;
    for (const g of [0, 1, 2, 3]) { const R = rings[g].r * m; cx.beginPath(); for (let k = 0; k <= 180; k++) { const a = k / 180 * 6.283, rr = R * (1 + 0.035 * Math.sin(a * 7 + t * 0.01 * (g + 1)) + 0.02 * Math.sin(a * 13 - t * 0.017)); const x = Math.cos(a) * rr, y = Math.sin(a) * rr * (1 - Math.abs(rings[g].tilt) * 0.25); k ? cx.lineTo(ox + x, oy + y) : cx.moveTo(ox + x, oy + y); }
      cx.strokeStyle = g === 2 ? C.i : C.a; cx.globalAlpha = 0.22; cx.lineWidth = 1.2; cx.stroke(); }
    for (const p of P) { const g = rings[p.g]; if (!still) p.a += g.sp * p.s * 2; const R = (g.r + p.d) * m, x = Math.cos(p.a) * R, y0 = Math.sin(p.a) * R, y = y0 * Math.cos(g.tilt) * 0.92;
      cx.globalAlpha = (0.35 + 0.65 * p.z) * (0.6 + 0.4 * Math.sin(p.a * 3 + t * 0.02 + p.z * 9)); cx.fillStyle = g.c === 'a' ? C.a : C.i; const s = 0.8 + p.z * 1.6; cx.fillRect(ox + x - s / 2, oy + y - s / 2, s, s); }
    cx.globalAlpha = 1; cx.globalCompositeOperation = 'source-over'; if (!still) requestAnimationFrame(draw);
  }
  addEventListener('resize', () => { W = 0; }); new MutationObserver(() => { C = col(); }).observe(document.documentElement, {attributes: true});
  requestAnimationFrame(draw); if (still) document.addEventListener('visibilitychange', () => requestAnimationFrame(draw)); }
document.addEventListener('click', e => {
  const tb = e.target.closest('[data-tabs] button'); if (!tb) return;
  const g = tb.parentElement.dataset.tabs; tb.parentElement.querySelectorAll('button').forEach(b => b.classList.toggle('on', b === tb));
  $$(`[data-pane^="${g}:"]`).forEach(p => p.hidden = p.dataset.pane !== g + ':' + tb.dataset.t);
});

/* ---------- generic list module ---------- */
const MODS = {};
function mod(key, host, o) { MODS[key] = Object.assign({key, host}, o); }
function fieldHtml(f, v) {
  const a = `name="${f[0]}"${f[3] ? ' required' : ''}`, val = esc(v ?? '');
  let inp;
  if (f[2] === 'select') inp = `<select ${a}>${(v && !f[4].includes(v) ? [v, ...f[4]] : f[4]).map(x => `<option${x === v ? ' selected' : ''}>${esc(x)}</option>`).join('')}</select>`;
  else if (f[2] === 'textarea') inp = `<textarea ${a}>${val}</textarea>`;
  else inp = `<input ${a} type="${f[2] || 'text'}" value="${val}"${f[2] === 'url' ? ' placeholder="https://…"' : ''}>`;
  return `<label${f[2] === 'textarea' ? ' class="wide"' : ''}>${esc(f[1])}${inp}</label>`;
}
function renderMod(m) {
  const host = $(m.host); if (!host) return;
  let rows = S[m.key].slice(); if (m.filter) rows = rows.filter(m.filter); if (m.sort) rows.sort(m.sort);
  host.innerHTML = `<div class="panel"><div class="sh"><h3>${esc(m.title)}</h3><span class="dim">${rows.length}</span></div>
  <form class="f" data-mod="${m.key}">${m.fields.map(f => fieldHtml(f, m.def ? m.def()[f[0]] : '')).join('')}<div><button class="btn pri">${esc(m.add || 'Add')}</button></div></form>
  <div class="list" style="margin-top:14px">${rows.length ? rows.map(r => `<div class="it"><div>${m.row(r)}</div><div class="acts">${m.extra ? m.extra(r) : ''}<button class="btn sm ghost" data-edit="${m.key}:${esc(r.id)}">Edit</button><button class="btn sm ghost danger" data-del="${m.key}:${esc(r.id)}" aria-label="Delete">✕</button></div></div>`).join('') : `<div class="empty">${esc(m.empty || 'Nothing here yet.')}</div>`}</div></div>`;
}
const sTag = r => r.sample ? '<span class="tag-s">sample</span>' : '';
/* ---------- planner: tasks, repeats and reminders (logic in planner-core.js) ---------- */
const GP = window.GolemPlanner;
const PL_PRI = ['high', 'normal', 'low'], PL_REPEAT = ['none', 'daily', 'weekdays', 'weekly', 'monthly', 'yearly'], PL_STATUS = ['todo', 'doing', 'done', 'cancelled'];
const PL_REMIND = ['none', 'at time', '10 min before', '30 min before', '1 hour before', '1 day before'];
function planPrep(o) {
  if (!o.tz) o.tz = GP.localZone();
  ['priority', 'repeat', 'remindAt', 'status'].forEach(k => { const ok = {priority: PL_PRI, repeat: PL_REPEAT, remindAt: PL_REMIND, status: PL_STATUS}[k]; if (!ok.includes(o[k])) o[k] = {priority: 'normal', repeat: 'none', remindAt: 'none', status: 'todo'}[k]; });
  if (o.status === 'done' && !o.doneAt) o.doneAt = new Date().toISOString();
  GP.history(o, o.hist && o.hist.length ? 'edited' : 'created', Date.now());
}
function planOn(d) { const k = ymd(d), out = []; S.plan.forEach(p => GP.occurrences(p, k, k).forEach(o => out.push({p, o}))); return out.sort((a, b) => (a.o.time || '99').localeCompare(b.o.time || '99')); }
function planNextKey(p) { const o = GP.nextOccurrence(p, Date.now()); return o ? o.date + (o.time || '99') : '9999' + (p.date || ''); }
function planSummary() {
  return S.plan.filter(p => p.status !== 'cancelled').map(p => { const o = GP.nextOccurrence(p, Date.now()); return {id: p.id, title: p.title, next: o ? o.date + (o.time ? ' ' + o.time : '') : null, repeat: p.repeat || 'none', priority: p.priority || 'normal', status: p.status || 'todo', est: p.est || '', project: p.project || '', waitingOn: GP.blockedBy(p, S.plan).map(w => w.title), remind: p.remindAt || 'none'}; })
    .filter(x => x.next || x.status !== 'done').sort((a, b) => String(a.next || '9').localeCompare(String(b.next || '9')));
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-pl]'); if (!b) return; const [act, id, occ] = b.dataset.pl.split(':'), p = S.plan.find(x => x.id === id); if (!p) return;
  if (act === 'skip') { GP.skipOcc(p, occ, Date.now()); toast('Skipped that one.'); } else { GP.completeOcc(p, occ, Date.now(), act === 'undo'); if (act === 'done') toast('Ticked. Keep going.'); }
  save('plan');
});
/* Reminders fire from the main process, so they work while this screen is closed. This only shows their history. */
function renderRemLog() {
  const lg = $('#rem-log'); if (lg) { const L = Object.entries((S.remind && S.remind.log) || {}).sort((a, b) => (b[1].fireAt || 0) - (a[1].fireAt || 0)).slice(0, 8), word = {delivered: 'desktop alert sent', shown: 'shown in Golem', failed: 'alert failed, retrying', 'failed-final': 'alert failed', missed: 'missed (Golem was closed)', dismissed: 'dismissed', snoozed: 'snoozed', claimed: 'showing'};
    lg.innerHTML = L.length ? L.map(([, v]) => `<div class="it"><div><div class="t">${esc(v.title || 'Reminder')}</div><div class="m">${v.fireAt ? esc(new Date(v.fireAt).toLocaleString(undefined, {weekday: 'short', hour: 'numeric', minute: '2-digit'})) + ' · ' : ''}${esc(word[v.status] || v.status || '')}${v.late ? ' · late' : ''}</div></div></div>`).join('') : '<div class="empty">No reminders yet. Pick "Remind me" on a plan.</div>'; }
}
/* ---------- calendar, email and briefings (Phase 4.2; logic in calendar-core.js) ----------
   Reading is automatic only for the calendar sync that already existed; email is read only when you press Check email.
   Creating, moving or cancelling a calendar event and saving an email draft each need your click in a confirm box.
   Golem never sends email (approval level: drafts only) and never invites anyone. */
const GC = window.GolemCalendar;
let mail = {state: 'idle', threads: [], fu: null, at: null, err: ''}, calFound = [], calSugg = [];
const calTz = () => GP.localZone();
const calEvents = () => cal.events.filter(e => e.k === 0 || e.k === undefined).map(e => ({id: e.id, calId: e.calId, cal: e.cal, title: e.title, start: e.at.getTime(), end: e.end ? e.end.getTime() : null, allDay: e.allDay, loc: e.loc, declined: !!e.declined, free: !!e.free}));
const calOk = () => cal.state === 'ok';
const zfmt = ms => { const z = GP.utcToZoned(ms, calTz()); return fmtDate(z.date) + ' · ' + z.time; };
function briefData() {
  return {now: Date.now(), tz: calTz(), events: calOk() ? calEvents() : [], tasks: S.plan, calendarState: cal.state, emailState: mail.state === 'none' ? 'none' : 'ok',
    assignments: openAssign().map(a => ({title: a.title, course: a.course, due: a.due ? new Date(a.due).getTime() : 0, done: !!a.done})).filter(a => a.due), followUps: mail.fu};
}
function getBriefing(kind) { const secs = (S.settings.brief && S.settings.brief.sections) || GC.SECTIONS; return GC.briefing(briefData(), {kind: kind || (S.settings.brief && S.settings.brief.kind) || 'daily', sections: secs}); }
function renderCalTools() {
  const host = $('#calx'); if (!host || !GC) return;
  const b = getBriefing(), br = S.settings.brief || {}, secs = br.sections || GC.SECTIONS, kind = br.kind || 'daily', names = {schedule: 'Schedule', tasks: 'Planner', deadlines: 'Due', conflicts: 'Clashes', followups: 'Emails'};
  $('#brief').innerHTML = `<div class="row" style="gap:6px;flex-wrap:wrap">${['daily', 'weekly'].map(k => `<button type="button" class="btn sm${kind === k ? ' pri' : ' ghost'}" data-brief-kind="${k}">${k === 'daily' ? 'Today' : 'This week'}</button>`).join('')}<button type="button" class="btn sm ghost" data-brief-copy>Copy</button></div>
    <div class="row" style="gap:10px;flex-wrap:wrap;margin:8px 0">${GC.SECTIONS.map(k => `<label class="muted" style="font-size:13px"><input type="checkbox" data-brief-sec="${k}"${secs.includes(k) ? ' checked' : ''}> ${names[k]}</label>`).join('')}</div>
    ${b.sections.map(x => `<div style="margin-top:8px"><b>${esc(x.name)}</b>${x.items.length ? `<ul class="m" style="margin:4px 0 0 18px;padding:0">${x.items.map(i => `<li>${esc(i)}</li>`).join('')}</ul>` : ''}${x.note ? `<div class="m dim">${esc(x.note)}</div>` : ''}</div>`).join('')}`;
  const wkFrom = today(), wkTo = ymd(addDays(new Date(), 6)), cf = calOk() ? GC.conflicts(calEvents(), GC.planBlocks(S.plan, wkFrom, wkTo, calTz())).filter(c => c.end > Date.now() && c.start < Date.now() + 7 * 864e5) : [];
  $('#calclash').innerHTML = !calOk() ? `<div class="empty">${cal.state === 'none' ? 'Google Calendar isn\'t connected in this view.' : cal.state === 'err' ? 'Calendar not reachable right now.' : 'Calendar still syncing.'}</div>`
    : cf.length ? cf.slice(0, 8).map(c => `<div class="it"><div><div class="t">${esc(c.a.title)} ↔ ${esc(c.b.title)}</div><div class="m">${esc(zfmt(c.start))} · ${c.a.src === 'planner' || c.b.src === 'planner' ? 'planner + calendar' : 'calendar'}</div></div></div>`).join('') : '<div class="empty">No clashes in the next 7 days.</div>';
  $('#calsug').innerHTML = calSugg.length ? calSugg.map((x, i) => `<div class="it"><div><div class="t">${esc(fmtDate(x.date))} · ${esc(x.time)}</div><div class="m">${esc(String(Math.round((x.end - x.start) / 6e4)))} min free</div></div><div class="acts"><button type="button" class="btn sm" data-cal-add="${i}">Add to calendar</button></div></div>`).join('') : '';
  $('#calres').innerHTML = calFound.length ? calFound.map((e, i) => `<div class="it"><div><div class="t">${esc(e.title)}</div><div class="m">${e.allDay ? esc(fmtDate(GP.utcToZoned(e.start + 432e5, calTz()).date)) + ' · all day' : esc(zfmt(e.start))} · ${esc(e.cal || '')}</div></div><div class="acts">${e.id && !e.allDay ? `<button type="button" class="btn sm ghost" data-cal-move="${i}">Move</button><button type="button" class="btn sm ghost danger" data-cal-del="${i}">Cancel</button>` : ''}</div></div>`).join('') : '';
  $('#mailst').textContent = mail.state === 'none' ? 'Gmail isn\'t connected in this view.' : mail.state === 'loading' ? 'Checking…' : mail.state === 'err' ? 'Gmail not reachable: ' + mail.err : mail.at ? 'Checked ' + fmtTime(mail.at) + ' · Golem only saves drafts, it never sends.' : 'Golem reads email only when you press Check email, and only saves drafts.';
  $('#mailfu').innerHTML = Array.isArray(mail.fu) ? (mail.fu.length ? mail.fu.slice(0, 8).map(t => `<div class="it"><div><div class="t">${esc(t.subject)}</div><div class="m">${esc(t.from.replace(/<.*>/, '').trim())} · ${t.days}d ago${t.url ? ` · <a href="${esc(t.url)}" target="_blank" rel="noopener">Open</a>` : ''}</div></div><div class="acts"><button type="button" class="btn sm" data-mail-draft="${esc(t.id)}">Draft reply</button></div></div>`).join('') : '<div class="empty">Nothing waiting on a reply.</div>') : '';
}
async function calCall(tool, input, what) {
  if (!mcp) throw new Error('Google Calendar isn\'t connected in this view.');
  logUse('Google Calendar', tool.replace('_', ' '), 'Golem app', what);
  const r = await mcp.callTool('Google Calendar', tool, input); return r && r.payload !== undefined ? r.payload : r;
}
async function mailCall(tool, input, what) {
  if (!mcp) throw new Error('Gmail isn\'t connected in this view.');
  logUse('Gmail', tool.replace('_', ' '), 'Golem app', what);
  const r = await mcp.callTool('Gmail', tool, input); return r && r.payload !== undefined ? r.payload : r;
}
const errMsg = e => String((e && (e.message || e.code)) || 'failed').slice(0, 140);
/* Each write needs a click in this box; nothing is sent first. */
async function calCreate(req) {
  let built; try { built = GC.buildCreate(Object.assign({tz: calTz()}, req)); } catch (e) { return {ok: false, error: e.message}; }
  const dup = calOk() ? GC.findDuplicate(calEvents(), req.title, built.start) : null;
  if (dup) return {ok: false, duplicate: true, error: 'Already on your calendar: ' + dup.title + ' at ' + zfmt(dup.start)};
  if (!await ask('Add to Google Calendar?', `<p><b>${esc(req.title)}</b><br>${esc(zfmt(built.start))} to ${esc(zfmt(built.end).split(' · ')[1])}</p><p class="muted">On your main calendar. No one is invited or emailed.</p>`, 'Add')) return {ok: false, error: 'You chose not to add it.'};
  try { await calCall('create_event', built.input, 'New event'); toast('Added to your calendar.'); syncCal(); return {ok: true}; }
  catch (e) { toast('Calendar didn\'t accept it: ' + errMsg(e)); return {ok: false, error: errMsg(e)}; }
}
async function calMove(e, date, time) {
  let input; try { input = GC.buildMove(e, date, time, calTz()); } catch (x) { return {ok: false, error: x.message}; }
  if (!await ask('Move this event?', `<p><b>${esc(e.title)}</b><br>From ${esc(zfmt(e.start))}<br>To ${esc(fmtDate(date))} · ${esc(time)}</p><p class="muted">Guests aren't emailed.</p>`, 'Move')) return {ok: false, error: 'You chose not to move it.'};
  try { await calCall('update_event', input, 'Moved event'); toast('Moved.'); syncCal(); return {ok: true}; } catch (x) { toast('Couldn\'t move it: ' + errMsg(x)); return {ok: false, error: errMsg(x)}; }
}
async function calCancel(e) {
  if (!await ask('Cancel this event?', `<p><b>${esc(e.title)}</b><br>${esc(zfmt(e.start))}</p><p class="muted">It's removed from Google Calendar (you can restore it from Google Calendar's bin). Guests aren't emailed.</p>`, 'Cancel event')) return {ok: false, error: 'You chose to keep it.'};
  const input = {eventId: e.id, notificationLevel: 'NONE'}; if (e.calId) input.calendarId = e.calId;
  try { await calCall('delete_event', input, 'Cancelled event'); toast('Cancelled.'); syncCal(); return {ok: true}; } catch (x) { toast('Couldn\'t cancel it: ' + errMsg(x)); return {ok: false, error: errMsg(x)}; }
}
async function mailCheck() {
  if (!mcp) { mail.state = 'none'; renderCalTools(); return mail; }
  mail.state = 'loading'; renderCalTools();
  try { const r = await mailCall('search_threads', {query: 'in:inbox newer_than:14d -category:promotions -category:social', pageSize: 25, view: 'THREAD_VIEW_SUMMARY'}, 'Inbox check (subjects only)');
    mail.threads = GC.cleanThreads(typeof r === 'string' ? JSON.parse(r) : r); mail.fu = GC.followUps(mail.threads, [], Date.now()); mail.state = 'ok'; mail.at = new Date(); }
  catch (e) { mail.state = 'err'; mail.err = errMsg(e); }
  renderCalTools(); return mail;
}
async function mailDraft(threadId, text) {
  const t = mail.threads.find(x => x.id === threadId); if (!t) return {ok: false, error: 'Check email first.'};
  let meta; try { meta = await mailCall('get_thread', {threadId, messageFormat: 'METADATA_ONLY'}, 'Reply address'); if (typeof meta === 'string') meta = JSON.parse(meta); } catch (e) { return {ok: false, error: errMsg(e)}; }
  const msgs = (meta && Array.isArray(meta.messages) ? meta.messages : []).slice().sort((a, b) => +new Date(a.date) - +new Date(b.date)), last = msgs[msgs.length - 1];
  const to = last && String(last.sender || '').match(/[^<\s]+@[^>\s]+/); if (!last || !to) return {ok: false, error: 'Couldn\'t find who to reply to.'};
  const okd = await ask('Save a reply draft?', `<p class="muted">To ${esc(to[0])} · Re: ${esc(t.subject)}</p><textarea id="mail-body" rows="6" style="width:100%">${esc(text || '')}</textarea><p class="muted">It's saved in Gmail Drafts. Golem never sends it; you send it yourself from Gmail.</p>`, 'Save draft'), body = okd ? (($('#mail-body') || {}).value || '') : null;
  if (body === null || !body.trim()) return {ok: false, error: 'No draft saved.'};
  try { await mailCall('create_draft', {to: [to[0]], subject: /^re:/i.test(t.subject) ? t.subject : 'Re: ' + t.subject, body: body.trim(), replyToMessageId: String(last.id)}, 'Reply draft'); toast('Draft saved in Gmail.'); return {ok: true}; }
  catch (e) { toast('Gmail didn\'t save it: ' + errMsg(e)); return {ok: false, error: errMsg(e)}; }
}
document.addEventListener('click', async e => {
  const t = e.target;
  const k = t.closest('[data-brief-kind]'); if (k) { S.settings.brief = Object.assign({}, S.settings.brief, {kind: k.dataset.briefKind}); save('settings'); return; }
  if (t.closest('[data-brief-copy]')) { try { await navigator.clipboard.writeText(GC.briefingText(getBriefing())); toast('Briefing copied.'); } catch (x) { toast('Copy isn\'t allowed here.'); } return; }
  const sc = t.closest('[data-brief-sec]'); if (sc) { const cur = new Set((S.settings.brief && S.settings.brief.sections) || GC.SECTIONS); sc.checked ? cur.add(sc.dataset.briefSec) : cur.delete(sc.dataset.briefSec); S.settings.brief = Object.assign({}, S.settings.brief, {sections: GC.SECTIONS.filter(x => cur.has(x))}); save('settings'); return; }
  if (t.closest('#calfind')) { const m = +($('#calmins') || {}).value || 60; calSugg = calOk() ? GC.suggestTimes(calEvents(), GC.planBlocks(S.plan, today(), ymd(addDays(new Date(), 7)), calTz()), {from: today(), days: 7, minutes: m, tz: calTz(), now: Date.now()}) : []; if (!calOk()) toast('Connect Google Calendar to find free times.'); renderCalTools(); return; }
  const ad = t.closest('[data-cal-add]'); if (ad) { const x = calSugg[+ad.dataset.calAdd], title = (($('#caltitle') || {}).value || '').trim(); if (!title) { toast('Type what the time is for first.'); return; } await calCreate({title, date: x.date, time: x.time, minutes: Math.round((x.end - x.start) / 6e4)}); return; }
  if (t.closest('#calsearch')) { calFound = GC.searchEvents(calEvents(), ($('#calq') || {}).value || ''); if (!calFound.length) toast(calOk() ? 'No matching events.' : 'Calendar isn\'t connected here.'); renderCalTools(); return; }
  const mv = t.closest('[data-cal-move]'); if (mv) { const ev0 = calFound[+mv.dataset.calMove], z = GP.utcToZoned(ev0.start, calTz()); const okm = await ask('New date and time', `<div class="f" style="display:grid;gap:10px"><label>Date<input id="mv-d" type="date" value="${esc(z.date)}"></label><label>Time<input id="mv-t" type="time" value="${esc(z.time)}"></label></div>`, 'Next'); if (okm) await calMove(ev0, $('#mv-d').value, $('#mv-t').value); return; }
  const dl = t.closest('[data-cal-del]'); if (dl) { await calCancel(calFound[+dl.dataset.calDel]); calFound = []; renderCalTools(); return; }
  if (t.closest('#mailcheck')) { await mailCheck(); return; }
  const dr = t.closest('[data-mail-draft]'); if (dr) { await mailDraft(dr.dataset.mailDraft, ''); return; }
  const pc = t.closest('[data-pl-cal]'); if (pc) { const p = S.plan.find(x => x.id === pc.dataset.plCal); if (p) { const o = GP.nextOccurrence(p, Date.now()); if (o && o.time) await calCreate({title: p.title, date: o.date, time: o.time, minutes: +p.est || 60}); } }
});
document.addEventListener('submit', e => {
  const f = e.target.closest('form[data-mod]'); if (!f) return; e.preventDefault();
  const m = MODS[f.dataset.mod], o = {id: uid()}; new FormData(f).forEach((v, k) => o[k] = String(v).trim());
  if (m.prep) m.prep(o); S[m.key].push(o); save(m.key); toast('Added. Nice one.');
});
document.addEventListener('click', async e => {
  const d = e.target.closest('[data-del]'), ed = e.target.closest('[data-edit]');
  if (d) { const [k, id] = d.dataset.del.split(':'); if (await ask('Delete this?', '<p class="muted">This can\'t be undone.</p>', 'Delete')) { S[k] = S[k].filter(r => r.id !== id); save(k); } }
  if (ed) {
    const [k, id] = ed.dataset.edit.split(':'), m = MODS[k], r = S[k].find(x => x.id === id); if (!m || !r) return;
    const ok = await ask('Edit', `<div class="f" style="display:grid;gap:12px">${m.fields.map(f => fieldHtml(f, r[f[0]])).join('')}</div>`, 'Save');
    if (ok) { $$('#dlgb [name]').forEach(i => r[i.name] = i.value.trim()); delete r.sample; if (m.prep) m.prep(r); save(k); }
  }
});
function ask(title, body, okText = 'OK') {
  return new Promise(res => {
    const d = $('#dlg'); $('#dlgt').textContent = title; $('#dlgb').innerHTML = body; $('#dlgok').textContent = okText;
    d.onclose = () => res(d.returnValue === 'ok'); d.returnValue = ''; d.showModal();
  });
}

/* module definitions */
mod('assign', '#c-assign', {title: 'Assignments', add: 'Add assignment', empty: 'Nothing due. Either you are on top of it, or you have not added anything yet.',
  fields: [['title', 'Assignment', 'text', 1], ['course', 'Class', 'text'], ['due', 'Due', 'datetime-local'], ['link', 'Canvas link', 'url'], ['note', 'Notes', 'textarea']],
  filter: r => { const f = $('#afilter').value; return f === 'all' || (f === 'done' ? r.done : !r.done); },
  sort: (a, b) => (a.due || '9').localeCompare(b.due || '9'),
  prep: o => { o.done = !!o.done; },
  row: r => { const h = hoursTo(r.due); return `<div class="t">${r.done ? '<s>' : ''}${esc(r.title)}${r.done ? '</s>' : ''}${sTag(r)}</div><div class="m">${esc(r.course)}${r.due ? ' · due ' + esc(new Date(r.due).toLocaleString(undefined, {weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit'})) : ''}${!r.done && h < 0 ? ' · <span style="color:var(--red)">overdue</span>' : ''}${safeUrl(r.link) ? ` · <a href="${esc(safeUrl(r.link))}" target="_blank" rel="noopener">Open</a>` : ''}${r.note ? ' · ' + esc(r.note) : ''}</div>`; },
  extra: r => `<button class="btn sm" data-tog="assign:${esc(r.id)}">${r.done ? 'Undo' : 'Done ✓'}</button>`});
mod('colleges', '#c-colleges', {title: 'Target colleges', add: 'Add college', empty: 'No target colleges yet.',
  fields: [['name', 'College', 'text', 1], ['div', 'Division', 'select', 0, ['D1', 'D2', 'D3', 'NAIA', 'JUCO', 'Club']], ['status', 'Status', 'select', 0, ['Discovered', 'Researching', 'Target', 'Contacted', 'Camp or visit planned', 'Coach replied', 'Follow-up needed', 'Offer', 'Not pursuing']], ['coach', 'Coach contact', 'text'], ['url', 'Program link', 'url'], ['note', 'Notes', 'textarea']],
  row: r => `<div class="t">${esc(r.name)}${sTag(r)} <span class="pill ice">${esc(r.div)}</span> <span class="pill">${esc(r.status)}</span></div><div class="m">${esc(r.coach)}${safeUrl(r.url) ? ` · <a href="${esc(safeUrl(r.url))}" target="_blank" rel="noopener">Program</a>` : ''}${r.note ? ' · ' + esc(r.note) : ''}</div>`});
mod('awards', '#c-awards', {title: 'Awards', add: 'Add award', empty: 'No awards logged yet. They are coming.',
  fields: [['name', 'Award', 'text', 1], ['date', 'Date', 'date'], ['sport', 'Sport', 'select', 0, ['Lacrosse', 'Basketball', 'School', 'Other']], ['note', 'Details', 'text']],
  sort: (a, b) => (b.date || '').localeCompare(a.date || ''),
  row: r => `<div class="t">🏆 ${esc(r.name)}</div><div class="m">${esc(r.sport)} · ${esc(fmtDate(r.date))}${r.note ? ' · ' + esc(r.note) : ''}</div>`});
mod('bsess', '#c-bsess', {title: 'Sessions', add: 'Log session', empty: 'No basketball sessions logged.',
  fields: [['date', 'Date', 'date', 1], ['type', 'Type', 'select', 0, ['Shooting', 'Ball handling', 'Pickup game', 'Team practice', 'Conditioning']], ['mins', 'Minutes', 'number'], ['note', 'Notes', 'text']],
  def: () => ({date: today()}), sort: (a, b) => b.date.localeCompare(a.date),
  row: r => `<div class="t">${esc(r.type)} · <span class="mono">${esc(r.mins || 0)} min</span></div><div class="m">${esc(fmtDate(r.date))}${r.note ? ' · ' + esc(r.note) : ''}</div>`});
mod('bgames', '#c-bgames', {title: 'Games', add: 'Add game', empty: 'No games logged.',
  fields: [['date', 'Date', 'date', 1], ['opp', 'Opponent', 'text'], ['pts', 'Pts', 'number'], ['reb', 'Reb', 'number'], ['ast', 'Ast', 'number']],
  def: () => ({date: today()}), sort: (a, b) => b.date.localeCompare(a.date),
  row: r => `<div class="t">vs ${esc(r.opp || '?')}</div><div class="m mono">${esc(r.pts || 0)} PTS · ${esc(r.reb || 0)} REB · ${esc(r.ast || 0)} AST · ${esc(fmtDate(r.date))}</div>`});
mod('plan', '#c-plan', {title: 'Plans, tasks and reminders', add: 'Add to planner', empty: 'Nothing planned. Weekend looking wide open, that.',
  fields: [['date', 'Date', 'date', 1], ['time', 'Time', 'time'], ['title', 'What', 'text', 1], ['kind', 'Type', 'select', 0, ['other', ...KINDS.slice(0, 6), 'school', 'friends', 'family']],
    ['priority', 'Priority', 'select', 0, PL_PRI], ['repeat', 'Repeats', 'select', 0, PL_REPEAT], ['remindAt', 'Remind me', 'select', 0, PL_REMIND], ['est', 'Minutes needed', 'number'], ['project', 'Project', 'text'], ['status', 'Status', 'select', 0, PL_STATUS]],
  def: () => ({date: today(), priority: 'normal', repeat: 'none', remindAt: 'none', status: 'todo'}), prep: o => planPrep(o),
  filter: r => GP.isRepeating(r) ? r.status !== 'cancelled' : (r.date >= ymd(addDays(new Date(), -1)) || (r.status !== 'done' && r.status !== 'cancelled' && r.date >= ymd(addDays(new Date(), -14)))),
  sort: (a, b) => (PL_PRI.indexOf(a.priority || 'normal') - PL_PRI.indexOf(b.priority || 'normal')) || planNextKey(a).localeCompare(planNextKey(b)),
  row: r => { const nx = GP.nextOccurrence(r, Date.now()), wait = GP.blockedBy(r, S.plan), rep = GP.isRepeating(r), st = r.status || 'todo', overdue = !rep && st !== 'done' && st !== 'cancelled' && r.date < today();
    return `<div class="t">${st === 'done' || st === 'cancelled' ? '<s>' : ''}${esc(r.title)}${st === 'done' || st === 'cancelled' ? '</s>' : ''} ${r.priority === 'high' ? '<span class="pill red">high</span>' : r.priority === 'low' ? '<span class="pill dim">low</span>' : ''}${rep ? ` <span class="pill ice">↻ ${esc(r.repeat !== 'none' && r.repeat ? r.repeat : r.recur.freq)}</span>` : ''}${st === 'doing' ? ' <span class="pill">doing</span>' : ''}${overdue ? ' <span class="pill red">overdue</span>' : ''}</div>
    <div class="m">${rep ? (nx ? 'Next ' + esc(fmtDate(nx.date)) + (nx.time ? ' · ' + esc(nx.time) : '') + (nx.moved ? ' (moved)' : '') : 'No more dates') : esc(fmtDate(r.date)) + (r.time ? ' · ' + esc(r.time) : '')} · ${esc(r.kind || 'other')}${r.remindAt && r.remindAt !== 'none' ? ' · 🔔 ' + esc(r.remindAt) : ''}${+r.est ? ' · ' + esc(r.est) + ' min' : ''}${r.project ? ' · ' + esc(r.project) : ''}${wait.length ? ' · waiting on ' + esc(wait.map(w => w.title).join(', ')) : ''}</div>`; },
  extra: r => { const rep = GP.isRepeating(r), nx = GP.nextOccurrence(r, Date.now()), st = r.status || 'todo';
    if (st === 'cancelled') return '';
    return rep ? (nx ? `<button class="btn sm" data-pl="done:${esc(r.id)}:${esc(nx.orig)}">Done ✓</button><button class="btn sm ghost" data-pl="skip:${esc(r.id)}:${esc(nx.orig)}">Skip</button>` : '')
      : `<button class="btn sm" data-pl="${st === 'done' ? 'undo' : 'done'}:${esc(r.id)}:${esc(r.date)}">${st === 'done' ? 'Undo' : 'Done ✓'}</button>${r.time && st !== 'done' && r.date >= today() ? `<button class="btn sm ghost" type="button" data-pl-cal="${esc(r.id)}" title="Add to Google Calendar">📅</button>` : ''}`; }});
mod('wbaChap', '#c-chap', {title: 'Roadmap', add: 'Add chapter', empty: 'No chapters yet.',
  fields: [['name', 'Chapter / milestone', 'text', 1], ['status', 'Status', 'select', 0, ['Idea', 'Planned', 'In progress', 'Playable', 'Done']], ['note', 'Notes', 'text']],
  row: r => `<div class="t">${esc(r.name)} <span class="pill ${r.status === 'Done' || r.status === 'Playable' ? 'green' : r.status === 'In progress' ? '' : 'dim'}">${esc(r.status)}</span></div><div class="m">${esc(r.note)}</div>`});
mod('wbaIdeas', '#c-ideas', {title: 'Ideas', add: 'Save idea', empty: 'No ideas saved yet.',
  fields: [['idea', 'Idea', 'text', 1], ['tag', 'Area', 'select', 0, ['Gameplay', 'Story', 'Art', 'Sound', 'Economy', 'Other']]],
  row: r => `<div class="t">${esc(r.idea)}</div><div class="m">${esc(r.tag)}</div>`});
mod('wbaPlay', '#c-play', {title: 'Playtest notes', add: 'Save note', empty: 'No playtests logged. Get a mate to have a go.',
  fields: [['date', 'Date', 'date'], ['who', 'Who played', 'text'], ['note', 'What happened', 'textarea', 1]],
  def: () => ({date: today()}), sort: (a, b) => (b.date || '').localeCompare(a.date || ''),
  row: r => `<div class="t">${esc(r.who || 'Playtest')} · ${esc(fmtDate(r.date))}</div><div class="m">${esc(r.note)}</div>`});
const FOODCAT = {Meal: 'foodMeal', Snack: 'foodSnack', Dessert: 'foodDessert'};
const fmtMade = d => { const x = new Date(String(d) + 'T12:00'); return isNaN(x) ? String(d || '') : x.toLocaleDateString(undefined, {weekday: 'short', month: 'short', day: 'numeric', year: x.getFullYear() === new Date().getFullYear() ? undefined : 'numeric'}); };
Object.entries(FOODCAT).forEach(([cat, key]) => mod(key, '#c-' + key, {title: cat === 'Meal' ? 'Meals' : cat === 'Snack' ? 'Snacks' : 'Desserts', add: 'Add ' + cat.toLowerCase(), empty: 'Nothing yet. Tell Golem what you made.',
  def: () => ({date: today()}), sort: (a, b) => String(b.date).localeCompare(String(a.date)),
  fields: [['name', cat, 'text', 1], ['date', 'Made on', 'date', 1], ['note', 'Notes', 'text']],
  row: r => `<div class="t">${esc(r.name)}${r.note ? ` <span class="dim">· ${esc(r.note)}</span>` : ''}</div><div class="m">Made ${esc(fmtMade(r.date))}</div>`}));
mod('recipes', '#c-recipes', {title: 'Recipe box', add: 'Add recipe', empty: 'No recipes yet. Add the first one you want to nail.',
  fields: [['name', 'Recipe', 'text', 1], ['status', 'Status', 'select', 0, ['Want to try', 'Made it', 'Perfected']], ['url', 'Recipe link', 'url'], ['time', 'Time needed', 'text'], ['ingr', 'Ingredients', 'textarea'], ['steps', 'Steps / notes', 'textarea']],
  row: r => `<div class="t">${esc(r.name)} <span class="pill ${r.status === 'Perfected' ? 'green' : r.status === 'Made it' ? 'ice' : ''}">${esc(r.status)}</span></div><div class="m">${r.time ? esc(r.time) + ' · ' : ''}${safeUrl(r.url) ? `<a href="${esc(safeUrl(r.url))}" target="_blank" rel="noopener">Recipe</a> · ` : ''}${esc((r.ingr || '').slice(0, 120))}</div>`});
mod('cars', '#c-cars', {title: 'Dream garage', add: 'Add car', empty: 'Garage is empty. What is the first car going in?',
  fields: [['car', 'Make and model', 'text', 1], ['year', 'Year', 'text'], ['why', 'Why this one', 'text'], ['url', 'Link', 'url'], ['note', 'Specs / notes', 'textarea']],
  row: r => `<div class="t">${esc(r.year)} ${esc(r.car)}</div><div class="m">${esc(r.why)}${safeUrl(r.url) ? ` · <a href="${esc(safeUrl(r.url))}" target="_blank" rel="noopener">Link</a>` : ''}${r.note ? ' · ' + esc(r.note) : ''}</div>`});
mod('vibes', '#c-vibeadd', {title: 'Add a vibe', add: 'Add vibe', empty: '',
  fields: [['name', 'Vibe name', 'text', 1], ['url', 'Apple Music playlist link', 'url', 1]],
  empty: 'Your vibes show above.', filter: () => false, prep: o => { o.c1 = '#2a2050'; o.c2 = '#0e1830'; o.links = [['Open playlist', o.url]]; }, row: () => ''});
document.addEventListener('click', e => {
  const t = e.target.closest('[data-tog]'); if (!t) return; const [k, id] = t.dataset.tog.split(':'); const r = S[k].find(x => x.id === id);
  if (r) { r.done = !r.done; save(k); if (r.done) toast(+S.settings.sass > 1 ? 'Done! Look at you, being responsible.' : 'Marked done.'); }
});
$('#afilter').onchange = render;

/* ---------- training ---------- */
function tickItem(it) {
  const ex = doneLog(it.key);
  if (it.plan) { const p = S.plan.find(x => 'p' + x.id === it.key); if (p) { GP.completeOcc(p, it.occ || p.date, Date.now(), !!ex); save('plan'); } }
  if (ex) S.logs = S.logs.filter(l => l !== ex);
  else { const n = (it.what.match(/(\d+)\s*(reps|shots|clamps)/i) || [])[1]; S.logs.push({id: uid(), date: today(), kind: it.kind, what: it.what.split('·')[0].trim(), amount: n ? +n : '', note: '', src: it.key}); toast(['Lovely stuff.', 'Get in!', 'Proper graft, that.', 'Ticked. Keep going.'][Math.floor(Math.random() * 4)]); }
  save('logs');
}
$('#logf').kind.innerHTML = KINDS.map(k => `<option value="${k}">${KL[k]}</option>`).join('');
$('#logf').date.value = today();
$('#logf').onsubmit = e => { e.preventDefault(); const f = e.target; S.logs.push({id: uid(), date: f.date.value, kind: f.kind.value, what: f.what.value.trim(), amount: f.amount.value ? +f.amount.value : '', note: f.note.value.trim()}); f.what.value = f.amount.value = f.note.value = ''; save('logs'); toast('Logged.'); };
$('#tournf').onsubmit = e => { e.preventDefault(); const f = e.target; const E = f.elements; S.tourn.push({id: uid(), name: E.name.value.trim(), date: E.date.value, loc: E.loc.value.trim(), note: E.note.value.trim()}); f.reset(); save('tourn'); toast('Tournament added. Ramp plan is ready.'); };
document.addEventListener('click', async e => {
  const td = e.target.closest('[data-tdel]'); if (td && await ask('Delete tournament?', '', 'Delete')) { S.tourn = S.tourn.filter(t => t.id !== td.dataset.tdel); save('tourn'); }
  const ld = e.target.closest('[data-ldel]'); if (ld) { S.logs = S.logs.filter(l => l.id !== ld.dataset.ldel); save('logs'); }
  const ck = e.target.closest('[data-ck]'); if (ck) { const it = todayItems().find(i => i.key === ck.dataset.ck); if (it) tickItem(it); }
});
function renderPlans() {
  const blocks = [['types', '1', 'Type 1 · Practice day'], ['types', '2', 'Type 2 · Picked up early'], ['types', '3', 'Type 3 · Bus day'], ['types', 'W', 'Weekend'], ['days', '4', 'Every Thursday (extra)'], ['days', '5', 'Every Friday (extra)']];
  $('#plans').innerHTML = blocks.map(([g, k, n]) => `<label>${n}<textarea data-plan="${g}:${k}" rows="4">${esc((S.plans[g][k] || []).map(r => r.join(' | ')).join('\n'))}</textarea></label>`).join('');
}
function savePlans() {
  $$('[data-plan]').forEach(t => { const [g, k] = t.dataset.plan.split(':'); S.plans[g][k] = t.value.split('\n').map(l => l.split('|').map(s => s.trim())).filter(r => r[0] || r[1]).map(r => [r[0] || 'Today', r[1] || r[0], KINDS.includes(r[2]) ? r[2] : 'other']); });
  save('plans'); toast('Day plans saved.');
}

/* ---------- highlights ---------- */
let assets = null;
$('#hif').onsubmit = async e => {
  e.preventDefault(); const f = e.target, E = f.elements, file = E.file.files[0], o = {id: uid(), title: E.title.value.trim(), date: E.date.value, url: E.url.value.trim(), note: E.note.value.trim()};
  if (file) {
    if (!assets) { toast('Uploads are not available here. Use a link instead.'); return; }
    try { toast('Uploading…'); const a = await assets.upload(file); o.asset = a.id; o.type = (a.contentType || file.type || '').split('/')[0]; } catch (err) { toast('Upload failed. Try a link instead.'); return; }
  }
  S.highs.push(o); f.reset(); save('highs'); toast('Highlight saved. Scouts, take note.');
};
function renderHighs() {
  const h = S.highs.slice().sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  $('#highs').innerHTML = h.length ? h.map(r => `<div class="panel"><div class="t" style="font-weight:600">${esc(r.title)}</div><div class="dim">${esc(fmtDate(r.date))}</div>${r.asset ? (r.type === 'video' ? `<video class="media" controls preload="metadata" src="/_blob/${encodeURIComponent(r.asset)}"></video>` : `<img class="media" alt="${esc(r.title)}" src="/_blob/${encodeURIComponent(r.asset)}">`) : ''}${r.note ? `<p class="muted" style="margin:8px 0 0;font-size:14px">${esc(r.note)}</p>` : ''}<div class="row" style="margin-top:10px">${safeUrl(r.url) ? `<a class="btn sm" href="${esc(safeUrl(r.url))}" target="_blank" rel="noopener">Watch</a>` : ''}<button class="btn sm ghost danger" data-del="highs:${esc(r.id)}">Delete</button></div></div>`).join('') : '<div class="empty" style="grid-column:1/-1">No highlights yet. Paste an Instagram link or upload a clip.</div>';
}

/* ---------- WBA ---------- */
const BUILDS = [['Life in the Hedge', 'Main game · Ch.1 College', 'https://claude.ai/artifact/F2sPMzYXazK3nK7nWitZG6'], ['Trading Module', 'Pixel trading challenge', 'https://claude.ai/artifact/QFFENwYRFUcSxwxTpTz6hM'], ['Character Select Test', 'Look and strengths picker', 'https://claude.ai/artifact/Bd4Fou6mTaQf6YX8no4dBs'], ['Offer Selection', 'Internship offers screen', 'https://claude.ai/artifact/1BMGJABxhuaSd3nHXVpfwG']];
$('#builds').innerHTML = BUILDS.map(b => `<div class="it"><div><div class="t">${b[0]}</div><div class="m">${b[1]}</div></div><a class="btn sm" href="${b[2]}" target="_blank" rel="noopener">Open</a></div>`).join('');
$('#wtf').onsubmit = e => { e.preventDefault(); S.wbaTasks.push({id: uid(), t: e.target.t.value.trim(), s: 'todo'}); e.target.reset(); save('wbaTasks'); };
document.addEventListener('click', e => { const m = e.target.closest('[data-mv]'); if (!m) return; const [id, s] = m.dataset.mv.split(':'); const t = S.wbaTasks.find(x => x.id === id); if (t) { t.s = s; save('wbaTasks'); if (s === 'done') toast('Shipped it. Hedge fund tycoon behaviour.'); } });
function renderBoard() {
  const cols = [['todo', 'To do'], ['doing', 'Doing'], ['done', 'Done']];
  $('#board').innerHTML = cols.map(([s, n], i) => { const ts = S.wbaTasks.filter(t => t.s === s); return `<div class="col"><h3>${n} · ${ts.length}</h3>${ts.map(t => `<div class="card">${esc(t.t)}${sTag(t)}<div class="row">${i > 0 ? `<button class="btn sm ghost" data-mv="${esc(t.id)}:${cols[i - 1][0]}">←</button>` : ''}${i < 2 ? `<button class="btn sm" data-mv="${esc(t.id)}:${cols[i + 1][0]}">${cols[i + 1][1]} →</button>` : ''}<button class="btn sm ghost danger" data-del="wbaTasks:${esc(t.id)}" aria-label="Delete">✕</button></div></div>`).join('')}</div>`; }).join('');
}

/* ---------- music ---------- */
function renderVibes() {
  if (!$('#vibes')) return;
  $('#vibes').innerHTML = S.vibes.map(v => `<div class="vibe" style="--c1:${/^#[0-9a-f]{6}$/i.test(v.c1) ? v.c1 : '#222'};--c2:${/^#[0-9a-f]{6}$/i.test(v.c2) ? v.c2 : '#111'}"><div class="row" style="justify-content:space-between"><h2>${esc(v.name)}</h2><button class="btn sm ghost" data-del="vibes:${esc(v.id)}" aria-label="Remove vibe">✕</button></div><p class="muted" style="margin:4px 0 0;font-size:13px">Opens in Apple Music</p><div class="links">${(v.links || []).filter(l => safeUrl(l[1])).map(l => `<a href="${esc(safeUrl(l[1]))}" target="_blank" rel="noopener">▶ ${esc(l[0])}</a>`).join('')}</div></div>`).join('');
}

/* ---------- planner week ---------- */
let wkOff = 0;
function calOn(d) { return cal.events.filter(e => e.day === ymd(d)); }
function renderWeek() {
  const s = addDays(weekStart(), wkOff * 7);
  $('#week').innerHTML = [...Array(7)].map((_, i) => {
    const d = addDays(s, i), k = ymd(d), t = dayType(d);
    const items = [...calOn(d).map(e => `<div class="e cal">${esc(e.time)} ${esc(e.title)}</div>`), ...planOn(d).map(({p, o}) => `<div class="e${o.done ? ' dim' : ''}">${esc(o.time || '')} ${esc(p.title)}${GP.isRepeating(p) ? ' ↻' : ''}${o.done ? ' ✓' : ''}</div>`), ...todayItems(d).filter(x => !x.plan && !x.ramp && x.key[0] !== 'c').map(x => `<div class="e dim">${esc(x.what)}</div>`)];
    return `<div class="day${k === today() ? ' today' : ''}"><div class="dh"><span>${DOW[d.getDay()]} ${d.getDate()}</span><span>${t === 'W' ? 'WKND' : t === 'O' ? 'OFF' : 'T' + t}</span></div>${items.join('') || '<div class="dim">Free</div>'}</div>`;
  }).join('');
  $('#calstat').textContent = cal.state === 'ok' ? `Calendar synced ${fmtTime(cal.at)}` : cal.state === 'loading' ? 'Syncing…' : cal.state === 'err' ? 'Calendar not reachable: ' + cal.err : cal.state === 'none' ? 'Google Calendar not connected' : '';
}

/* ---------- Google Calendar via connector ---------- */
let mcp = null;
function findArr(o, test, depth = 0) {
  if (!o || depth > 5) return null; if (typeof o === 'string') { try { return findArr(JSON.parse(o), test, depth + 1); } catch (e) { return null; } }
  if (Array.isArray(o)) { if (o.some(test)) return o; for (const x of o) { const r = findArr(x, test, depth + 1); if (r) return r; } return null; }
  if (typeof o === 'object') for (const k in o) { const r = findArr(o[k], test, depth + 1); if (r) return r; } return null;
}
async function callCal(tool, input) {
  logUse('Google Calendar', 'Read (' + tool + ')', 'Golem app', tool === 'list_events' ? 'Calendar events' : 'Calendar list');
  const r = await mcp.callTool('Google Calendar', tool, input);
  return r && r.payload !== undefined ? r.payload : r;
}
async function syncCal() {
  if (!mcp) { cal.state = 'none'; render(); return; }
  cal.state = 'loading'; render();
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Los_Angeles';
  const from = addDays(weekStart(), -7), to = addDays(weekStart(), 280), loc = d => ymd(d) + 'T00:00:00';
  const all = [], stat = [];
  const cals = (S.settings.cals || []).filter(c => c && c[1]);
  try { const cl = await callCal('list_calendars', {}); (findArr(cl, x => x && typeof x === 'object' && x.id) || []).forEach(c => { if (!cals.some(x => x[1] === c.id) && !/holiday|contacts|weather/i.test(c.id)) cals.push([String(c.summaryOverride || c.summary || c.id).slice(0, 40), String(c.id)]); }); } catch (e) {}
  if (!cals.length) cals.push(['Main', '']);
  for (const [name, id] of cals) {
    try {
      const inp = {orderBy: 'startTime', pageSize: 250, startTime: loc(from), endTime: loc(to), timeZone: tz}; if (id) inp.calendarId = id;
      let evs = [], tok = null, pg = 0;
      do { if (tok) inp.pageToken = tok; const p = await callCal('list_events', inp); const pp = typeof p === 'string' ? (() => { try { return JSON.parse(p); } catch (e) { return {}; } })() : (p || {});
        evs = evs.concat(findArr(p, x => x && typeof x === 'object' && (x.summary !== undefined || x.start)) || []); tok = pp.nextPageToken || null; pg++; } while (tok && pg < 8);
      evs.forEach(ev => {
        if (ev.status === 'cancelled') return;
        const st = ev.start && (ev.start.dateTime || ev.start.date) || ev.startTime || ev.start; if (!st || typeof st !== 'string') return;
        const allDay = /^\d{4}-\d{2}-\d{2}$/.test(st), dt = allDay ? parseYmd(st) : new Date(st); if (isNaN(dt)) return;
        const en = ev.end && (ev.end.dateTime || ev.end.date); const days = allDay && en ? Math.max(1, Math.round((parseYmd(en) - dt) / 864e5)) : 1;
        for (let k = 0; k < Math.min(days, 21); k++) { const dd = addDays(dt, k); all.push({k, span: days, key: String(ev.id || uid()).slice(-24) + k, title: String(ev.summary || '(No title)'), at: allDay ? dd : dt, day: ymd(allDay ? dd : dt), time: allDay ? 'All day' : fmtTime(dt), allDay, loc: String(ev.location || ''), cal: name, made: ev.created && !isNaN(new Date(ev.created)) ? ymd(new Date(ev.created)) : '',
          id: String(ev.id || ''), calId: id || '', end: !allDay && en && !isNaN(new Date(en)) ? new Date(en) : null, free: ev.transparency === 'transparent', declined: Array.isArray(ev.attendees) && ev.attendees.some(a => a && a.self && a.responseStatus === 'declined')}); }
      });
      stat.push([name, 'ok', evs.length]);
    } catch (e) { stat.push([name, 'err', (e && (e.code || e.message)) || 'error']); }
  }
  const seen = new Set(); cal.events = all.filter(e => { const k = e.title + e.at.getTime(); if (seen.has(k)) return false; seen.add(k); return true; }).sort((a, b) => a.at - b.at);
  cal.stat = stat; cal.at = new Date();
  if (stat.some(x => x[1] === 'ok')) cal.state = 'ok'; else { cal.state = 'err'; cal.err = stat.map(x => x[0] + ': ' + x[2]).join('; '); }
  render();
}

/* ---------- AI and memory go through the shell ---------- */
let tts = null;
async function golemGeminiText(prompt, opts = {}) {
  const image = opts.images?.[0] ? await new Promise((resolve, reject) => {
    const reader = new FileReader(); reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Could not read the image.')); reader.readAsDataURL(opts.images[0]);
  }) : '';
  return golemShell.ask(String(prompt), {image, signal: opts.signal, onText: text => opts.onText?.({text})});
}
async function geminiJson(prompt, opts = {}) {
  const r = await golemGeminiText(prompt, opts);
  const text = String(r.text || '').trim().replace(/^\x60\x60\x60(?:json)?\s*/i, '').replace(/\s*\x60\x60\x60$/, '');
  try { return JSON.parse(text); } catch { throw Object.assign(new Error('The AI returned something Golem could not read.'), {code: 'invalid_json'}); }
}
function golemMemory() { try { return golemStorage.getItem('golem.memory') || ''; } catch (_) { return ''; } }
function golemSystemMemory() { try { return golemStorage.getItem('golem.system.memory') || ''; } catch (_) { return ''; } }
function persistGolemMemory(value) { golemStorage.setItem('golem.memory', value); }
function persistGolemSystemMemory(value) { golemStorage.setItem('golem.system.memory', value); }
function renderMemoryTree() {
  const root = $('#memory-tree-root');
  if (!root || !window.GolemMemoryView) return;
  window.GolemMemoryView.mount(root, {
    get: scope => scope === 'system' ? golemSystemMemory() : golemMemory(),
    change: async (scope, index, action) => {
      const lines = (scope === 'system' ? golemSystemMemory() : golemMemory()).split('\n').map(x=>x.trim()).filter(Boolean);
      if (!Number.isInteger(index) || index < 0 || index >= lines.length) return;
      if (action === 'Edit') {
        const next = await window.GolemMemoryView.edit(lines[index]);
        if (!next) return;
        lines[index] = next.text;
      } else {
        if (!confirm('Delete this memory?')) return;
        lines.splice(index, 1);
      }
      if (scope === 'system') persistGolemSystemMemory(lines.join('\n'));
      else persistGolemMemory(lines.join('\n'));
      toast(action === 'Edit' ? 'Memory updated.' : 'Memory deleted.');
    }
  });
}
$('#memory-tree-back').onclick = () => golemShell.open('knowledge');
$('#memory-tree-refresh').onclick = renderMemoryTree;
$('#memory-tree-add').onclick = async () => {
  const next=await window.GolemMemoryView.edit('',true);
  if(!next) return;
  const system=next.kind==='system';
  const lines=(system?golemSystemMemory():golemMemory()).split('\n').map(x=>x.trim()).filter(Boolean);
  lines.push(next.text);
  if(system) persistGolemSystemMemory(lines.join('\n')); else persistGolemMemory(lines.slice(-10000).join('\n'));
  renderMemoryTree(); toast('Memory added.');
};
const aiJson = (prompt, opts) => geminiJson(prompt, opts);
/* Chat lives in the shell. Everything on the classic Home that used to talk to Golem opens a chat there. */
function sendGolem(text) { text = String(text || '').trim(); if (text) golemShell.openChat(text); }
$('#cmd').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); $('#cmdf').requestSubmit(); } });
$('#cmdf').onsubmit = e => { e.preventDefault(); const box = $('#cmd'), v = box.value; if (!v.trim()) return; box.value = ''; sendGolem(v); };
$('#mic').onclick = () => golemShell.voice();
$('#computer-mode').onclick = () => golemShell.open('computer');
$('#orb').onclick = () => $('#cmd').focus();
const CHIPS = ['Plan my afternoon', "What's due this week?", 'How should I train today?', 'Plan my Saturday'];
$('#chips').innerHTML = CHIPS.map(c => `<button type="button">${c}</button>`).join('');
document.addEventListener('click', e => { if (e.target.closest('[data-plan-day]')) sendGolem("It's a day off school today. Plan my day: fit in training, anything due, and some downtime. Use my calendar and planner."); });
$('#chips').onclick = e => { const b = e.target.closest('button'); if (b) sendGolem(b.textContent); };
$('#speak').onclick = () => golemShell.speak($$('#h-ins p').map(p => p.textContent).join(' '));

/* ---------- day type picker ---------- */
$('#dtpick').onclick = e => {
  const b = e.target.closest('button'); if (!b) return; const k = today();
  if (b.dataset.dt === 'auto' || S.settings.override[k] === b.dataset.dt) delete S.settings.override[k]; else S.settings.override[k] = b.dataset.dt;
  for (const d in S.settings.override) if (d < ymd(addDays(new Date(), -14))) delete S.settings.override[d];
  save('settings');
};

/* ---------- settings ---------- */
function fillSettings() {
  const f = $('#setf'), st = S.settings; ['nick', 'canvas', 'ball', 'skin', 'accent', 'sass'].forEach(k => f[k].value = st[k] || '');
  $('#calsin').value = (st.cals || []).map(c => c.join(' | ')).join('\n');
}
$('#setf').onsubmit = e => {
  e.preventDefault(); const f = e.target, st = S.settings; ['nick', 'canvas', 'ball', 'skin', 'accent', 'sass'].forEach(k => st[k] = f[k].value.trim());
  st.cals = $('#calsin').value.split('\n').map(l => l.split('|').map(x => x.trim())).filter(r => r[0]).map(r => r.length > 1 ? [r[0], r[1]] : [r[0], r[0]]); save('settings'); toast('Settings saved.'); syncCal();
};
function applyLook() {
  const st = S.settings, r = document.documentElement; if (!st.sunset) { st.sunset = 1; if (!st.accent || st.accent === 'amber' || st.accent === 'red') st.accent = 'sunset'; } r.dataset.skin = st.skin; r.dataset.accent = st.accent;
  const B = {white: ['#f1f3f8', '#c9d0de', '#7f8aa3'], orange: ['#ffb066', '#f07a1a', '#8a3a05'], yellow: ['#fff1a0', '#f2d64b', '#8a7410'], navy: ['#5b7bb8', '#2a4378', '#0f1d3a']}[st.ball] || [];
  const b = $('#ball'); ['--b1', '--b2', '--b3'].forEach((v, i) => b.style.setProperty(v, B[i] || null));
}
function renderSys() {
  const rows = [['Saving to', 'Encrypted storage on this PC'],
    ['Google Calendar', {ok: 'Connected · read only', loading: 'Syncing…', err: 'Error: ' + cal.err, none: 'Not connected. Connect Google in Settings > Connections.', off: 'Waiting…'}[cal.state]],
    ...(cal.stat || []).map(x => ['· ' + x[0], x[1] === 'ok' ? `Reading (${x[2]} events)` : 'Can\'t read it: ' + x[2]]),
    ['Canvas', (cal.events.some(e => /canvas/i.test(e.cal)) ? 'Live: read from your Canvas calendar in Google Calendar every time Golem syncs.' : canvas.at ? `Assignments imported ${canvas.at.toLocaleDateString()} (${canvas.items.length}). Live sync once the Canvas calendar shows up in the connected Google account.` : 'Not connected yet.') + (unlocks.at ? ' Available-after dates last checked ' + unlocks.at.toLocaleString(undefined, {weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit'}) + '.' : '')], ['Email briefings', 'Not set up yet. Planned for 7:50, 10:45, 12:55 and 3:00 PM.'], ['Apple Music', 'Opens links only. Golem cannot play or control music.'], ['Version', 'Golem 1.0']];
  $('#sys').innerHTML = rows.map(r => `<dt>${r[0]}</dt><dd>${esc(r[1])}</dd>`).join('');
}
const json = () => JSON.stringify(Object.assign({golem: 1, exported: new Date().toISOString()}, S), null, 2);
let downloads = null;
async function doImport(txt) {
  let o; try { o = JSON.parse(txt); } catch (e) { toast('That is not valid JSON.'); return; }
  if (!o || typeof o !== 'object' || !KEYS.some(k => k in o)) { toast('That does not look like a Golem backup.'); return; }
  if (!await ask('Replace everything?', '<p class="muted">Your current Golem data will be replaced with the backup.</p>', 'Import')) return;
  S = merge(o); fresh = true; save(); toast('Backup imported.');
}
$('#impfile').onchange = async e => { const f = e.target.files[0]; if (f) doImport(await f.text()); e.target.value = ''; };
document.addEventListener('click', async e => {
  const a = e.target.closest('[data-act]'); if (!a) return; const act = a.dataset.act;
  if (act === 'savePlans') savePlans();
  if (act.startsWith('wk')) { wkOff = act === 'wk0' ? 0 : wkOff + +act.slice(2); renderWeek(); }
  if (act === 'calSync') syncCal();
  if (act === 'clearSamples') { KEYS.forEach(k => { if (Array.isArray(S[k])) S[k] = S[k].filter(r => !r.sample); }); save(...KEYS); toast('Samples cleared. All yours now.'); }
  if (act === 'resetAll' && await ask('Erase everything?', '<p class="muted">This wipes the lists on these tabs. Your chats, memory and connections stay. Download a backup first if you might want it.</p>', 'Erase')) { S = DEFAULTS(); KEYS.forEach(k => { if (Array.isArray(S[k]) && k !== 'vibes') S[k] = S[k].filter(r => !r.sample); }); fresh = true; save(); }
  if (act === 'copyJson') { try { await navigator.clipboard.writeText(json()); toast('Copied. Paste it somewhere safe.'); } catch (err) { toast('Copy was blocked here.'); } }
  if (act === 'export') { if (!downloads) { toast('Downloads not available here. Use Copy JSON.'); return; } try { await downloads.save({filename: 'golem-backup-' + today() + '.json', data: json()}); } catch (err) { toast('Download cancelled or blocked. Try Copy JSON.'); } }
  if (act === 'pasteImp' && await ask('Paste backup JSON', '<textarea id="impt" rows="8" placeholder="{ … }"></textarea>', 'Import')) doImport($('#impt').value);
});

/* ---------- render ---------- */
function renderHome() {
  const now = new Date(), h = now.getHours(), nick = S.settings.nick || 'Big bro', t = dayType();
  $('#h-greet').innerHTML = `${h < 5 ? 'Up late' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'}, <span>${esc(nick)}.</span>`;
  $('#h-sub').textContent = now.toLocaleDateString(undefined, {weekday: 'long'}) + ' · ' + DTN[t];
  const items = todayItems(), left = items.filter(i => !doneLog(i.key) && !i.ramp), due = openAssign().filter(a => hoursTo(a.due) >= -24).length;
  $('#h-line').textContent = (S.settings.override[today()] ? '' : (t === 'W' ? '' : `Golem's call: ${t === 'O' ? 'day off' : 'Type ' + t}. ${inferDay().why} `)) + (left.length ? `${left.length} training item${left.length > 1 ? 's' : ''} left today${due ? ` and ${due} assignment${due > 1 ? 's' : ''} open. Let's get ahead of them.` : '. Crack on.'}` : due ? `Training's done. ${due} assignment${due > 1 ? 's' : ''} open, perfect time to get ahead.` : 'Training done, nothing urgent. Proper result.');
  if (bedtime()) $('#h-line').textContent = bedLine(S.settings.nick || 'Big bro');
  const inf = inferDay(), ov = S.settings.override[today()];
  $('#dtpick').innerHTML = ['1', '2', '3', 'O'].map(k => `<button data-dt="${k}" class="${t === k ? 'on' : ''}" aria-pressed="${t === k}" title="${k === 'O' ? 'Day off school' : 'Type ' + k}">${k === 'O' ? 'OFF' : 'T' + k}</button>`).join('') + (ov ? '<button data-dt="auto" title="Let Golem decide">AUTO</button>' : '');
  $('#dtname').textContent = (t === 'W' ? 'Weekend' : DTN[t]) + (ov ? ' · you set this' : ' · Golem\'s call');
  const st = streak(); $('#streak').textContent = st + (st === 1 ? ' day' : ' days'); $('#streakb').textContent = 'Best: ' + bestStreak();
  $('#wk').textContent = logsThisWeek().length;
  const nxt = cal.events.find(e => e.allDay ? e.day >= today() : e.at > now), np = S.plan.map(p => { const o = GP.nextOccurrence(p, now.getTime()); return o && p.status !== 'done' && o.date + 'T' + (o.time || '23:59') >= ymd(now) + 'T' + pad(h) + ':' + pad(now.getMinutes()) ? {title: p.title, date: o.date, time: o.time} : null; }).filter(Boolean).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))[0];
  if (nxt) { $('#nk').textContent = 'Next up · ' + (nxt.day === today() ? nxt.time : fmtDate(nxt.day)); $('#nv').textContent = nxt.title; const m = Math.round((nxt.at - now) / 6e4); $('#ns').textContent = nxt.allDay ? 'All day' : m < 60 ? `in ${m} min` : m < 1440 ? `in ${Math.floor(m / 60)}h ${m % 60}m` : fmtDate(nxt.day); }
  else if (np) { $('#nk').textContent = 'Next up · ' + (np.date === today() ? (np.time || 'today') : fmtDate(np.date)); $('#nv').textContent = np.title; $('#ns').textContent = 'From your planner'; }
  else { $('#nk').textContent = 'Next up'; $('#nv').textContent = 'Nothing booked'; $('#ns').textContent = cal.state === 'ok' ? 'Calendar is clear' : 'Add plans or sync calendar'; }
  $('#h-tl').innerHTML = (t === 'O' ? '<div class="panel" style="margin-bottom:10px"><div style="font-weight:600">Day off school</div><p class="muted" style="margin:4px 0 10px;font-size:14px">Here\'s a day-off plan with real times. Want it different? Tell Golem and it\'ll rejig them.</p><div class="row"><button class="btn sm pri" data-plan-day>Plan my day with Golem</button><a class="btn sm" href="#planner">Open planner</a></div></div>' : '') + (items.length ? items.map(i => { const d = doneLog(i.key); return `<div class="tl${d ? ' done' : ''}${i.ramp ? ' ramp' : ''}"><span class="tm">${esc(i.tm)}</span>${i.ramp ? '<span></span>' : `<button class="ck" data-ck="${esc(i.key)}" aria-label="${d ? 'Undo' : 'Mark done'}: ${esc(i.what)}"></button>`}<span class="nm">${esc(i.what)}</span><span class="tg">${i.ramp ? '' : d ? 'done' : esc(KL[i.kind] || '')}</span></div>`; }).join('') : '');
  { const tr = items.filter(i => !i.ramp), dn = tr.filter(i => doneLog(i.key)).length, f = tr.length ? dn / tr.length : 0;
    const C = 2 * Math.PI * 160, L = f * C;
    $('#gauge').innerHTML = `<defs><linearGradient id="sdg" x1="0" x2="1"><stop offset="0" stop-color="#ffd27a"/><stop offset="1" stop-color="#ff4f8b"/></linearGradient></defs>`
      + `<circle cx="260" cy="260" r="205" fill="none" stroke="#fff3ea" stroke-width=".6" stroke-dasharray="2 8" opacity=".45"/>`
      + `<ellipse cx="260" cy="260" rx="250" ry="70" fill="none" stroke="#ff7a59" stroke-width="1.2" opacity=".55" transform="rotate(-18 260 260)"/>`
      + `<ellipse cx="260" cy="260" rx="215" ry="50" fill="none" stroke="#ffd27a" stroke-width=".8" opacity=".4" transform="rotate(-18 260 260)"/>`
      + `<circle cx="260" cy="260" r="160" fill="none" stroke="url(#sdg)" stroke-width="1.5" opacity=".7"/>`
      + (f > 0 ? `<circle cx="260" cy="260" r="160" fill="none" stroke="#ffd27a" stroke-width="5" stroke-linecap="round" stroke-dasharray="${L.toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 260 260)"/>` : '');
    $('#orb').title = tr.length ? `Today's training: ${dn} of ${tr.length} done` : 'Talk to Golem'; }
  const nt = nextTourn(), r = rampFor(nt);
  $('#h-tourn').innerHTML = nt ? `<div class="sh" style="margin-bottom:6px"><h3>Next tournament</h3>${r.week ? '<span class="pill">Ramp active</span>' : `<span class="pill dim">Ramp starts ${esc(fmtDate(ymd(addDays(parseYmd(nt.date), -21))))}</span>`}</div><div style="font-size:16px;font-weight:600">${esc(nt.name)}${sTag(nt)}</div><div class="dim">${esc(nt.loc || 'Location TBC')} · ${esc(fmtDate(nt.date))}</div><div class="cd"><b>${r.n}</b><span class="muted">${r.n === 1 ? 'day' : 'days'} out${r.week ? ` · ramp day ${21 - r.n} of 21` : ''}</span></div>${rampBar(r.n)}` : `<div class="sh"><h3>Next tournament</h3></div><p class="muted" style="margin:0">None booked. <a href="#lacrosse">Add one</a> and Golem builds the 3-week ramp.</p>`;
  const allOpen = openAssign(), due5 = allOpen.slice(0, 6);
  $('#h-due').innerHTML = due5.length ? due5.map(a => { const hh = hoursTo(a.due); return `<div class="it"><div><div class="t">${esc(a.title)}${sTag(a)}${newTag(a)}${mathTests().some(t => t.id === a.id) ? ' <span class="pill red">Study</span>' : ''}</div><div class="m">${esc(a.course)}${spotted(a) ? ' · ' + esc(spotted(a)) : ''}</div></div><div class="due ${hh < 24 ? 'hot' : hh < 72 ? 'warm' : 'ok'}">${a.due ? (hh < 0 ? 'OVERDUE' : esc(new Date(a.due).toLocaleDateString(undefined, {weekday: 'short'}).toUpperCase()) + '<br>' + esc(fmtTime(new Date(a.due)))) : 'NO DATE'}</div></div>`; }).join('') + (allOpen.length > 6 ? `<a class="link" href="#school" style="margin-top:8px">+ ${allOpen.length - 6} more in School</a>` : '') : '<div class="empty">Nothing to do. Enjoy it while it lasts.</div>';
  const nextE = cal.events.filter(e => e.allDay ? e.day >= today() : e.at > now).slice(0, 1)[0];
  $('#h-next').innerHTML = nextE ? `<div class="next"><div class="w">${esc(nextE.day === today() ? 'Today' : fmtDate(nextE.day))} · ${esc(nextE.time)}</div><div class="x">${esc(nextE.title)}</div>${nextE.loc ? `<div class="muted" style="font-size:13px">${esc(nextE.loc)}</div>` : ''}<div class="dim" style="font-size:12px;margin-top:4px">● Google Calendar</div></div>` : `<div class="empty">${cal.state === 'ok' ? 'No upcoming calendar events.' : cal.state === 'loading' ? 'Checking your calendars…' : 'Calendar not connected. <button class="link" data-act="calSync">Try sync</button>'}</div>`;
  const tc = S.colleges.length, emailed = S.colleges.filter(c => !['Discovered', 'Researching', 'Target', 'Not pursuing'].includes(c.status)).length;
  $('#h-rec').innerHTML = `<div class="it"><div><div class="t">Target colleges</div><div class="m">${emailed} in contact</div></div><div class="due ok">${tc} ${tc === 1 ? 'school' : 'schools'}</div></div><div class="it"><div><div class="t">Highlights · awards</div><div class="m">Add from Instagram or upload</div></div><div class="due ok">${S.highs.length} · ${S.awards.length}</div></div>`;
  $('#h-ins').innerHTML = insights().map(p => `<p>${esc(p)}</p>`).join('');
}
function rampBar(n) { const done = Math.max(0, Math.min(21, 21 - n)); return `<div class="ramp">${[...Array(21)].map((_, i) => `<i class="${i < done - 1 ? 'p' : i === done - 1 ? 'x' : ''}"></i>`).join('')}</div><div class="rampl"><span>Ramp start</span><span>Game day</span></div>`; }
function renderLax() {
  const ls = S.logs.slice().sort((a, b) => b.date.localeCompare(a.date) || 0).slice(0, 30);
  $('#logs').innerHTML = ls.length ? ls.map(l => `<div class="it"><div><div class="t">${esc(l.what || KL[l.kind])}${l.amount ? ` · <span class="mono">${esc(l.amount)}</span>` : ''}</div><div class="m">${esc(KL[l.kind] || l.kind)} · ${esc(fmtDate(l.date))}${l.note ? ' · ' + esc(l.note) : ''}</div></div><button class="btn sm ghost danger" data-ldel="${esc(l.id)}" aria-label="Delete">✕</button></div>`).join('') : '<div class="empty">No sessions yet. Tick them off on Home or log one here.</div>';
  const since = ymd(addDays(new Date(), -6)), w = S.logs.filter(l => l.date >= since), by = KINDS.map(k => [k, w.filter(l => l.kind === k).length]).filter(x => x[1]), mx = Math.max(1, ...by.map(x => x[1]));
  $('#bars').innerHTML = by.length ? by.map(([k, n]) => `<div class="b"><span>${KL[k]}</span><span><i style="width:${n / mx * 100}%"></i></span><span>${n}</span></div>`).join('') : '<div class="empty">Nothing in the last 7 days.</div>';
  $('#tot7').textContent = w.length + ' sessions';
  const ts = allTourn().sort((a, b) => a.date.localeCompare(b.date));
  $('#tourns').innerHTML = ts.length ? ts.map(t => { const n = daysUntil(t.date), r = rampFor(t); return `<div class="panel"><div class="sh"><div><h2>${esc(t.name)}${sTag(t)}</h2><div class="dim">${esc(fmtDate(t.date))} · ${esc(t.loc || 'Location TBC')}${t.note ? ' · ' + esc(t.note) : ''}</div></div><div class="row"><span class="pill ${n < 0 ? 'dim' : r.week ? '' : 'ice'}">${n < 0 ? 'Played' : n === 0 ? 'Today' : n + ' days'}</span>${t.fromCal ? '<span class="pill ice">From calendar</span>' : `<button class="btn sm ghost danger" data-tdel="${esc(t.id)}">Delete</button>`}</div></div>${n >= 0 ? rampBar(Math.min(n, 21)) + `<div class="grid3" style="margin-top:14px">${RAMP_PLAN.map((p, i) => { const ws = ymd(addDays(parseYmd(t.date), -21 + i * 7)); return `<div style="${r.week === i + 1 ? 'border-left:3px solid var(--amber);padding-left:10px' : 'padding-left:13px'}"><div style="font-weight:600">${p[0]}</div><div class="dim mono">from ${esc(fmtDate(ws))}</div><p class="muted" style="font-size:14px;margin:6px 0 0">${p[1]}</p></div>`; }).join('')}</div>` : ''}</div>`; }).join('') : '<div class="empty">No tournaments yet.</div>';
}
function renderCalAssign() {
  const list = calAssign().sort((a, b) => a.due.localeCompare(b.due)), f = $('#afilter').value, rows = list.filter(r => f === 'all' || (f === 'done' ? r.done : !r.done));
  const names = (cal.stat || []).filter(x => x[1] === 'ok').map(x => x[0]).join(', ');
  $('#c-calassign').innerHTML = `<div class="panel"><div class="sh"><h3>From Canvas and your calendars</h3><span class="dim">${rows.length}</span></div><p class="dim" style="margin:0 0 8px">${canvas.at ? 'Canvas last read ' + esc(canvas.at.toLocaleString(undefined, {weekday: 'short', hour: 'numeric', minute: '2-digit'})) + '. ' : ''}${cal.state === 'ok' ? 'Anything on ' + esc(names || 'your calendars') + ' that looks like homework, a quiz, a test or something due. Added automatically.' : 'Calendars not connected yet, so nothing to pull in.'}</p><div class="list">${rows.length ? rows.map(r => { const h = hoursTo(r.due); return `<div class="it"><div><div class="t">${r.done ? '<s>' : ''}${esc(r.title)}${r.done ? '</s>' : ''}${newTag(r)}${unlockTag(r)}</div><div class="m">${esc(r.course)}${spotted(r) ? ' · ' + esc(spotted(r)) : ''}${r.done && r.canvasDone ? ' · <span style="color:var(--green)">✓ Submitted on Canvas</span>' : ''} · due ${esc(new Date(r.due).toLocaleString(undefined, {weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit'}))}${!r.done && h < 0 ? ' · <span style="color:var(--red)">overdue</span>' : ''}${r.link ? ` · <a href="${esc(r.link)}" target="_blank" rel="noopener">Open in Canvas</a>` : ''}</div></div><div class="acts"><button class="btn sm" data-caldone="${esc(r.key)}">${r.done ? 'Undo' : 'Done ✓'}</button></div></div>`; }).join('') : `<div class="empty">${cal.state === 'ok' ? 'Nothing due on your calendars right now.' : 'Waiting for your calendars.'}</div>`}</div></div>`;
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-caldone]'); if (!b) return; const k = b.dataset.caldone, d = S.settings.calDone = S.settings.calDone || {};
  const cur = calAssign().find(a => a.key === k); if (cur && cur.done) { if (cur.canvasDone) d[k] = 'undo'; else delete d[k]; } else { if (cur && cur.canvasDone) delete d[k]; else d[k] = today(); toast(+S.settings.sass > 1 ? 'Done! Look at you, being responsible.' : 'Marked done.'); }
  for (const x in d) if (d[x] !== 'undo' && d[x] < ymd(addDays(new Date(), -60))) delete d[x];
  save('settings');
});
const fmtNum = n => Math.round(n * 100) / 100;
const curGPA = () => S.pastGrades.filter(p => p.gpa !== '' && p.gpa != null && !isNaN(+p.gpa)).sort((a, b) => (b.added || 0) - (a.added || 0))[0] || null;
function renderGrades() {
  const g = curGPA(), nb = $('#nav-gpa'); if (nb) { nb.hidden = !g; if (g) nb.textContent = (+g.gpa).toFixed(2); }
  const gp = $('#g-gpa'); if (gp) gp.innerHTML = `<div class="panel gpa"><div><div class="dim mono" style="letter-spacing:.12em;font-size:12px">CURRENT GPA</div><div class="gpan">${g ? esc((+g.gpa).toFixed(2)) : '–'}</div><div class="dim">${g ? esc(g.term) + ' · unweighted' : 'Add a trimester with a GPA under Past grades.'}</div></div></div>`;
  const el = $('#g-body'); if (!el) return; const dt = d => d.toLocaleString(undefined, {weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'});
  const link = u => u ? ` · <a href="${esc(u)}" target="_blank" rel="noopener">Open in Canvas</a>` : '';
  const miss = grades.missing.length ? `<div class="panel" style="border-color:#ff7a7a88;margin-bottom:20px"><div class="sh"><h3 style="color:var(--red)">Missing</h3><span class="dim">${grades.missing.length}</span></div><div class="list">${grades.missing.map(m => `<div class="it"><div><div class="t">${esc(m.title)}</div><div class="m">${esc(m.course.split(' - ')[0])}${m.due ? ' · was due ' + esc(dt(m.due)) : ''}${link(m.url)}</div></div><div class="due hot">missing</div></div>`).join('')}</div></div>` : '';
  const cls = grades.classes.filter(c => c.name).slice().sort((a, b) => a.name.localeCompare(b.name));
  el.innerHTML = miss + `<div class="panel"><div class="sh"><h3>Your classes</h3><span class="dim">${grades.at ? 'checked ' + esc(dt(grades.at)) : ''}</span></div><div class="list">${cls.length ? cls.map(c => { const id = String(c.id).replace(/\D/g, ''); return `<div class="it"><div class="t">${esc(c.name.split(' - ')[0])}</div><div class="acts">${id ? `<a class="btn sm" style="text-decoration:none" href="https://saas.instructure.com/courses/${id}/grades" target="_blank" rel="noopener">Grades in Canvas ↗</a>` : ''}</div></div>`; }).join('') : '<div class="empty">No classes from Canvas yet.</div>'}</div></div>`;
}
const weightLine = c => c.weighted && c.groups.length ? c.groups.filter(g => g.weight != null).map(g => g.name + ' ' + fmtNum(g.weight) + '%').join(' · ') : '';
const asgLink = name => { const n = nrm(name), u = unlocks.items.find(x => nrm(x.title) === n || (n.length > 6 && nrm(x.title).includes(n))); return u && u.url ? u.url : ''; };
function rubricHtml(r) {
  return `<details class="rub"><summary><b>${esc(r.title || 'Rubric')}</b>${r.points != null ? ` <span class="dim mono">${fmtNum(r.points)} pts</span>` : ''}</summary>${r.usedBy.length ? `<p class="dim" style="margin:8px 0">Used for: ${r.usedBy.map(u => { const l = safeUrl(asgLink(u)); return l ? `<a href="${esc(l)}" target="_blank" rel="noopener">${esc(u)}</a>` : esc(u); }).join(', ')}</p>` : ''}${r.criteria.map(cr => `<div class="crit"><div class="t"><b>${esc(cr.name)}</b>${cr.pts != null ? ` <span class="dim mono">${fmtNum(cr.pts)} pts</span>` : ''}</div>${cr.desc ? `<div class="m">${esc(cr.desc)}</div>` : ''}<div class="rats">${cr.ratings.map(t => `<div class="rat"><div><b>${esc(t.name)}</b>${t.pts != null ? ` <span class="mono">${fmtNum(t.pts)}</span>` : ''}</div>${t.desc ? `<div class="m">${esc(t.desc)}</div>` : ''}</div>`).join('')}</div></div>`).join('')}</details>`;
}
const short = c => String(c).split(' - ')[0];
function renderRubrics() {
  const el = $('#g-rub'); if (!el) return;
  const base = aplan.classes.length ? aplan.classes : rubrics.classes.map(c => ({id: '', course: c.course, weights: weightLine(c), focus: [], fix: []}));
  if (!base.length) { el.innerHTML = '<div class="panel"><div class="empty">No A plan yet. It shows up here once your classes have been read from Canvas.</div></div>'; return; }
  const rubFor = c => rubrics.classes.find(r => short(r.course).toLowerCase() === short(c.course).toLowerCase());
  const idFor = c => String(c.id || (grades.classes.find(g => short(g.name).toLowerCase() === short(c.course).toLowerCase()) || {}).id || '').replace(/\D/g, '');
  el.innerHTML = `<div class="grid2">` + base.map(c => { const rb = rubFor(c), id = idFor(c), w = c.weights || (rb ? weightLine(rb) : '');
    const rec = grades.recent.filter(r => short(r.course).toLowerCase() === short(c.course).toLowerCase() && !r.excused && r.score != null && r.points > 0), lt = rec[0], tot = rec.reduce((a, r) => [a[0] + r.score, a[1] + r.points], [0, 0]);
    const recLine = lt ? `<p class="dim" style="margin:-4px 0 10px;font-size:13px">Latest: ${esc(lt.title)} <b class="mono" style="color:var(--ink)">${fmtNum(lt.score)}/${fmtNum(lt.points)}</b>${rec.length > 1 ? ` · recent work avg <b class="mono" style="color:var(--ink)">${Math.round(tot[0] / tot[1] * 100)}%</b> (${rec.length} scores, not your official grade)` : ''}</p>` : '';
    const gc = grades.classes.find(g => (id && String(g.id).replace(/\D/g, '') === id) || short(g.name).toLowerCase() === short(c.course).toLowerCase()), cg = gc && (gc.score != null || gc.grade) ? [gc.grade, gc.score != null ? fmtNum(gc.score) + '%' : ''].filter(Boolean).join(' · ') : '';
    return `<div class="panel"><div class="sh"><h3>${esc(short(c.course))} <span class="pill ${cg ? 'green' : ''} mono" style="margin-left:6px;font-size:11px">${cg ? 'Now: ' + esc(cg) : 'Not assessed'}</span></h3>${id ? `<a class="btn sm" style="text-decoration:none" href="https://saas.instructure.com/courses/${id}/grades" target="_blank" rel="noopener">Grades in Canvas ↗</a>` : ''}</div>${w ? `<p class="dim" style="margin:0 0 10px;font-size:13px">${esc(w)}</p>` : ''}${recLine}${c.fix.length ? `<div class="fixb"><b>Do now</b><ul>${c.fix.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}${c.focus.length ? `<div style="margin-top:8px"><b>Get the A</b><ul class="aul">${c.focus.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}${rb && rb.rubrics.length ? `<details class="rub"><summary class="dim">Full rubric${rb.rubrics.length > 1 ? 's (' + rb.rubrics.length + ')' : ''}</summary><div style="padding-left:12px">${rb.rubrics.map(rubricHtml).join('')}</div></details>` : ''}</div>`; }).join('') + '</div>';
}
function renderPast() {
  const el = $('#g-pastlist'); if (!el) return;
  const rows = S.pastGrades.slice().sort((a, b) => (b.added || 0) - (a.added || 0));
  el.innerHTML = rows.length ? rows.map(r => `<div class="panel"><div class="sh"><h3>${esc(r.term)}</h3><div class="acts">${r.gpa !== '' && r.gpa != null ? `<span class="pill green mono">GPA ${esc(r.gpa)}</span>` : ''}<button class="btn sm ghost danger" data-del="pastGrades:${esc(r.id)}" aria-label="Delete">✕</button></div></div>${r.notes ? `<p class="dim" style="margin:10px 0 0">${esc(r.notes)}</p>` : ''}${r.file ? `<p style="margin:10px 0 0"><a href="/_blob/${encodeURIComponent(r.file)}" target="_blank" rel="noopener">📄 Open grade report</a></p>` : ''}</div>`).join('') : '<div class="panel"><div class="empty">No past trimesters yet. Add one above when your grade report comes out.</div></div>';
}
document.addEventListener('click', e => { const j = e.target.closest('[data-jump]'); if (j) document.getElementById(j.dataset.jump).scrollIntoView({behavior: 'smooth'}); });
$('#pgf').onsubmit = async e => {
  e.preventDefault(); const E = e.target.elements, file = E.file.files[0];
  const o = {id: uid(), added: Date.now(), term: E.term.value.trim(), gpa: E.gpa.value.trim(), notes: E.notes.value.trim(), classes: E.classes.value.split('\n').map(l => l.split('|').map(x => x.trim())).filter(x => x[0]).map(x => ({name: x[0], grade: x[1] || ''}))};
  if (file) { if (!assets) { toast('Uploads are not available here. Add the grades by typing them in.'); return; }
    try { toast('Uploading…'); const a = await assets.upload(file); o.file = a.id; } catch (err) { toast('Upload failed. Try again.'); return; } }
  S.pastGrades.push(o); e.target.reset(); save('pastGrades'); toast('Trimester saved.');
};
function newsItems() {
  const seen = S.settings.notif || {}, out = [], wk = Date.now() - 4 * 864e5;
  if (!S.settings.notifStart) return out;
  openAssign().filter(a => a.cal && isNew(a)).forEach(a => { const k = 'a:' + (a.key || a.id); if (!seen[k]) out.push({k, icon: '📝', title: 'New assignment: ' + a.title, sub: (a.course || '').split(' · ')[0] + (a.due ? ' · due ' + new Date(a.due).toLocaleString(undefined, {weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'}) : ''), body: [a.title, a.course, spotted(a), a.due ? 'Due ' + new Date(a.due).toLocaleString() : ''].filter(Boolean), link: a.link}); });
  grades.recent.filter(r => r.gradedAt && +r.gradedAt > wk && +r.gradedAt > S.settings.notifStart - 864e5).forEach(r => { const k = 'g:' + (r.id || r.title); if (!seen[k]) out.push({k, icon: '✅', title: 'New grade: ' + r.title, sub: r.course.split(' - ')[0] + ' · ' + (r.excused ? 'excused' : r.score == null ? 'graded, score on Canvas' : fmtNum(r.score) + '/' + fmtNum(r.points)), body: [r.title, r.course, r.excused ? 'Excused' : r.score == null ? 'Graded, score on Canvas' : 'Score: ' + fmtNum(r.score) + ' / ' + fmtNum(r.points) + (r.points ? ' (' + Math.round(r.score / r.points * 100) + '%)' : ''), r.late ? 'Marked late' : '', r.gradedAt ? 'Graded ' + r.gradedAt.toLocaleString() : ''].filter(Boolean), link: r.url}); });
  grades.missing.forEach(m => { const k = 'm:' + (m.id || m.title); if (!seen[k]) out.push({k, icon: '⚠️', title: 'Missing: ' + m.title, sub: m.course.split(' - ')[0], body: [m.title, m.course, 'Canvas marks this as missing.'], link: m.url}); });
  allTourn().filter(t => t.id && String(t.id).startsWith('cal') && daysUntil(t.date) >= 0).forEach(t => { const k = 't:' + t.name + t.date; if (!seen[k]) out.push({k, icon: '🥍', title: 'Tournament spotted: ' + t.name, sub: fmtDate(t.date) + (t.loc ? ' · ' + t.loc : ''), body: [t.name, fmtDate(t.date) + (t.end && t.end !== t.date ? ' – ' + fmtDate(t.end) : ''), t.loc, 'Your 3-week ramp is set up automatically.'].filter(Boolean)}); });
  return out;
}
function renderNews() {
  const el = $('#h-news'); if (!el) return;
  if (!S.settings.notifStart && !fresh && storeMode !== 'starting') { S.settings.notifStart = Date.now(); const n = S.settings.notif = S.settings.notif || {}; allTourn().forEach(t => n['t:' + t.name + t.date] = today()); save('settings'); return; }
  const ord = x => ({g: 0, m: 1, a: 2, t: 3})[x.k[0]] ?? 4;
  const it = newsItems().map((x, i) => [x, i]).sort((p, q) => ord(p[0]) - ord(q[0]) || p[1] - q[1]).map(p => p[0]), bn = $('#banners'); if (!bn) return;
  const ago = x => 'now';
  const sr = S.settings.studyRun, sb = sr ? `<div class="banner-n bstudy" role="group" aria-label="Study timer" style="--i:0"><span class="bi">⏱</span><span class="bt" data-gostudy><span class="bh"><b>STUDY TIMER</b><span>${sr.paused ? 'paused' : sr.plan ? 'left' : 'running'}</span></span><span class="bx"><span id="st-bclock" class="bclock">00:00</span>${sr.cls ? ' · ' + esc(sr.cls) : ''}</span></span><button type="button" class="btn sm pri" data-study="${sr.paused ? 'resume' : 'pause'}" aria-label="${sr.paused ? 'Resume' : 'Pause'}">${sr.paused ? '▶' : '❚❚'}</button><button type="button" class="btn sm ghost" data-study="reset" aria-label="Reset">↺</button><button type="button" class="btn sm pri" data-study="stop">Stop</button></div>` : '';
  bn.innerHTML = sb + (it.length ? `<button type="button" class="bclear" data-newsclear aria-label="Clear all notifications" title="Clear all">✕</button>` : '') + it.slice(0, 3).map((x, i) => `<button type="button" class="banner-n" data-news="${esc(x.k)}" style="--i:${i}"><span class="bi">G</span><span class="bt"><span class="bh"><b>GOLEM</b><span>${esc(ago(x))}</span></span><span class="bx">${x.icon} ${esc(x.title)}</span><span class="bs">${esc(x.sub)}</span></span></button>`).join('') + (it.length > 3 ? `<div class="bmore">+${it.length - 3} more</div>` : '');
}
document.addEventListener('click', e => {
  if (!e.target.closest('[data-newsclear]')) return;
  const n = S.settings.notif = S.settings.notif || {}; newsItems().forEach(x => { n[x.k] = today(); }); save('settings'); renderNews();
});
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-news]'); if (!b) return; const x = newsItems().find(n => n.k === b.dataset.news); if (!x) return;
  await ask(x.icon + ' ' + x.title, x.body.map(l => `<p style="margin:4px 0">${esc(l)}</p>`).join('') + (safeUrl(x.link) ? `<p><a href="${esc(safeUrl(x.link))}" target="_blank" rel="noopener">Open in Canvas ↗</a></p>` : ''), 'Got it');
  const n = S.settings.notif = S.settings.notif || {}; n[x.k] = today(); for (const k in n) if (n[k] < ymd(addDays(new Date(), -60))) delete n[k]; save('settings');
});
const pendLog = [];
function logUse(account, action, by, detail) {
  if (fresh || storeMode === 'starting') { pendLog.push([account, action, by, detail]); return; } // never save before your data has loaded
  const L = S.syslog = Array.isArray(S.syslog) ? S.syslog : [], now = new Date(), last = L.find(x => x.account === account && x.action === action && x.by === by);
  if (last && now - new Date(last.t) < 30 * 6e4) { last.n = (last.n || 1) + 1; last.t = now.toISOString(); if (detail) last.detail = detail; }
  else { L.unshift({id: uid(), t: now.toISOString(), account, action, by, detail: detail || '', n: 1}); if (L.length > 500) L.length = 500; }
  L.sort((a, b) => b.t.localeCompare(a.t)); save('syslog'); if (location.hash === '#syslog') renderSyslog();
}
function renderSyslog() {
  const el = $('#sl-list'); if (!el) return; const f = ($('#sl-f') || {}).value || '';
  const all = [...(S.syslog || []).map(x => Object.assign({src: 'app'}, x)), ...sysExt.map(x => Object.assign({src: 'claude'}, x))].sort((a, b) => b.t.localeCompare(a.t));
  const accts = [...new Set(all.map(x => x.account))].sort(); const sel = $('#sl-f'); if (sel) { sel.innerHTML = '<option value="">All accounts</option>' + accts.map(a => `<option${a === f ? ' selected' : ''}>${esc(a)}</option>`).join(''); }
  const rows = all.filter(x => !f || x.account === f).slice(0, 300);
  const when = t => { const d = new Date(t); return isNaN(d) ? esc(t) : d.toLocaleString(undefined, {month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'}); };
  $('#sl-count').textContent = all.length + ' entries';
  el.innerHTML = rows.length ? rows.map(x => `<div class="it"><div><div class="t">${esc(x.account)} <span class="pill ${/sent|wrote|write|added|deleted|changed/i.test(x.action) ? '' : 'ice'}">${esc(x.action)}</span>${x.n > 1 ? ` <span class="dim">×${x.n}</span>` : ''}</div><div class="m">${when(x.t)} · by ${esc(x.by)}${x.detail ? ' · ' + esc(x.detail) : ''}</div></div></div>`).join('') : '<div class="empty">Nothing logged yet.</div>';
}
document.addEventListener('change', e => { if (e.target.id === 'sl-f') renderSyslog(); });
const isStd = a => /\bstandards?\b/i.test(String(a.title || '')); // Canvas grade buckets like "Reading Comprehension Standard": not real tasks, so no moon

/* ---------- new style (Gee 2026-12-11 mockup): icon rail + Home glass cards ---------- */
const glassDot = k => ({faceoff: '#ffc46b', shooting: '#ff7a59', wallball: '#8fc4ff', gym: '#5ad19a', game: '#ff4f8b', practice: '#b49cff'})[k] || '#9fb0d4';
const glassMin = i => i.at ? i.at.getHours() * 60 + i.at.getMinutes() : tmin(i.tm);
function renderGlass() {
  const td = $('#htoday'), sk = $('#hstreak'), nx = $('#hnext'); if (!td || !sk || !nx) return;
  let items = []; try { items = todayItems().filter(i => !i.ramp); } catch (e) {}
  let t = ''; try { t = dayType(new Date()); } catch (e) {}
  const dn = DTN[t] || 'Today', dsub = t === 'O' ? 'Enjoy your day!' : t === 'W' ? 'Weekend mode' : 'School day';
  td.innerHTML = `<a class="hct" href="#planner">Today</a><div class="hti"><i style="background:#5ad19a"></i><div><b>${esc(dn.split(' · ')[0])}</b><span>${esc(dsub)}</span></div></div>` +
    (items.length ? items.slice(0, 7).map(i => `<button type="button" class="hti hck${doneLog(i.key) ? ' done' : ''}" data-ck="${esc(i.key)}" title="${doneLog(i.key) ? 'Done. Tap to undo' : 'Tap when done'}"><i style="background:${glassDot(i.kind)}"></i><div><b>${esc(i.what)}</b><span>${esc(i.tm)}${doneLog(i.key) ? ' · done ✓' : ''}</span></div></button>`).join('') + (items.length > 7 ? `<a class="hmore" href="#planner">+${items.length - 7} more in Planner</a>` : '') : '<div class="hti"><i></i><div><b>Nothing planned</b><span>Free time, Big bro</span></div></div>');
  const days = new Set(S.logs.map(l => l.date)); let d = new Date(); if (!days.has(ymd(d))) d = addDays(d, -1); let n = 0; while (days.has(ymd(d))) { n++; d = addDays(d, -1); }
  const tr = items.filter(i => !i.plan && !/^study/.test(i.key)), done = tr.filter(i => doneLog(i.key)).length, pct = tr.length ? Math.round(done / tr.length * 100) : 0, C = 2 * Math.PI * 30;
  sk.innerHTML = `<a href="#lacrosse" class="hring" aria-label="Training: ${pct}% done today, ${n} day streak"><svg viewBox="0 0 76 76" aria-hidden="true"><circle cx="38" cy="38" r="30" class="tr0"/><circle cx="38" cy="38" r="30" class="tr1" stroke-dasharray="${(C * pct / 100).toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 38 38)"/></svg><b>${pct}%</b></a><div class="hsk"><span>Training streak</span><b>${n} day${n === 1 ? '' : 's'}</b><i>${done}/${tr.length} done today</i></div><a href="#lacrosse" class="hgo" aria-label="Open Lacrosse HQ">↗</a>`;
  const sn = $('#schedn'); if (sn) { let c = 0; try { c = newsItems().length; } catch (e) {} sn.hidden = !c; sn.textContent = c > 9 ? '9+' : String(c); }
  const rp = $('#hramp'); if (rp) { let t0 = null, r = null; try { t0 = nextTourn(); r = rampFor(t0); } catch (e) {}
    if (!t0 || !r) { rp.hidden = true; } else { rp.hidden = false; const wk = r.week || 0, start = addDays(new Date(t0.date + 'T12:00'), -21);
      rp.innerHTML = `<a class="hramp" href="#lacrosse"><span class="hct2">Tournament ramp-up</span><b>${esc(t0.name)}</b><span class="hrs">${r.n === 0 ? 'Today' : r.n === 1 ? 'Tomorrow' : 'In ' + r.n + ' days'} · ${esc(fmtDate(t0.date))}</span><span class="hbar">${[1, 2, 3].map(k => `<i class="${k < wk ? 'ok' : k === wk ? 'now' : ''}"></i>`).join('')}</span><span class="hrt">${wk ? esc(r.text) : 'Ramp starts ' + esc(fmtDate(ymd(start))) + '. Golem adds the extra work to your days automatically.'}</span></a>`; } }
  const now = new Date(), nm = now.getHours() * 60 + now.getMinutes();
  let nxt = items.find(i => !doneLog(i.key) && glassMin(i) >= nm - 20), when = '';
  if (!nxt) { try { const tm = todayItems(addDays(new Date(), 1)).filter(i => !i.ramp); nxt = tm[0]; when = 'Tomorrow · '; } catch (e) {} }
  nx.innerHTML = nxt ? `<button type="button" class="hnx" data-ck="${esc(when ? '' : nxt.key)}" title="${when ? '' : 'Tap when done'}"><span class="hct2">Next event</span><span class="hti"><i style="background:${glassDot(nxt.kind)}"></i><span><b>${esc(nxt.what)}</b><span>${esc(when + nxt.tm)}</span></span></span><em aria-hidden="true">›</em></button>` : `<button type="button" class="hnx"><span class="hct2">Next event</span><span class="hti"><i></i><span><b>All clear</b><span>Nothing coming up</span></span></span><em aria-hidden="true">›</em></button>`;
}
{ const sb = $('#schedbtn'), set = o => { document.body.classList.toggle('schedopen', o); sb.setAttribute('aria-expanded', o); };
  if (sb) { sb.setAttribute('aria-controls', 'hright'); sb.onclick = e => { e.stopPropagation(); set(!document.body.classList.contains('schedopen')); }; }
  document.addEventListener('keydown', e => { if (e.key === 'Escape') set(false); });
  document.addEventListener('click', e => { if (document.body.classList.contains('schedopen') && e.target.isConnected && !e.target.closest('#hright, #schedbtn, dialog, #dlg')) set(false); });
  addEventListener('hashchange', () => set(false)); }
setInterval(() => { if (document.body.classList.contains('onhome')) renderGlass(); }, 60000);

/* ---------- study timer (School) ---------- */
function studyClasses() { const n = [...new Set([...(aplan.classes || []).map(c => short(c.course)), ...(grades.classes || []).map(c => short(c.name))].filter(Boolean))]; return n.sort(); }
let stAC = null; // browsers only allow sound after a tap, so the audio is unlocked on any tap in Golem
document.addEventListener('pointerdown', () => { try { stAC = stAC || new (window.AudioContext || window.webkitAudioContext)(); if (stAC.state === 'suspended') stAC.resume(); } catch (e) {} }, true);
function studyAlarm() {
  try {
    const ac = stAC || new (window.AudioContext || window.webkitAudioContext)(); stAC = ac; if (ac.state === 'suspended') ac.resume();
    const t0 = ac.currentTime + 0.05, out = ac.createGain(); out.gain.value = 0.35; out.connect(ac.destination);
    for (let round = 0; round < 4; round++) for (let b = 0; b < 3; b++) {
      const t = t0 + round * 1.1 + b * 0.18, o = ac.createOscillator(), g = ac.createGain();
      o.type = 'square'; o.frequency.setValueAtTime(b === 2 ? 1320 : 990, t);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + 0.01); g.gain.setValueAtTime(1, t + 0.11); g.gain.linearRampToValueAtTime(0, t + 0.14);
      o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.15);
    }
  } catch (e) {}
  golemShell.notify('Study timer done. Nice work!');
}
const stEl = r => (r.acc || 0) + (r.paused ? 0 : Date.now() - (r.runAt || r.start)); // ms studied, pauses excluded
function studyCtl(action) {
  const r = S.settings.studyRun; if (!r) return {ok: false, note: 'No study timer is running'};
  if (action === 'pause') { if (r.paused) return {ok: true, note: 'Already paused'}; r.acc = stEl(r); r.paused = true; }
  else if (action === 'resume') { if (!r.paused) return {ok: true, note: 'Already running'}; r.paused = false; r.runAt = Date.now(); }
  else if (action === 'reset') { r.acc = 0; r.runAt = Date.now(); r.start = Date.now(); }
  else return {ok: false, note: 'Unknown action'};
  save('settings'); renderStudy(); return {ok: true, action, paused: !!r.paused, minutesSoFar: Math.floor(stEl(r) / 6e4)};
}
function studyStart(cls, plan, via) {
  if (S.settings.studyRun) return {ok: false, note: 'A study timer is already running since ' + new Date(S.settings.studyRun.start).toLocaleTimeString([], {hour: 'numeric', minute: '2-digit'})};
  S.settings.studyRun = {start: Date.now(), cls: cls || '', plan: plan > 0 ? Math.min(plan, 600) : 0}; save('settings'); renderStudy();
  return {ok: true, started: new Date().toLocaleTimeString([], {hour: 'numeric', minute: '2-digit'}), class: cls || 'none', plannedMinutes: plan || null};
}
function studyStop() {
  const r = S.settings.studyRun; if (!r) return {ok: false, note: 'No study timer is running'};
  let mins = Math.round(stEl(r) / 6e4); if (r.plan && mins > r.plan) mins = r.plan;
  delete S.settings.studyRun;
  if (mins >= 1) { S.study = Array.isArray(S.study) ? S.study : []; S.study.unshift({id: uid(), start: new Date(r.start).toISOString(), mins, cls: r.cls || ''}); if (S.study.length > 1500) S.study.length = 1500; save('study', 'settings'); }
  else save('settings');
  renderStudy(); return {ok: true, minutes: mins, logged: mins >= 1};
}
function studyWeek() {
  const ws = weekStart(), days = [...Array(7)].map((_, i) => { const d = addDays(ws, i); return {d, key: ymd(d), label: d.toLocaleDateString(undefined, {weekday: 'short'}), mins: 0}; });
  (S.study || []).forEach(x => { const k = ymd(new Date(x.start)), d = days.find(y => y.key === k); if (d) d.mins += +x.mins || 0; });
  const r = S.settings.studyRun; if (r) { const d = days.find(y => y.key === ymd(new Date(r.start))); if (d) d.mins += Math.floor(stEl(r) / 6e4); }
  return {days, total: days.reduce((a, d) => a + d.mins, 0)};
}
const hm = m => m >= 60 ? Math.floor(m / 60) + 'h' + (m % 60 ? ' ' + (m % 60) + 'm' : '') : m + 'm';
function studyClock() {
  const r = S.settings.studyRun, el = $('#st-clock') || {}; if (!el) return;
  if (!r) { el.textContent = '00:00'; return; }
  let sec = Math.floor(stEl(r) / 1000); if (r.plan && sec >= r.plan * 60) { studyStop(); studyAlarm(); toast('Study session done. Nice work, Big bro.'); return; }
  const shown = r.plan ? r.plan * 60 - sec : sec, h = Math.floor(shown / 3600), m = Math.floor(shown % 3600 / 60), ss = shown % 60;
  el.textContent = (h ? h + ':' + String(m).padStart(2, '0') : String(m).padStart(2, '0')) + ':' + String(ss).padStart(2, '0'); const bc = $('#st-bclock'); if (bc) bc.textContent = el.textContent;
}
function renderStudy() {
  const host = $('#c-study'); if (!host) return; const r = S.settings.studyRun, w = studyWeek(), max = Math.max(60, ...w.days.map(d => d.mins)), td = today();
  const cls = studyClasses(), pc = ($('#st-cls') || {}).value, pp = ($('#st-plan') || {}).value;
  host.innerHTML = `<div class="panel st"><div class="sh"><h3>This week</h3><span class="dim">${hm(w.total)} studied</span></div>
  <div class="stc" role="img" aria-label="Minutes studied each day this week">${w.days.map(d => `<div class="stb${d.key === td ? ' now' : ''}"><span class="stv">${d.mins ? hm(d.mins) : ''}</span><i style="height:${Math.round(d.mins / max * 100)}%"></i><span class="stl">${esc(d.label)}</span></div>`).join('')}</div>
  <div class="stt"><div><div id="st-clock" class="stclock${r && !r.paused ? ' run' : ''}">00:00</div><div class="m">${r ? (r.paused ? 'Paused' : r.plan ? 'Counting down ' + r.plan + ' min' : 'Studying since ' + new Date(r.start).toLocaleTimeString([], {hour: 'numeric', minute: '2-digit'})) + (r.cls ? ' · ' + esc(r.cls) : '') : 'Ready when you are. You can also say "start my study timer" to Golem.'}</div></div>
  <div class="row" style="gap:8px;flex-wrap:wrap">${r ? (r.paused ? '<button class="btn" type="button" data-study="resume">▶ Resume</button>' : '<button class="btn" type="button" data-study="pause">❚❚ Pause</button>') + '<button class="btn ghost" type="button" data-study="reset">↺ Reset</button><button class="btn pri" type="button" data-study="stop">Stop + log</button><button class="btn ghost" type="button" data-study="cancel">Cancel</button>' : `<select id="st-cls" style="width:auto"><option value="">Any class</option>${cls.map(c => `<option>${esc(c)}</option>`).join('')}</select><select id="st-plan" style="width:auto"><option value="0">Open-ended</option><option value="25">25 min</option><option value="45">45 min</option><option value="60">60 min</option></select><button class="btn pri" type="button" data-study="start">Start</button>`}</div></div>
  <div class="sh" style="margin-top:14px"><h3>Study log</h3><span class="dim">${(S.study || []).length}</span></div>
  <div class="list">${(S.study || []).slice(0, 12).map(x => `<div class="it"><div><div class="t">${hm(+x.mins || 0)}${x.cls ? ' · ' + esc(x.cls) : ''}</div><div class="m">${new Date(x.start).toLocaleString(undefined, {weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'})}</div></div><div class="acts"><button class="btn sm ghost danger" type="button" data-study="del:${esc(x.id)}" aria-label="Delete">✕</button></div></div>`).join('') || '<div class="empty">No study sessions yet.</div>'}</div></div>`;
  if (pc && $('#st-cls')) $('#st-cls').value = pc; if (pp && $('#st-plan')) $('#st-plan').value = pp;
  studyClock();
}
document.addEventListener('click', e => { if (e.target.closest('[data-gostudy]')) location.hash = '#school'; });
document.addEventListener('click', e => {
  const b = e.target.closest('[data-study]'); if (!b) return; const a = b.dataset.study;
  if (a === 'start') studyStart(($('#st-cls') || {}).value || '', +(($('#st-plan') || {}).value || 0), 'button');
  else if (a === 'stop') { const r = studyStop(); toast(r.logged ? 'Logged ' + hm(r.minutes) + ' of study.' : 'Under a minute, so nothing was logged.'); }
  else if (a === 'pause' || a === 'resume' || a === 'reset') studyCtl(a);
  else if (a === 'cancel') { delete S.settings.studyRun; save('settings'); renderStudy(); }
  else if (a.startsWith('del:')) { S.study = (S.study || []).filter(x => x.id !== a.slice(4)); save('study'); renderStudy(); }
});
setInterval(() => { if (S.settings.studyRun) { studyClock(); const t = new Date(); if (t.getSeconds() === 0) renderStudy(); } }, 1000);
/* ---------- Krillion (Gee 2026-12-14): rare-answer helper, practice dives, dive log ---------- */
const KR_RULES = `You are a Krillion grandmaster. Krillion (krillion.io) is a daily trivia game: 7 open prompts, 25 seconds each, ONE typed answer per prompt. Any valid answer scores; rarer scores more: Plankton 10, Too Clever 15, Schooler 30, Rare 60, Deep Cut 85, One in a Krillion 100 (a single hand-picked gem per prompt). An invalid or unrecognised answer scores 0.
How the game judges: answer lists are built from dictionaries, Wikipedia lists and encyclopedias, then cleaned. Rarity is NOT how many players typed it: it comes from how familiar the word or name is (how often it appears in writing), plus curated lists and manual review. "Too Clever" is the obscure-feeling pick lots of smart people reach for (e.g. Czechia, Kyrgyzstan, platypus): avoid it. The One in a Krillion is usually a legit-but-surprising fit that is satisfying to find.
How to win: 1) Read the exact boundary (letters, "Y counts", time period, which films, etc.) and check every pick against it letter by letter. 2) Choose answers that certainly appear on a standard reference list for the category but whose name is rarely written: specific members, sub-types, regional or technical items, lesser-known characters. 3) Prefer the common English spelling, short and easy to type fast, no accents. 4) Never pick slang, brand-new, disputed, fictional-unless-asked, or regional-only names. 5) Never give a plain famous answer as the pick.`;
const KR_FMT = `Reply in EXACTLY this format, nothing before or after, one item per line:
PICK | <the single best answer: deep cut you are 90%+ sure is valid>
ALSO | <2-3 more rare valid answers, separated by " ; ">
SAFE | <one certainly valid backup in case the pick is rejected>
WHY | <max 12 words on why the pick fits>`;
let krT = null, krEnd = 0, krBusy = false, krShot = null, krShotURL = '', krAbort = null;
function krClock(on) {
  const el = $('#kr-clock'); if (!el) return; clearInterval(krT);
  if (!on) { el.textContent = '25'; el.className = 'kr-clock'; krEnd = 0; return; }
  if (krEnd) return; krEnd = Date.now() + 25000;
  const step = () => { const s = Math.max(0, Math.ceil((krEnd - Date.now()) / 1000)); el.textContent = s; el.className = 'kr-clock run' + (s <= 7 ? ' low' : ''); if (!s) clearInterval(krT); };
  step(); krT = setInterval(step, 250);
}
function krRender(text, q) {
  const L = {}; String(text || '').split('\n').forEach(l => { const m = l.match(/^\s*(PICK|ALSO|SAFE|WHY)\s*\|\s*(.*)$/i); if (m) L[m[1].toUpperCase()] = m[2].trim(); });
  const out = $('#kr-out');
  if (!L.PICK) { out.innerHTML = text ? `<p>${esc(text)}</p>` : '<p class="dim">Diving…</p>'; return L; }
  out.innerHTML = `<div class="kr-pick"><small>Type this</small>${esc(L.PICK)}</div>` + (L.ALSO ? `<div class="kr-row"><b>Also deep</b><span>${esc(L.ALSO.split(/\s*;\s*/).join('  ·  '))}</span></div>` : '') + (L.SAFE ? `<div class="kr-row"><b>If rejected</b><span>${esc(L.SAFE)}</span></div>` : '') + (L.WHY ? `<div class="kr-why">${esc(L.WHY)}</div>` : '');
  return L;
}
async function krDive() {
  const q = $('#kr-q').value.trim(); if ((!q && !krShot) || krBusy) return;
  if (!window.GolemGemini?.get().key) { toast('Add your Gemini API key in Workspace Center > Models.'); return; }
  krClock(true); krBusy = true; $('#kr-go').disabled = true; krRender(''); const img = krShot; krClearShot();
  logUse('Google Gemini', 'Krillion answer', 'Golem Krillion', img ? 'Your prompt screenshot' : 'Your Krillion prompt');
  try { if (krAbort) krAbort.abort(); krAbort = new AbortController();
    const r = await golemGeminiText(KR_RULES + '\n\n' + KR_FMT + '\n\nPrompt: ' + (q || '(read the Krillion prompt in the screenshot; ignore everything else on screen)'), {cache: false, signal: krAbort.signal, ...(img ? {images: [img]} : {}), onText: ({text}) => krRender(text, q)});
    const L = krRender(r.text, q); if (L.PICK) { S.krillQs.unshift({id: uid(), t: Date.now(), q: q || '(screenshot)', pick: L.PICK, safe: L.SAFE || ''}); S.krillQs = S.krillQs.slice(0, 40); save('krillQs'); }
  } catch (e) { if (!(e && e.name === 'AbortError')) $('#kr-out').innerHTML = `<p class="dim">${e && e.code === 'rate_limited' ? 'Rate limited, mate. Go with your gut on this one.' : 'Couldn\'t reach Claude (' + esc(String((e && (e.code || e.message)) || 'error').slice(0, 60)) + ').'}</p>`; }
  krBusy = false; $('#kr-go').disabled = false; $('#kr-q').select();
}
function krClearShot() { krShot = null; if (krShotURL) URL.revokeObjectURL(krShotURL); krShotURL = ''; const el = $('#kr-shot'); if (el) { el.hidden = true; el.innerHTML = ''; } }
$('#kr-form').onsubmit = e => { e.preventDefault(); krDive(); };
$('#kr-q').addEventListener('input', () => { if ($('#kr-q').value && !krEnd) krClock(true); if (!$('#kr-q').value && !krBusy) krClock(false); });
$('#kr-q').addEventListener('focus', () => { if (!krBusy && krEnd && Date.now() > krEnd) { krClock(false); $('#kr-q').value = ''; } });
$('#kr-q').addEventListener('paste', async e => { const f = [...(e.clipboardData ? e.clipboardData.files : [])].find(x => /^image\//.test(x.type)); if (!f) return; e.preventDefault();
  const b = f; krClearShot(); krShot = b; krShotURL = URL.createObjectURL(b); const el = $('#kr-shot'); el.hidden = false;
  el.innerHTML = `<img src="${esc(krShotURL)}" alt="Krillion prompt screenshot"><span>Prompt screenshot attached. Diving…</span>`; krDive(); });
/* practice */
let krP = null;
$('#kr-prac').onclick = async () => {
  if (!window.GolemGemini?.get().key) { toast('Add your Gemini API key in Workspace Center > Models.'); return; }
  $('#kr-prac').disabled = true; $('#kr-pr').innerHTML = '<p class="dim">Setting a prompt…</p>'; $('#kr-pq').hidden = true; $('#kr-pf').hidden = true;
  try { logUse('Google Gemini', 'Krillion practice prompt', 'Golem Krillion', 'No personal data');
    const seed = ['geography', 'food', 'animals', 'films', 'sport', 'science', 'words', 'everyday objects', 'history', 'music', 'body', 'tech', 'cars'][Math.floor(Math.random() * 13)];
    krP = await aiJson(KR_RULES + `\n\nWrite ONE new Krillion-style prompt (theme: ${seed}) with a clear boundary and hundreds of valid answers, like "Country starting and ending with a consonant (Y counts)" or "Object with a hinge". Return JSON {"prompt": string}.`, {cache: false});
    if (!krP || !krP.prompt) throw {code: 'bad'};
    $('#kr-pq').textContent = krP.prompt; $('#kr-pq').hidden = false; $('#kr-pf').hidden = false; $('#kr-pr').innerHTML = ''; $('#kr-pa').value = ''; $('#kr-pa').focus(); krP.end = Date.now() + 25000;
    clearInterval(krP.t); krP.t = setInterval(() => { const s = Math.max(0, Math.ceil((krP.end - Date.now()) / 1000)); $('#kr-pr').innerHTML = `<p class="dim">${s}s left</p>`; if (!s) { clearInterval(krP.t); $('#kr-pf').requestSubmit(); } }, 250);
  } catch (e) { $('#kr-pr').innerHTML = '<p class="dim">Couldn\'t set a prompt. Try again.</p>'; }
  $('#kr-prac').disabled = false;
};
$('#kr-pf').onsubmit = async e => { e.preventDefault(); if (!krP || krP.done) return; krP.done = true; clearInterval(krP.t); $('#kr-pf').hidden = true;
  const a = $('#kr-pa').value.trim(), late = Date.now() > krP.end + 500; $('#kr-pr').innerHTML = '<p class="dim">Checking the depths…</p>';
  if (!a) { $('#kr-pr').innerHTML = '<p>Time\'s up with nothing typed. That\'s a zero, Big bro. Always lock in a safe one first.</p>'; return; }
  try { logUse('Google Gemini', 'Krillion practice check', 'Golem Krillion', 'Your practice answer');
    const g = await aiJson(KR_RULES + `\n\nPrompt: ${krP.prompt}\nPlayer answer: ${a}\nJudge it like Krillion would. Return JSON {"valid": boolean, "tier": "Plankton"|"Too Clever"|"Schooler"|"Rare"|"Deep Cut"|"One in a Krillion"|"Invalid", "points": number, "note": string (max 20 words, friendly British big-brother tone), "deeper": [3 rarer valid answers]}`, {cache: false});
    const pts = g.valid ? (+g.points || 0) : 0;
    $('#kr-pr').innerHTML = `<p><span class="kr-tier">${esc(g.valid ? g.tier : 'Invalid')} · ${pts} pts</span>${late ? ' <span class="dim">(over time)</span>' : ''}</p><p style="margin-top:8px">${esc(g.note || '')}</p>` + ((g.deeper || []).length ? `<div class="kr-row"><b>Deeper</b><span>${esc(g.deeper.slice(0, 3).join('  ·  '))}</span></div>` : '');
  } catch (e2) { $('#kr-pr').innerHTML = '<p class="dim">Couldn\'t judge that one. Try another.</p>'; }
};
/* dive log */
$('#kr-lf').onsubmit = e => { e.preventDefault(); const d = Math.round(+$('#kr-ld').value); if (!(d >= 0 && d <= 7000)) { toast('Depth is 0 to 7,000 meters.'); return; }
  const k = today(); S.krillion = (S.krillion || []).filter(x => x.date !== k); S.krillion.unshift({id: uid(), date: k, depth: d}); save('krillion'); $('#kr-ld').value = ''; renderKrillion(); toast(d >= 4000 ? 'Proper deep. Nice one.' : 'Logged. We go deeper tomorrow.'); };
document.addEventListener('click', e => { const x = e.target.closest('[data-krdel]'); if (x) { S.krillion = S.krillion.filter(r => r.id !== x.dataset.krdel); save('krillion'); renderKrillion(); } });
function renderKrillion() {
  const el = $('#kr-log'); if (!el) return; const L = (S.krillion || []).slice().sort((a, b) => b.date < a.date ? -1 : 1);
  const last7 = L.slice(0, 7), avg = last7.length ? Math.round(last7.reduce((s, r) => s + r.depth, 0) / last7.length) : 0, best = L.reduce((m, r) => Math.max(m, r.depth), 0);
  $('#kr-stats').innerHTML = L.length ? `<span><b>${avg.toLocaleString()} m</b>7-dive avg</span><span><b>${best.toLocaleString()} m</b>Deepest</span><span><b>${L.length}</b>Dives</span>` : '';
  el.innerHTML = L.length ? L.slice(0, 10).map(r => `<div class="it"><div><div class="t">${r.depth.toLocaleString()} m</div><div class="m">${esc(r.date)}</div></div><button class="btn sm ghost" data-krdel="${esc(r.id)}" aria-label="Delete">✕</button></div>`).join('') : '<p class="dim">No dives logged yet.</p>';
}
function render() {
  renderKrillion();
  renderStudy(); if (window.__torbs) window.__torbs();
  markSeen(); renderSyslog(); renderGlass(); if (pendLog.length && !fresh && storeMode !== 'starting') setTimeout(() => pendLog.splice(0).forEach(a => logUse(...a)), 0); applyLook(); renderHome(); renderCalAssign(); renderBallSched(); renderNews(); renderGrades(); renderRubrics(); renderPast(); renderLax(); renderHighs(); renderBoard(); renderVibes(); renderWeek(); renderSys();
  Object.values(MODS).forEach(renderMod);
  renderRemLog();
  try { renderCalTools(); } catch (e) {}
  const cv = safeUrl(S.settings.canvas); $('#canvaslink').hidden = !cv; if (cv) $('#canvaslink').href = cv;
  $('#samplebar').hidden = !KEYS.some(k => Array.isArray(S[k]) && S[k].some(r => r.sample));
  $('#hinote').textContent = assets ? 'Uploads are stored privately with this Golem.' : 'Uploading files isn\'t available in this view; paste a link instead.';
  if (!render.once) { fillSettings(); renderPlans(); render.once = 1; }
  $('#speak').hidden = !tts;
  shareToday();
}
/* What chat, the Command Center and briefings need to know about today. Worked out here so there is one set of rules. */
let shared = '';
function shareToday() {
  const t = dayType(), local = d => localDue(String(d || ''));
  const snap = {date: today(), dayType: DTN[t], dayCode: String(t), training: todayItems().map(i => ({time: i.tm, what: i.what, kind: i.kind, done: !!doneLog(i.key), key: i.key, ramp: !!i.ramp})),
    assignments: openAssign().filter(a => !isStd(a)).slice(0, 60).map(a => ({id: a.key || a.id, title: a.title, course: a.course || '', due: local(a.due), assigned: a.assigned ? ymd(a.assigned) : '', url: a.url || ''})),
    events: cal.events.filter(e => e.day >= today()).slice(0, 60).map(e => ({title: e.title, day: e.day, time: e.allDay ? '' : e.time, cal: e.cal || ''})),
    tournaments: allTourn().filter(x => daysUntil(x.date) >= 0).sort((x, y) => x.date.localeCompare(y.date)).slice(0, 8).map(x => ({name: x.name, date: x.date, place: x.loc || '', days: daysUntil(x.date)})),
    mathTests: mathTests().slice(0, 5).map(x => ({title: x.title, due: local(x.due)})), streak: streak(), week: logsThisWeek().length, studyMinutes: studyWeek().total, calendar: cal.state === 'ok', bedtime: bedtime() ? bedLine(S.settings.nick || 'Big bro') : '',
    school: {gpa: curGPA() ? curGPA().gpa : '', missing: (grades.missing || []).slice(0, 10).map(m => ({title: m.title, course: m.course}))}};
  const text = JSON.stringify(snap); if (text !== shared) { shared = text; golemShell.today(snap); }
}
function tick() { const n = new Date(), t = n.toLocaleTimeString(undefined, {hour: 'numeric', minute: '2-digit', second: '2-digit'}), ap = (t.match(/AM|PM/i) || [''])[0], hm = t.replace(/\s?(AM|PM)/i, '').trim(), k = hm.lastIndexOf(':'); $('#clk').innerHTML = esc(hm.slice(0, k)) + `<span class="sa"><span class="sec">${esc(hm.slice(k + 1))}</span>${ap ? `<em>${ap}</em>` : ''}</span>`; $('#clkd').textContent = n.toLocaleDateString(undefined, {weekday: 'short', day: 'numeric', month: 'long'}); }
let lastDay = today();
let lastBed = bedtime();
setInterval(() => { tick(); if (today() !== lastDay || bedtime() !== lastBed) { lastDay = today(); lastBed = bedtime(); render(); } }, 1000);
setInterval(() => { if (cal.state === 'ok') syncCal(); else renderHome(); }, 15 * 60 * 1000);
tick(); route(); render();

/* ---------- start ---------- */
function loadAll() { const l = lsGet(); if (l) { S = merge(l); fresh = false; } storeMode = 'device'; }
function connect() {
  mcp = golemShell.mcp(); assets = golemShell.assets; downloads = golemShell.downloads; tts = golemShell.tts;
  if (mcp) syncCal(); else { cal.state = 'none'; cal.events = []; }
}
loadAll(); connect(); render(); loadExt().then(render);
golemShell.onReload(() => { loadAll(); loadExt().then(render); });       // chat, an automation or an undo changed the lists
golemShell.onConnections(() => { connect(); render(); }); // an account was connected or removed

/* ---------- textured lacrosse ball you can spin (Home orb) ---------- */
(() => {
  const host = $('#ball'); if (!host) return;
  host.textContent = ''; const cv = document.createElement('canvas'); cv.id = 'ballc'; cv.setAttribute('aria-hidden', 'true'); host.appendChild(cv);
  const g = cv.getContext('2d'); let N = 0, img = null, pix = null; // per-pixel view normals + static light
  const MW = 512, MH = 256; let bump = null; // pebble relief, equirectangular, -1..1
  const PANEL = Math.cos(38 * Math.PI / 180), GROOVE = Math.cos(39.5 * Math.PI / 180);
  let text = null; const TS = 160, TR = Math.sin(38 * Math.PI / 180);
  let R = [1, 0, 0, 0, 1, 0, 0, 0, 1]; let vx = 0, vy = 0; // rotation (ball -> view), angular velocity rad/s about view x / y
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  function hash(x, y, z) { let h = (x * 374761393 + y * 668265263 + z * 2147483647) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; }
  function makeBump() {
    const out = new Float32Array(MW * MH), S = 22;
    for (let j = 0; j < MH; j++) { const lat = (0.5 - (j + 0.5) / MH) * Math.PI, cl = Math.cos(lat), y = Math.sin(lat);
      for (let i = 0; i < MW; i++) { const lon = ((i + 0.5) / MW) * 2 * Math.PI - Math.PI, x = cl * Math.sin(lon), z = cl * Math.cos(lon);
        const px = x * S, py = y * S, pz = z * S, cx = Math.floor(px), cy = Math.floor(py), cz = Math.floor(pz); let f1 = 9, f2 = 9;
        for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
          const gx = cx + a, gy = cy + b, gz = cz + c, dx = gx + hash(gx, gy, gz) - px, dy = gy + hash(gy, gz, gx) - py, dz = gz + hash(gz, gx, gy) - pz, d = dx * dx + dy * dy + dz * dz;
          if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) f2 = d; }
        const e = Math.sqrt(f2) - Math.sqrt(f1); out[j * MW + i] = Math.min(1, e * 3) - 0.6 + Math.sqrt(f1) * 0.3; } }
    bump = out; draw();
  }
  function makeText() {
    const c = document.createElement('canvas'); c.width = c.height = TS; const t = c.getContext('2d');
    t.fillStyle = '#000'; t.textAlign = 'center'; t.textBaseline = 'middle'; t.font = '600 30px Inter, sans-serif'; t.fillText('GOLEM', TS / 2, TS / 2);
    t.font = '600 11px Inter, sans-serif'; t.fillText('TEXTURED · BIG BRO', TS / 2, TS / 2 + 30);
    const d = t.getImageData(0, 0, TS, TS).data; text = new Float32Array(TS * TS); for (let k = 0; k < TS * TS; k++) text[k] = d[k * 4 + 3] / 255;
  }
  function setup() {
    const css = host.clientWidth || 150, n = Math.max(80, Math.min(300, Math.round(css * Math.min(devicePixelRatio || 1, 2))));
    if (n === N) return; N = n; cv.width = cv.height = N; img = g.createImageData(N, N);
    pix = []; const L = [-0.45, -0.55, 0.7], ln = Math.hypot(...L); L.forEach((v, i) => L[i] = v / ln);
    for (let py = 0; py < N; py++) for (let px = 0; px < N; px++) {
      const x = (px + 0.5) / N * 2 - 1, y = (py + 0.5) / N * 2 - 1, r2 = x * x + y * y; if (r2 > 1) continue;
      const z = Math.sqrt(1 - r2), dif = Math.max(0, x * L[0] + y * L[1] + z * L[2]), h = [L[0], L[1], L[2] + 1], hn = Math.hypot(...h), spec = Math.pow(Math.max(0, (x * h[0] + y * h[1] + z * h[2]) / hn), 40);
      pix.push(py * N + px, x, -y, z, 0.32 + dif * 0.78, spec, Math.min(1, (1 - z) * 1.1), Math.min(1, (1 - Math.sqrt(r2)) * N / 2)); }
  }
  const COLS = {white: [[250, 244, 238], [160, 96, 90]], orange: [[255, 160, 70], [150, 60, 30]], yellow: [[255, 224, 96], [160, 110, 30]], navy: [[60, 84, 140], [14, 22, 46]]};
  function draw() {
    if (!N) setup(); if (!N || !img) return; const d = img.data; d.fill(0); const [A, Rim] = COLS[(S.settings && S.settings.ball) || 'white'] || COLS.white;
    const [a, b, c, e, f, h, k, l, m] = R;
    for (let q = 0; q < pix.length; q += 8) {
      const o = pix[q] * 4, x = pix[q + 1], y = pix[q + 2], z = pix[q + 3];
      const bx = a * x + e * y + k * z, by = b * x + f * y + l * z, bz = c * x + h * y + m * z; // ball-space direction (R transposed)
      let rel = 0;
      if (bz > PANEL) { const u = bx / TR, v = -by / TR, tx = Math.round((u * 0.5 + 0.5) * (TS - 1)), ty = Math.round((v * 0.5 + 0.5) * (TS - 1)); if (text && tx >= 0 && ty >= 0 && tx < TS && ty < TS) rel = -0.2 * text[ty * TS + tx]; }
      else if (bz > GROOVE) rel = -0.2;
      else if (bump) { const lon = Math.atan2(bx, bz), lat = Math.asin(Math.max(-1, Math.min(1, by))), i = ((lon + Math.PI) / (2 * Math.PI) * MW) | 0, j = ((0.5 - lat / Math.PI) * MH) | 0; rel = bump[Math.min(MH - 1, j) * MW + Math.min(MW - 1, i)] * 0.1; }
      const sh = pix[q + 4] * (1 + rel), sp = pix[q + 5] * (bz > PANEL ? 0.55 : 0.18), t = pix[q + 6] * pix[q + 6] * 0.55;
      d[o] = Math.min(255, (A[0] * (1 - t) + Rim[0] * t) * sh + sp * 255); d[o + 1] = Math.min(255, (A[1] * (1 - t) + Rim[1] * t) * sh + sp * 255); d[o + 2] = Math.min(255, (A[2] * (1 - t) + Rim[2] * t) * sh + sp * 255); d[o + 3] = 255 * pix[q + 7];
    }
    g.putImageData(img, 0, 0);
  }
  function rot(ax, ay, ang) { // rotate R about a view-space axis in the x/y plane
    const n = Math.hypot(ax, ay); if (!n || !ang) return; const ux = ax / n, uy = ay / n, s = Math.sin(ang), co = Math.cos(ang), t = 1 - co;
    const M = [t * ux * ux + co, t * ux * uy, s * uy, t * ux * uy, t * uy * uy + co, -s * ux, -s * uy, s * ux, co], o = R.slice();
    for (let r = 0; r < 3; r++) for (let col = 0; col < 3; col++) R[r * 3 + col] = M[r * 3] * o[col] + M[r * 3 + 1] * o[3 + col] + M[r * 3 + 2] * o[6 + col];
    // keep R orthonormal
    const nr = (i) => { const L = Math.hypot(R[i], R[i + 1], R[i + 2]); R[i] /= L; R[i + 1] /= L; R[i + 2] /= L; }; nr(0); nr(3); nr(6);
  }
  let drag = null, moved = false, last = performance.now();
  cv.addEventListener('pointerdown', e => { drag = {x: e.clientX, y: e.clientY, t: performance.now()}; moved = false; vx = vy = 0; try { cv.setPointerCapture(e.pointerId); } catch (er) {} });
  cv.addEventListener('pointermove', e => { if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y, now = performance.now(), dt = Math.max(8, now - drag.t) / 1000, r = (cv.clientWidth || 150) / 2;
    if (Math.abs(dx) + Math.abs(dy) > 3) moved = true; const ang = Math.hypot(dx, dy) / r; rot(dy, dx, ang); // drag spins the ball under your finger
    vx = dy / r / dt; vy = dx / r / dt; drag = {x: e.clientX, y: e.clientY, t: now}; draw(); });
  const end = () => { if (drag && performance.now() - drag.t > 90) vx = vy = 0; drag = null; };
  cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
  host.addEventListener('click', e => { if (moved) { e.stopPropagation(); e.preventDefault(); moved = false; } }, true);
  cv.style.touchAction = 'none';
  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!drag && document.body.classList.contains('onhome') && !document.hidden) {
      const sp = Math.hypot(vx, vy);
      if (sp > 0.05) { rot(vx, vy, sp * dt); const fr = Math.pow(0.35, dt); vx *= fr; vy *= fr; draw(); }
      else if (!reduce) { vx = vy = 0; rot(0, 1, 0.18 * dt); draw(); }
    }
    requestAnimationFrame(loop);
  }
  makeText(); setup(); draw(); setTimeout(makeBump, 60);
  new ResizeObserver(() => { const n = N; setup(); if (N !== n) draw(); }).observe(host);
  requestAnimationFrame(loop);
})();

/* ---------- task orbs: one small orb per thing still to do, orbiting the ball ---------- */
(() => {
  const core = $('.icore'), orb = $('#orb'); if (!core || !orb) return;
  const lay = document.createElement('div'); lay.id = 'torbs'; core.appendChild(lay);
  const card = document.createElement('div'); card.id = 'tcard'; card.hidden = true; core.appendChild(card);
  const hashf = (i, k) => { const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); }; // fixed per-orb wobble
  let tasks = [], ang = 0, paused = false, overOrb = null, pinned = null, last = performance.now(), sig = '';
  const TILT = -18 * Math.PI / 180, RX = 250 / 520, RY = 70 / 520; // same tilted ellipse as the drawn ring
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  function list() {
    // only work that is already assigned (open on Canvas)
    const now = new Date(), as = openAssign().filter(a => { if (isStd(a)) return false; if (a.hideTill && a.hideTill > now) return false; const u = unlockFor(a); return !(u && u.unlock && u.unlock > now); }).map(a => { const hh = hoursTo(a.due); return {k: 'as:' + (a.id || a.key || a.title), kind: 'school', title: a.title, sub: (a.course ? short(a.course) + ' · ' : '') + (a.due ? (hh < 0 ? 'Overdue · ' : 'Due ') + fmtDate(String(a.due).slice(0, 10)) + (String(a.due).length > 10 ? ' ' + fmtTime(new Date(a.due)) : '') : 'No due date'), hot: a.due && hh < 24, url: safeUrl(a.url || (unlockFor(a) || {}).url || asgLink(a.title) || '')}; });
    return as.slice(0, 24);
  }
  function build() {
    tasks = list(); const s = tasks.map(t => t.k).join('|'); if (s === sig) return; sig = s;
    lay.innerHTML = tasks.map((t, i) => `<button type="button" class="tor ${t.kind}${t.hot ? ' hot' : ''}" data-ti="${i}" aria-label="${esc(t.title)}"></button>`).join('');
    if (pinned && !tasks.some(t => t.k === pinned)) { pinned = null; card.hidden = true; }
  }
  function place() {
    const ob = orb.getBoundingClientRect(), cb = core.getBoundingClientRect(), w = ob.width, cx = ob.left - cb.left + w / 2, cy = ob.top - cb.top + ob.height / 2, n = tasks.length;
    lay.querySelectorAll('.tor').forEach((el, i) => {
      const j1 = hashf(i, 1), j2 = hashf(i, 2), j3 = hashf(i, 3), sp = 0.75 + j3 * 0.6, a = ang * sp + i / n * Math.PI * 2 + j1 * 0.5, rs = 0.84 + j1 * 0.3, tl = TILT + (j2 - 0.5) * 0.35, ry = RY * (0.7 + j2 * 0.9), ex = Math.cos(a) * RX * rs * w, ey = Math.sin(a) * ry * w, x = ex * Math.cos(tl) - ey * Math.sin(tl), y = ex * Math.sin(tl) + ey * Math.cos(tl);
      const back = Math.sin(a) < 0, hidden = back && Math.hypot(x, y) < w * 0.21; // behind the ball
      el.style.transform = `translate(${(cx + x).toFixed(1)}px, ${(cy + y).toFixed(1)}px) translate(-50%, -50%) scale(${back ? .72 : 1})`;
      el.style.opacity = hidden ? .08 : back ? .55 : 1; el.style.pointerEvents = hidden ? 'none' : 'auto'; el.style.zIndex = back ? 1 : 4;
    });
    if (!card.hidden && card.dataset.ti != null) pos(lay.querySelector(`[data-ti="${card.dataset.ti}"]`));
  }
  function pos(el) { if (!el) return; const cb = core.getBoundingClientRect(), r = el.getBoundingClientRect(); let x = r.left - cb.left + r.width / 2, y = r.top - cb.top - 12; card.style.left = Math.max(8, Math.min(cb.width - 268, x - 130)) + 'px'; card.style.top = Math.max(0, y - card.offsetHeight) + 'px'; }
  function show(i) {
    const t = tasks[i]; if (!t) return; card.dataset.ti = i;
    card.innerHTML = `<div class="tk">${t.kind === 'school' ? '📚 School' : '🥍 Training'}</div><div class="tt">${esc(t.title)}</div><div class="ts${t.hot ? ' hot' : ''}">${esc(t.sub)}</div><div class="row" style="gap:6px;margin-top:8px">${t.kind === 'school' ? (t.url ? `<a class="btn sm pri" href="${esc(t.url)}" target="_blank" rel="noopener">Open in Canvas ↗</a>` : '') + '<a class="btn sm" href="#school">School</a>' : '<button type="button" class="btn sm pri" data-topen="sched">Open today’s plan</button>'}</div>`;
    card.hidden = false; pos(lay.querySelector(`[data-ti="${i}"]`));
  }
  lay.addEventListener('mouseover', e => { const b = e.target.closest('.tor'); if (!b) return; overOrb = b; paused = true; show(+b.dataset.ti); });
  lay.addEventListener('mouseout', e => { const b = e.target.closest('.tor'); if (b && !card.matches(':hover') && !pinned) setTimeout(() => { if (!card.matches(':hover') && !lay.querySelector('.tor:hover') && !pinned) card.hidden = true; }, 250); overOrb = null; });
  lay.addEventListener('click', e => { const b = e.target.closest('.tor'); if (!b) return; const t = tasks[+b.dataset.ti]; pinned = pinned === t.k ? null : t.k; show(+b.dataset.ti); });
  card.addEventListener('mouseleave', () => { if (!pinned) card.hidden = true; });
  card.addEventListener('click', e => { if (e.target.closest('[data-topen="sched"]')) { card.hidden = true; pinned = null; const sb = $('#schedbtn'); if (sb) sb.click(); } else if (e.target.closest('a')) { card.hidden = true; pinned = null; } });
  document.addEventListener('click', e => { if (pinned && !e.target.closest('#tcard') && !e.target.closest('.tor')) { pinned = null; card.hidden = true; } });
  core.addEventListener('mousemove', e => { // stop the orbs while the mouse is on the ring
    const ob = orb.getBoundingClientRect(), w = ob.width, x = e.clientX - (ob.left + w / 2), y = e.clientY - (ob.top + ob.height / 2);
    const ux = x * Math.cos(-TILT) - y * Math.sin(-TILT), uy = x * Math.sin(-TILT) + y * Math.cos(-TILT), r = Math.hypot(ux / (RX * w), uy / (RY * w));
    paused = !!overOrb || !card.hidden || (r > 0.72 && r < 1.3);
  });
  core.addEventListener('mouseleave', () => { paused = !!pinned; });
  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (document.body.classList.contains('onhome') && !document.hidden) { if (!paused && !pinned && !reduce) ang += dt * 0.22; place(); }
    requestAnimationFrame(loop);
  }
  build(); setInterval(build, 4000); window.__torbs = build; requestAnimationFrame(loop);
})();
}
