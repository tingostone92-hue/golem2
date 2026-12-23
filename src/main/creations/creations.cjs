'use strict';
// Things Golem and his agents make: documents, code, web pages and pictures. Each one keeps its versions, encrypted like everything else.
// What is made in a private chat lives only in memory and goes with that chat.
const { newId, clip } = require('../core/util.cjs');
const KINDS = ['document', 'code', 'page', 'picture'], KEEP = 30, MAX = 1000, LIMIT = 400000, LEAST = 10, DATA = 200000;
const EXT = { javascript: 'js', js: 'js', typescript: 'ts', ts: 'ts', jsx: 'jsx', tsx: 'tsx', python: 'py', py: 'py', lua: 'lua', luau: 'luau', html: 'html', css: 'css', json: 'json', java: 'java', c: 'c', cpp: 'cpp', 'c++': 'cpp', csharp: 'cs', cs: 'cs', go: 'go', rust: 'rs', ruby: 'rb', php: 'php', swift: 'swift', kotlin: 'kt', sql: 'sql', bash: 'sh', sh: 'sh', shell: 'sh', powershell: 'ps1', ps1: 'ps1', yaml: 'yml', yml: 'yml', xml: 'xml', svg: 'svg', markdown: 'md', md: 'md', r: 'r', dart: 'dart', toml: 'toml', ini: 'ini', csv: 'csv' };
const NAMES = { js: 'JavaScript', ts: 'TypeScript', jsx: 'React', tsx: 'React', py: 'Python', html: 'HTML', css: 'CSS', json: 'JSON', cs: 'C#', cpp: 'C++', c: 'C', php: 'PHP', sql: 'SQL', sh: 'Shell', ps1: 'PowerShell', yml: 'YAML', xml: 'XML', csv: 'CSV', go: 'Go', rs: 'Rust', rb: 'Ruby', kt: 'Kotlin', r: 'R' };
const NOT_CODE = new Set(['', 'text', 'txt', 'plaintext', 'plain', 'output', 'console', 'log', 'markdown', 'md', 'mermaid', 'diff']);
const extOf = c => c.kind === 'document' ? 'md' : c.kind === 'page' ? 'html' : c.kind === 'picture' ? 'svg' : EXT[c.language] || 'txt';
const nameOf = lang => { const e = EXT[lang] || lang; return NAMES[e] || (lang ? lang[0].toUpperCase() + lang.slice(1) : 'Code'); };
const oneLine = t => clip(String(t).replace(/\s+/g, ' ').trim(), 100);
const isSvg = t => /^\s*(<\?xml[^>]*\?>\s*)?(<!--[\s\S]*?-->\s*)?<svg[\s>]/i.test(t);

// The larger pieces of code in an answer, with what comes before each of them.
function blocks(text) {
  const out = [], rows = String(text || '').split('\n'); let from = 0;
  for (let i = 0; i < rows.length; i++) {
    const m = /^\s*(`{3,}|~{3,})\s*([\w+#.-]*)/.exec(rows[i]); if (!m) continue; const end = new RegExp('^\\s*' + m[1][0] + '{' + m[1].length + ',}\\s*$'), code = []; let j = i + 1; while (j < rows.length && !end.test(rows[j])) code.push(rows[j++]);
    if (j < rows.length) out.push({ language: m[2].toLowerCase(), text: code.join('\n'), raw: rows.slice(i, j + 1).join('\n'), before: rows.slice(from, i).join('\n') }); i = j; from = j + 1; // a block without an end was cut off, so it is left out
  }
  return out;
}
const alike = (a, b) => { const x = new Set(a.split('\n').map(l => l.trim()).filter(Boolean)), y = b.split('\n').map(l => l.trim()).filter(Boolean); return y.length ? y.filter(l => x.has(l)).length / Math.max(y.length, x.size) : 0; };

class Creations {
  constructor({ store, audit, now = () => new Date() }) { Object.assign(this, { store, audit, now }); this.secret = new Map(); this.listeners = new Set(); }
  emit() { for (const fn of this.listeners) fn(); }
  row({ versions, ...c }) { return { ...c, count: versions.length, version: versions.at(-1).n, size: versions.at(-1).text.length }; }
  list({ hidden = false } = {}) { return [...(hidden ? [...this.secret.values()].map(c => this.row(c)) : []), ...this.store.get('creations', [])].sort((a, b) => b.updated.localeCompare(a.updated)); }
  get(id) { const c = this.secret.get(id) || this.store.get('creation-' + id); if (!c) throw new Error('That creation is gone.'); return structuredClone(c); }
  // One version of it, the newest unless a number is given.
  at(id, n = 0) { const c = this.get(id), v = n ? c.versions.find(x => x.n === n) : c.versions.at(-1); if (!v) throw new Error('That version is not kept any more.'); return { ...this.row(c), version: v.n, text: v.text }; }
  put(c) {
    if (this.secret.has(c.id) || c.hidden) { this.secret.set(c.id, c); this.emit(); return c; }
    this.store.set('creation-' + c.id, c); this.store.update('creations', [], rows => { const i = rows.findIndex(x => x.id === c.id), row = this.row(c); if (i < 0) rows.push(row); else rows[i] = row; }); this.emit(); return c;
  }
  check(kind, text) {
    if (!text.trim()) throw new Error('There is nothing in it yet.'); if (text.length > LIMIT) throw new Error('That is too long for one creation. Split it up.');
    if (kind === 'picture' && !isSvg(text)) throw new Error('A picture has to be SVG code that starts with <svg.');
  }
  add({ title, kind, language = '', text, by = 'golem', agent = '', chatId = '', project = '', hidden = false, outside = false, t = this.now().toISOString() }) {
    this.check(kind, text); if (this.store.get('creations', []).length >= MAX) throw new Error(`Golem keeps up to ${MAX} creations. Delete some first.`);
    const c = { id: newId('cr'), title: oneLine(title) || 'Untitled', kind, language: kind === 'code' ? language.toLowerCase().slice(0, 30) : '', created: t, updated: t, agent, chatId, project, ...(hidden ? { hidden } : {}), ...(outside ? { outside } : {}), versions: [{ n: 1, text, t, by }] };
    return this.put(c);
  }
  save(id, text, { by = 'owner', outside = false, title = '', t = this.now().toISOString() } = {}) {
    const c = this.get(id), last = c.versions.at(-1); this.check(c.kind, text); if (title) c.title = oneLine(title); if (text !== last.text) { c.versions.push({ n: last.n + 1, text, t, by }); while (c.versions.length > KEEP) c.versions.shift(); c.updated = t; } if (outside) c.outside = true; return this.put(c);
  }
  // Exact replacements, so a small change does not need the whole text again.
  change(id, edits, more = {}) {
    let { text } = this.at(id);
    for (const { find, replace } of edits) { const n = find ? text.split(find).length - 1 : 0; if (n !== 1) throw new Error(n ? `This is in it ${n} times, so it is not clear which one to change. Include more of the text around it: ${clip(find, 120)}` : `This is not in it, word for word: ${clip(find, 120)}. Read it with read_creation first.`); const at = text.indexOf(find); text = text.slice(0, at) + replace + text.slice(at + find.length); }
    return this.save(id, text, more);
  }
  rename(id, title) { const c = this.get(id); c.title = oneLine(title) || c.title; return this.put(c); }
  remove(id) { const c = this.get(id); if (this.secret.delete(id)) { this.emit(); return; } this.store.delete('creation-' + id); this.store.delete('made-data-' + id); this.store.update('creations', [], rows => rows.filter(x => x.id !== id)); this.audit.add({ actor: 'owner', action: 'Creation deleted', target: c.title }); this.emit(); }
  // What a page saved for itself with localStorage, as { name: text }. It belongs to that one creation and never goes to an AI.
  data(id) { const c = this.secret.get(id); return c ? c.data || {} : this.store.get('made-data-' + id, {}); }
  keep(id, data) {
    const c = this.get(id); if (c.kind !== 'page') throw new Error('Only a page can keep something.'); const rows = Object.entries(data); if (rows.some(([, v]) => typeof v !== 'string') || rows.reduce((n, [k, v]) => n + k.length + v.length, 0) > DATA) throw new Error('That is more than a page may keep.');
    if (this.secret.has(id)) this.secret.get(id).data = data; else if (rows.length) this.store.set('made-data-' + id, data); else this.store.delete('made-data-' + id);
  }
  forgetChat(chatId) { let any = false; for (const [id, c] of this.secret) if (c.chatId === chatId) { this.secret.delete(id); any = true; } if (any) this.emit(); }
  file(id, n) { const c = this.at(id, n); return { name: (c.title.replace(/[^\p{L}\p{N} _.-]/gu, '').replace(/^[. ]+/, '').slice(0, 60).trim() || 'creation') + '.' + extOf(c), text: c.text }; }
  find(words) { const w = String(words || '').toLowerCase().split(/\s+/).filter(Boolean); return this.list().filter(c => w.every(x => `${c.title} ${c.kind} ${c.language}`.toLowerCase().includes(x))); }
  // What the AI should know about the things made in a chat: their names, and the text of the newest one.
  about(chat) {
    const mine = this.list({ hidden: true }).filter(c => c.chatId === chat.id || (chat.project && c.project === chat.project)).slice(0, 12); if (!mine.length) return []; const top = this.at(mine[0].id);
    return [{ kind: 'creation', title: 'Creations in this conversation', text: mine.map(c => `- ${c.id}: "${c.title}" (${c.kind}, version ${c.version})`).join('\n') + '\nTo change one, use change_creation instead of making a new one.', untrusted: false }, ...(top.text.length <= 8000 ? [{ kind: 'creation', title: `Creation "${top.title}" as it is now`, text: top.text, untrusted: !!top.outside }] : [])];
  }
  // Code that was only written into an answer is kept too. The same code again is not; a reworked one becomes the next version.
  // onblock: hears for every piece of code which creation holds it.
  collect(chat, message, { outside = false, onblock = null } = {}) {
    const made = [];
    for (const b of blocks(message.text)) {
      if (NOT_CODE.has(b.language) || b.text.split('\n').filter(l => l.trim()).length < LEAST || b.text.length > LIMIT) continue;
      const kind = b.language === 'svg' || (b.language === 'xml' && isSvg(b.text)) ? 'picture' : b.language === 'html' && /<(!doctype|html|body)[\s>]/i.test(b.text) ? 'page' : 'code'; if (kind === 'picture' && !isSvg(b.text)) continue;
      const by = message.agent || 'golem', t = message.t, near = this.list({ hidden: true }).filter(c => c.chatId === chat.id && c.kind === kind && (kind !== 'code' || c.language === b.language)).map(c => ({ c, text: this.at(c.id).text })); const same = near.find(x => x.text.trim() === b.text.trim()); if (same) { onblock?.(b, same.c); continue; }
      const old = near.find(x => alike(x.text, b.text) >= 0.5), title = oneLine(kind === 'page' && /<title>([^<]{2,100})<\/title>/i.exec(b.text)?.[1] || /(?:^|\n)#{1,6}\s+([^\n]+)\s*[^#]*$/.exec(b.before)?.[1]?.replace(/[*`]/g, '') || `${chat.title} (${kind === 'picture' ? 'picture' : nameOf(b.language)})`);
      const c = old ? this.save(old.c.id, b.text, { by, outside, t }) : this.add({ title, kind, language: b.language, text: b.text, by, agent: message.agent || chat.agent || '', chatId: chat.id, project: chat.project || '', hidden: !!chat.private, outside, t }); made.push(ref(this.row(c))); onblock?.(b, this.row(c));
    }
    return made;
  }
}
// What a chat message keeps about a creation, to show its card.
const ref = c => ({ id: c.id, title: c.title, kind: c.kind, language: c.language, version: c.version });

// ---- showing pages and pictures ----
// They run in a frame of their own at golem://creation, cut off from Golem and from the internet.
const FRAME = "sandbox allow-scripts allow-forms; default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' blob:; worker-src blob:; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; font-src data:; connect-src 'none'; form-action 'none'; base-uri 'none'; frame-ancestors golem://app";
// Runs in the page before everything else. A cut-off page has no storage of its own, so this gives it one: Golem hands it what it
// saved before and keeps what it saves now. A page only ever gets its own. It also tells Golem about errors.
function inPage(saved, most) {
  const make = (start, kept) => {
    const m = new Map(Object.entries(start)); let soon = false;
    const save = () => { if (!kept || soon) return; soon = true; Promise.resolve().then(() => { soon = false; parent.postMessage({ golem: 'keep', data: Object.fromEntries(m) }, '*'); }); };
    const o = {
      getItem: k => m.has(String(k)) ? m.get(String(k)) : null, removeItem: k => { m.delete(String(k)); save(); }, clear: () => { m.clear(); save(); }, key: i => [...m.keys()][i] ?? null, get length() { return m.size; },
      setItem: (k, v) => { k = String(k); v = String(v); let n = k.length + v.length; for (const [a, b] of m) if (a !== k) n += a.length + b.length; if (n > most) throw new DOMException('This page may keep up to 200 KB.', 'QuotaExceededError'); m.set(k, v); save(); }
    };
    return new Proxy(o, { get: (t, k) => k in t ? t[k] : m.get(k), set: (t, k, v) => { o.setItem(k, v); return true; }, deleteProperty: (t, k) => { o.removeItem(k); return true; }, has: (t, k) => k in t || m.has(k), ownKeys: () => [...m.keys()], getOwnPropertyDescriptor: (t, k) => m.has(k) ? { value: m.get(k), writable: true, enumerable: true, configurable: true } : undefined });
  };
  Object.defineProperty(window, 'localStorage', { value: make(saved, true) }); Object.defineProperty(window, 'sessionStorage', { value: make({}, false) });
  const tell = t => parent.postMessage({ golem: 'problem', text: String(t).slice(0, 300) }, '*'); addEventListener('error', e => tell(e.message || 'Something in it could not be loaded.'), true); addEventListener('unhandledrejection', e => tell(e.reason?.message || e.reason));
}
const helper = saved => `<script>(${inPage})(${JSON.stringify(saved).replace(/[<\u2028\u2029]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'))},${DATA})</script>`;
// saved: what this page kept from the last time.
function shown(c, saved = {}) {
  if (c.kind === 'picture') return `<!doctype html><meta charset="utf-8"><title>Picture</title><style>html,body{margin:0;height:100%;background:#fff}body{display:grid;place-items:center}svg{max-width:100vw;max-height:100vh}</style>${c.text.replace(/^\s*<\?xml[^>]*\?>/, '')}`;
  if (c.kind !== 'page') throw new Error('Only pages and pictures are shown this way.'); const at = /^\s*(<!doctype[^>]*>)?\s*(<html(?:\s[^>]*)?>)?\s*(<head(?:\s[^>]*)?>)?/i.exec(c.text)[0]; return (/<!doctype/i.test(at) ? '' : '<!doctype html>') + at + '<meta charset="utf-8">' + helper(saved) + c.text.slice(at.length);
}
module.exports = { Creations, KINDS, LIMIT, FRAME, blocks, alike, isSvg, shown, ref, nameOf };
