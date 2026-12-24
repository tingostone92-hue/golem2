'use strict';
// The real test results of what a project made, read by script. What an agent says about its own work does not count.
const { clip } = require('../core/util.cjs'), { lint } = require('../creations/checks.cjs');
async function results({ team, chats, creations }, id, signal) {
  const p = team.settings(id), rows = [], ids = new Set(creations.list({ hidden: true }).filter(c => c.project === id).map(c => c.id)), passed = [], failed = [], untested = [];
  for (const cid of [...(p.tasks || []).map(t => t.chatId), p.chatId, p.talkId].filter(Boolean)) { let chat; try { chat = chats.get(cid); } catch { continue; } for (const m of chat.messages) { for (const s of m.steps || []) { if (s.creation && s.status === 'done') ids.add(s.creation.id); if (s.action === 'test_creation' && s.tests) rows.push({ ...s, t: m.t }); } for (const c of m.creations || []) ids.add(c.id); } }
  rows.sort((a, b) => a.t.localeCompare(b.t));
  for (const cid of ids) {
    let c; try { c = creations.at(cid); } catch { continue; } if (!['page', 'picture'].includes(c.kind)) { if (c.kind === 'code') untested.push(c.title); continue; }
    const row = rows.findLast(r => r.tests.id === cid && r.tests.version === c.version), what = { id: cid, title: c.title, agent: c.agent, outside: !!c.outside }; // a test of an older version says nothing about this one
    if (row) { const all = row.checks || [], ok = all.filter(x => x.ok).length; if (row.status === 'done' && ok === all.length) passed.push({ ...what, text: all.length ? `${ok} of ${all.length} checks passed (${all.map(x => x.name).join('; ')})` : 'it opened without errors' }); else failed.push({ ...what, why: [row.detail, ...all.filter(x => !x.ok).map(x => `Check "${x.name}" failed: ${x.why}`)].join(' ') }); continue; }
    if (!chats.tryOut) { failed.push({ ...what, why: 'Its test did not run.' }); continue; }
    try { const r = await chats.tryOut(c, { signal, checks: [] }), bad = [...r.errors, ...(c.kind === 'page' ? lint(c.text) : [])]; if (bad.length) failed.push({ ...what, why: bad.map(b => clip(b, 200)).join(' ') }); else passed.push({ ...what, text: 'it opened without errors' }); } catch (e) { if (signal?.aborted) throw e; failed.push({ ...what, why: 'Its test could not run: ' + clip(e.message, 160) }); }
  }
  const text = [passed.length && 'Checks that passed:\n' + passed.map(x => `- "${x.title}": ${x.text}`).join('\n'), untested.length && `Not tested, because Golem cannot run this kind of code: ${untested.map(t => `"${t}"`).join(', ')}.`, !passed.length && !failed.length && !untested.length && 'There was nothing in it that can be tested.'].filter(Boolean).join('\n'); return { passed, failed, untested, text };
}
module.exports = { results };
