'use strict';
// RubricChaser's work, done by plain code: when a teacher posts an assignment, its rubric and instructions are kept on this PC, so they are
// there when the owner starts working. Canvas gives the rubric along with the assignment. One that is only on paper or in a document can be
// pasted. No AI is asked.
const { clip, nowIso, sha256 } = require('../core/util.cjs');
const BOOK = 'rubrics', MOST = 400, OLD = 60 * 864e5, ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: '\'', nbsp: ' ', ndash: '-', mdash: '-', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', hellip: '…', bull: '•' };
const num = v => typeof v === 'number' && Number.isFinite(v) ? v : null;
// The words of a Canvas text, with its lists and its links.
function textOf(html) {
  const links = []; const text = String(html || '').replace(/<(script|style)[\s\S]*?<\/\1>/gi, '').replace(/<a\b[^>]*href="(https:\/\/[^"]+)"[^>]*>([\s\S]*?)<\/a>/gi, (_, u, t) => { const label = t.replace(/<[^>]+>/g, '').trim(); links.push({ url: u.replace(/&amp;/g, '&'), label: clip(label || u, 120) }); return label; }).replace(/<li\b[^>]*>/gi, '\n- ').replace(/<br\s*\/?>|<\/(p|div|h\d|tr|ul|ol|table)>/gi, '\n').replace(/<\/t[dh]>/gi, ' | ').replace(/<[^>]+>/g, '').replace(/&(#x?[\da-f]+|\w+);/gi, (m, x) => x[0] === '#' ? String.fromCodePoint(Math.min(0x10ffff, x[1].toLowerCase() === 'x' ? parseInt(x.slice(2), 16) : +x.slice(1)) || 32) : ENT[x.toLowerCase()] || m).replace(/[ \t]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  return { text: clip(text, 12000), links: links.slice(0, 20) };
}
// Canvas: [{ id, points, description, long_description, ratings: [{ points, description, long_description }] }]
function fromCanvas(rows) {
  return (Array.isArray(rows) ? rows : []).filter(r => r?.description).slice(0, 30).map((r, i) => ({ id: 'c' + (i + 1), name: clip(textOf(r.description).text, 200), about: textOf(r.long_description).text.slice(0, 1500), points: num(r.points), levels: (Array.isArray(r.ratings) ? r.ratings : []).filter(x => x?.description).slice(0, 10).map(x => ({ name: clip(textOf(x.description).text, 160), about: textOf(x.long_description).text.slice(0, 600), points: num(x.points) })).sort((a, b) => (b.points ?? 0) - (a.points ?? 0)) }));
}
// A pasted rubric: one line for each thing, such as "Thesis (10 points): clear and arguable", or a table copied from a document.
function fromText(text) {
  const lines = String(text || '').replace(/\r/g, '').split('\n').map(l => l.trim()).filter(Boolean), out = [], POINTS = /[([]?\s*\/?\s*(\d{1,3}(?:\.\d)?)\s*(?:points?|pts?\.?|p)\b\s*[)\]]?/i;
  for (const raw of lines) {
    const cells = raw.split(/\t|\s*\|\s*/).map(c => c.trim()).filter(Boolean); if (cells.length > 1 && /^(criteri(a|on)|category|rubric)$/i.test(cells[0]) || /^[-|: ]+$/.test(raw)) continue; const line = raw.replace(/^(?:[-•*]|\d{1,2}[.)])\s+/, ''), p = POINTS.exec(line), points = p ? +p[1] : null;
    if (cells.length > 2) { out.push({ name: cells[0].replace(POINTS, '').trim() || cells[0], about: '', points, levels: cells.slice(1).filter(c => !/^\d+(\.\d)?$/.test(c)).map(c => ({ name: clip(c, 600), about: '', points: null })) }); continue; }
    const bare = line.replace(POINTS, ' ').replace(/\s{2,}/g, ' ').trim(), m = /^(.{2,120}?)\s*(?::|\s[-–—]\s)\s*(.+)$/.exec(bare); if (m) out.push({ name: m[1], about: m[2], points, levels: [] }); else if (points === null && out.length && !/^[A-Z][^.]{0,60}$/.test(bare)) out.at(-1).about = `${out.at(-1).about} ${bare}`.trim(); else if (bare.replace(/[^a-z]/gi, '').length > 2) out.push({ name: bare, about: '', points, levels: [] });
  }
  return out.slice(0, 30).map((c, i) => ({ id: 'c' + (i + 1), ...c, name: clip(c.name.replace(/[\s:–—-]+$/, ''), 200), about: clip(c.about, 1500) }));
}
const print = r => sha256(JSON.stringify([r.criteria.map(c => [c.name, c.about, c.points, c.levels]), r.instructions])).slice(0, 16);
class Rubrics {
  constructor({ store, audit, notices, now = () => new Date() }) { Object.assign(this, { store, audit, notices, now }); this.listeners = new Set(); }
  all() { return this.store.get(BOOK, {}); }
  get(id) { return this.all()[id] || null; }
  save(fn) { this.store.update(BOOK, {}, b => { fn(b); const ids = Object.keys(b); if (ids.length > MOST) for (const id of ids.sort((x, y) => b[x].at.localeCompare(b[y].at)).slice(0, ids.length - MOST)) delete b[id]; }); for (const fn2 of this.listeners) fn2(); }
  // Called with what Canvas just said about one class. A rubric is kept from the day the assignment is there.
  fromCanvas(rows, course) {
    const book = this.all(), fresh = [], now = +this.now(); for (const a of rows) {
      const id = 'cv:' + a.id, had = book[id]; if (a.due_at && Date.parse(a.due_at) < now - OLD) continue; const criteria = fromCanvas(a.rubric), { text, links } = textOf(a.description); if (!criteria.length && !text) continue; const next = { id, title: clip(a.name || '', 200), course: clip(course, 120), from: 'Canvas', criteria, instructions: text, links, points: num(a.points_possible) };
      // What the owner pasted stays when Canvas has no rubric of its own.
      if (!criteria.length && had?.from === 'you') Object.assign(next, { from: 'you', criteria: had.criteria }); next.print = print(next); if (had?.print === next.print) continue; fresh.push({ next, had });
    }
    if (!fresh.length) return; const at = nowIso(); this.save(b => { for (const { next, had } of fresh) b[next.id] = { ...next, at: had?.at || at, changed: had ? at : '' }; });
    // A rubric that changes after it was there is worth knowing. A new one only shows on the School page.
    for (const { next, had } of fresh) if (had?.criteria.length && next.from === 'Canvas' && JSON.stringify(had.criteria) !== JSON.stringify(next.criteria)) this.notices?.add({ key: 'rubric-' + next.id + next.print, title: `The rubric for ${next.title} changed`, body: next.course, open: 'school/' + encodeURIComponent(next.id), source: 'RubricChaser', why: 'Your teacher changed it in Canvas after you got it' });
  }
  paste(id, text, { title = '', course = '' } = {}) { const criteria = fromText(text); if (!criteria.length) throw new Error('Golem found no lines in it. Put each part of the rubric on a line of its own.'); const at = nowIso(); this.save(b => { const had = b[id] || { id, title, course, instructions: '', links: [], points: null, at }; b[id] = { ...had, from: 'you', criteria, changed: had.criteria ? at : '' }; b[id].print = print(b[id]); }); this.audit.add({ actor: 'owner', action: 'Rubric added', target: title }); return this.get(id); }
  remove(id) { this.save(b => { if (b[id]) { b[id].criteria = []; b[id].from = 'Canvas'; b[id].print = ''; } }); }
  // For an AI: short, and without anything that is not about this assignment.
  words(r) { return [r.criteria.length ? 'The rubric:\n' + r.criteria.map(c => `${c.id}. ${c.name}${c.points !== null ? ` (${c.points} points)` : ''}${c.about ? ': ' + c.about : ''}${c.levels.length ? '\n' + c.levels.map((l, i) => `   ${i ? '-' : '- best:'} ${l.name}${l.about ? ': ' + l.about : ''}`).join('\n') : ''}`).join('\n') : '', r.instructions && 'The instructions of the teacher:\n' + r.instructions.slice(0, 6000)].filter(Boolean).join('\n\n'); }
}
module.exports = { Rubrics, fromCanvas, fromText, textOf };
