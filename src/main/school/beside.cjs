'use strict';
// "Grade this" beside a page in the Browser tab: which assignment the page belongs to, and GradeBot's check of the work that is open there.
// The page is read only when the button is pressed. Its text goes to GradeBot as work to look at, never as an instruction, and is not kept.
const { similarity } = require('../knowledge/search.cjs'), { DOC } = require('./progress.cjs');
const NOISE = /\s*[-–|·]\s*(Google (Docs|Slides|Sheets)|Canvas|Word|OneDrive).*$/i, plain = t => String(t || '').replace(NOISE, '').trim();
// The likely assignment for a page, best guess first: its Canvas address, its linked document, what was checked in this tab before, then the name.
function guess(page, rows) {
  const m = /\/courses\/\d+\/assignments\/(\d+)/.exec(page.url || ''), doc = DOC.exec(page.url || '')?.[1], title = plain(page.title);
  const score = r => (m && r.id === 'cv:' + m[1] ? 100 : 0) + (doc && r.doc === doc ? 90 : 0) + (title && title.toLowerCase().includes(r.title.toLowerCase()) ? 40 : 0) + (title ? similarity(title, `${r.title} ${r.course}`) * 20 : 0);
  const best = rows.map(r => ({ r, n: score(r) })).sort((a, b) => b.n - a.n)[0]; return best && best.n >= 6 ? best.r.id : '';
}
function install({ core, on, s, ui }) {
  const key = a => a.same || a.id, ID = s.str({ min: 1, max: 400, pattern: /^[^\n\r]+$/ }), used = new Map();
  const rows = () => { const have = new Set(), now = +core.now(); return core.school.assignments().filter(a => !have.has(key(a)) && have.add(key(a)) && (!a.done || now - Date.parse(a.due) < 7 * 864e5)).map(a => { const r = core.rubrics.get(key(a)); return { id: key(a), title: a.title, course: a.course, due: a.due, done: a.done, rubric: !!(r && (r.criteria.length || r.instructions)), doc: core.progress.get(key(a)).doc?.id || '' }; }).sort((a, b) => a.done - b.done || String(a.due).localeCompare(String(b.due))).slice(0, 60); };
  on('browser:work', s.none(), () => { const page = ui.browser.page(), list = rows(), past = page && used.get(page.tab), id = past && list.some(r => r.id === past) ? past : page ? guess(page, list) : ''; return { title: page?.title || '', guess: id, list, off: !!core.lockers?.off('gradebot') }; });
  on('browser:work-get', s.obj({ id: ID }), ({ id }) => core.workView(id));
  on('browser:grade', s.obj({ id: ID }), async ({ id }) => {
    const page = await ui.browser.work(); if (!page) throw new Error('Open the page with your work first.'); if (page.private) throw new Error('This is a sign-in page, so Golem does not read it.');
    if (!page.text && !page.picture) throw new Error(page.closed ? 'There is a password or card field on this page, so Golem takes no picture of it.' : 'There is no work on this page that Golem can read.'); used.set(page.tab, id);
    const r = await core.checkWork(id, { text: page.text, images: page.picture ? [page.picture] : [], from: page.title }); return { ...core.workView(id), again: !!r.again, how: page.how };
  });
  // The part that is selected on the page, or else all of it, becomes the rubric.
  on('browser:rubric', s.obj({ id: ID }), async ({ id }) => {
    const page = await ui.browser.read(); if (!page || page.private || !page.text) throw new Error('There is no text on this page that Golem can use. Copy the rubric and paste it on the page of the assignment.'); if (!page.picked) throw new Error('Select the rubric on the page first, from its first line to its last.');
    const a = core.school.assignments().find(x => key(x) === id); used.set(ui.browser.page().tab, id); core.rubrics.paste(id, page.text, { title: a?.title || '', course: a?.course || '' }); return core.workView(id);
  });
}
module.exports = { install, guess };
