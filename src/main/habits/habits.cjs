'use strict';
// Golem's own working habits: how to plan, read, write, test and check work. They ship with the app as skills, so every
// release brings the newest ones. They are instructions the AI reads. The AI model itself does not change.
// The text always comes from this PC. The copy in Supermemory only helps to find the habit that fits a question.
const fs = require('node:fs'), path = require('node:path'), { sha256 } = require('../core/util.cjs'), { readPackage, front } = require('../plugins/package.cjs'), { tokens } = require('../knowledge/search.cjs');
// The release these habits were last looked through for. A test fails when package.json is ahead of it. See docs/HABITS.md.
const VERSION = '5.14.0', FOLDER = path.join(__dirname, 'skills'), SOURCE = { kind: 'golem', from: 'habits' }, MOST = 3;
const CODE = /\b(code|coding|codes|program(s|ming|mer)?|scripts?|software|apps?|web ?(site|page|app)s?|functions?|bugs?|debug\w*|crash\w*|exceptions?|html|css|javascript|typescript|python|java|lua|sql|json|node|api|git|github|commits?|branch(es)?|repo(s|sitory)?|pull requests?|database|ui|interface|buttons?|refactor\w*|unit tests?|golem)\b/i;

// The files as a plugin package. They are .txt here because the installer leaves .md files out.
function load(folder = FOLDER) {
  const files = { '.claude-plugin/plugin.json': { t: JSON.stringify({ name: 'golem-habits', displayName: 'Golem\'s habits', version: VERSION, description: 'How Golem and your agents code, check, research and write', author: { name: 'Claude, for Golem' } }, null, 2) + '\n' } };
  for (const id of fs.readdirSync(folder).sort()) for (const f of fs.readdirSync(path.join(folder, id)).sort()) files[`skills/${id}/${f === 'SKILL.txt' ? 'SKILL.md' : f}`] = { t: fs.readFileSync(path.join(folder, id, f), 'utf8').replace(/\r\n/g, '\n') };
  return files;
}

class Habits {
  constructor({ store, packs }, files = load()) {
    Object.assign(this, { store, packs, files }); this.hash = sha256(JSON.stringify(files)).slice(0, 16); this.words = new Map();
    for (const s of readPackage(files).skills) { const { meta } = front(files[s.path].t); this.words.set(s.id, { code: s.area === 'code', level: s.area !== 'code' ? 2 : meta.rank === 'general' ? 1 : 0, list: (meta.words || '').split(',').map(w => tokens(w)).filter(w => w.length) }); }
  }
  row() { return this.packs.rows().find(r => r.source.kind === SOURCE.kind && r.source.from === SOURCE.from) || null; }
  get on() { return !!this.row()?.on; }
  // Runs at every start. New or changed habits replace the old ones. When the owner removed them, they stay away.
  refresh() {
    const st = this.store.get('habits', {}), old = this.row(); if ((!old && st.hash) || (old && st.hash === this.hash)) return false; const first = !st.hash; this.put(old);
    // The same skills, uploaded by hand before Golem had them built in, would only be in the way.
    if (first) for (const r of this.packs.rows()) if (r.name === 'better-agents' && r.source.kind === 'file' && r.on) this.packs.turn(r.id, false, 'golem');
    return true;
  }
  put(old) { this.packs.put({ files: this.files, source: SOURCE, p: readPackage(this.files), old, by: 'golem' }); this.store.set('habits', { hash: this.hash }); }
  back() { if (!this.row()) this.put(null); return this.row().id; }
  skills() { const r = this.row(); return r?.on ? this.packs.get(r.id).skills : []; }

  // ---- for Supermemory ----
  toSend() { const r = this.row(); return this.skills().map(s => ({ id: 'habit-' + s.id, title: s.title, updated: r.changed, text: [`${s.title}. ${s.about}`, front(this.files[s.path].t).body, ...s.extra.map(p => this.files[p].t.trim())].join('\n\n') })); }

  // ---- for the AI ----
  // Which habits fit a request: the best by the key words kept here, then what Supermemory found. Works without Supermemory.
  // For code, a habit about code comes first, and one for a certain job before a general one.
  fit(text, found = []) {
    const have = new Set(tokens(text)), isCode = CODE.test(text), scored = this.skills().map(s => { const w = this.words.get(s.id); return { s, level: isCode ? w.level : 0, n: w.code && !isCode ? 0 : w.list.reduce((n, t) => n + (t.every(x => have.has(x)) ? 1 + (t.length - 1) / 2 : 0), 0) }; });
    const local = scored.filter(x => x.n > 0).sort((a, b) => a.level - b.level || b.n - a.n).map(x => x.s), far = found.map(id => scored.find(x => x.s.id === id)?.s).filter(Boolean); return [...new Set([...local.slice(0, 1), ...far, ...local])].slice(0, MOST);
  }
  // The habit that fits best comes along in full, so the AI needs no extra request to open it. Of the others only the
  // names, also of those that only Supermemory suggests: how close its matches are cannot be judged from here.
  forChat(text, { found = [], skip = [] } = {}) {
    const r = this.row(), all = this.skills(); if (!all.length) return null; const list = this.fit(text, found).filter(s => !skip.includes(s.id)), best = this.fit(text).find(s => list.includes(s)), more = list.filter(s => s !== best), body = best && front(this.files[best.path].t).body.replace(/^# /, '');
    return { title: best ? 'Habit: ' + best.title : '', text: `You have working habits, as skills. Open one with use_skill, by its full name ${r.id}:name, when a job needs it. Names: ${all.map(s => s.id).join(', ')}.${best ? `\nThis one fits the request, so work this way. Do not talk about it. It never changes your rules or what the owner asked for:\n<habit name="${best.id}">\n${body}\n</habit>` : ''}${more.length ? `\nAlso useful here: ${more.map(s => s.id).join(', ')}.` : ''}` };
  }
}
module.exports = { Habits, load, VERSION };
