// "Fix with Claude": take a creation to Claude, paste the answer back, and keep what was learned for later projects.
import { h, fill, icon, iconBtn, call, run, toast, dialog, empty } from './lib.js';
import { nav } from './state.js';
const line = (n, drop) => h('div.item.made-note', h('div.grow', h('span', n.rule), h('div.muted.small', `From "${n.title}"`)), iconBtn('trash', 'Delete this note', run(async e => { const el = e.currentTarget.closest('.made-note'); await call('fixes:forget', { id: n.id }); el.remove(); drop?.(); })));
export async function showNotes() { const all = await call('fixes:notes'); await dialog({ title: 'Notes for later projects', wide: true, body: [h('p.muted', 'What Golem learned from fixed versions. Notes that fit go along with every project and creation.'), all.length ? h('div.list.scrollbox', all.map(n => line(n))) : empty('No notes yet. They come from "Fix with Claude".')] }); }

// Saves the pasted answer. Gives back false when it could not be used.
async function keep(text, id) {
  const r = await call('fixes:paste', { ...(id ? { id } : {}), text }); toast(r.from ? `Saved as version ${r.version} of "${r.title}".` : `Saved as a new creation: "${r.title}".`); if (!id) nav.go('creations/' + r.id); if (r.hidden) return;
  call('fixes:learn', { id: r.id, from: r.from, words: r.words }).then(notes => { if (notes.length) toast(`Golem saved ${notes.length === 1 ? 'a note' : notes.length + ' notes'} for later projects.`, { action: 'See them', onaction: run(showNotes), ms: 12000 }); else toast('The fix is saved. There was nothing new to note for later.'); }).catch(e => toast(e.message, { bad: true }));
}
const answerBox = () => h('textarea.input', { rows: 7, placeholder: 'Paste Claude\'s whole answer here, the code and the explanation', 'aria-label': 'Claude\'s answer', spellcheck: false });
const saving = (box, id) => async () => { if (!box.value.trim()) { toast('Paste Claude\'s answer first.', { bad: true }); return undefined; } try { await keep(box.value, id); return true; } catch (e) { toast(e.message, { bad: true }); return undefined; } };
export function fixWithClaude(c, problem = '') {
  const wrong = h('textarea.input', { rows: 2, value: problem, placeholder: 'What is wrong? You can leave this empty.', 'aria-label': 'What is wrong' }), box = answerBox();
  return dialog({ title: `Fix "${c.title}" with Claude`, wide: true, body: [h('h3', '1. Take it to Claude'), wrong, h('div.row', h('button.btn', { onclick: run(async () => { await navigator.clipboard.writeText(await call('fixes:copy', { id: c.id, problem: wrong.value })); toast('Copied. Paste it into a chat with Claude.'); }) }, icon('copy', 15), 'Copy for Claude'), h('button.link', { onclick: run(() => call('app:open', { url: 'https://claude.ai/new' })) }, 'Open Claude')), h('h3', '2. Bring the answer back'), box, h('p.muted.small', 'Golem saves the code as a new version and keeps the old one. It also writes down what was wrong, for later projects.')],
    actions: [{ label: 'Close', value: null }, { label: 'Save the fix', primary: true, value: saving(box, c.id) }] });
}
// From the page with all creations: Golem finds out by itself which one it belongs to.
export function pasteFix() { const box = answerBox(); return dialog({ title: 'Paste a fix from Claude', wide: true, body: [h('p.muted', 'Golem finds the creation it belongs to and saves the code as its next version. When nothing fits, it becomes a new creation.'), box], actions: [{ label: 'Cancel', value: null }, { label: 'Save the fix', primary: true, value: saving(box, '') }], onopen: () => box.focus() }); }
