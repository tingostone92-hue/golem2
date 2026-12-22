'use strict';
// In-memory full-text search: BM25 with light stemming, word families and prefix matching.
const STOP = new Set('a an the i me my mine is are am was were be been do does did have has had what which who when where why how can could would should will tell about please you your it its of to in for on and or at by with from that this these those know remember if so as not no'.split(' '));
const FAMILIES = [
  ['sport', 'athletic', 'athlete', 'game'], ['position', 'role', 'attack', 'midfield', 'defense', 'defence', 'goalie', 'faceoff', 'fogo'],
  ['school', 'class', 'course', 'schoolwork', 'education', 'homework', 'assignment'], ['goal', 'aim', 'ambition', 'target'],
  ['prefer', 'preference', 'like', 'favorite', 'favourite', 'love', 'enjoy'], ['college', 'university', 'program', 'recruit'],
  ['tournament', 'showcase', 'camp', 'clinic'], ['mail', 'email', 'message', 'inbox'], ['car', 'vehicle'], ['food', 'recipe', 'meal', 'bake', 'cook'],
  ['birthday', 'birth', 'born'], ['study', 'test', 'exam', 'quiz']
];
const stem = w => {
  if (w.length <= 3) return w;
  if (w.endsWith('ies') && w.length > 4) return w.slice(0, -3) + 'y';
  if (/(ss|us|is)$/.test(w)) return w;
  if (/(ches|shes|xes|sses|zes)$/.test(w)) return w.slice(0, -2);
  if (w.endsWith('s')) w = w.slice(0, -1);
  if (w.endsWith('ing') && w.length > 5) w = w.slice(0, -3).replace(/(.)\1$/, '$1');
  else if (w.endsWith('ed') && w.length > 4) w = w.slice(0, -2).replace(/(.)\1$/, '$1');
  return w.length > 4 && w.endsWith('e') ? w.slice(0, -1) : w;
};
const words = t => (String(t ?? '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').match(/[\p{L}\p{N}]+/gu) || []);
const tokens = t => words(t).filter(w => !STOP.has(w)).map(stem);
const RELATED = new Map();
for (const f of FAMILIES) { const g = f.map(stem); for (const w of g) RELATED.set(w, new Set([...(RELATED.get(w) || []), ...g.filter(x => x !== w)])); }

class Index {
  constructor() { this.docs = new Map(); this.df = new Map(); this.total = 0; }
  add(id, { title = '', text = '', data = null }) {
    this.remove(id);
    const tf = new Map(); let len = 0;
    for (const w of tokens(title)) { tf.set(w, (tf.get(w) || 0) + 3); len += 1; }
    for (const w of tokens(text)) { tf.set(w, (tf.get(w) || 0) + 1); len += 1; }
    for (const w of tf.keys()) this.df.set(w, (this.df.get(w) || 0) + 1);
    this.docs.set(id, { tf, len, data }); this.total += len;
  }
  remove(id) {
    const d = this.docs.get(id); if (!d) return;
    for (const w of d.tf.keys()) { const n = this.df.get(w) - 1; if (n) this.df.set(w, n); else this.df.delete(w); }
    this.total -= d.len; this.docs.delete(id);
  }
  search(query, { limit = 20, filter } = {}) {
    const q = [...new Set(tokens(query))]; if (!q.length) return [];
    const weights = new Map(q.map(w => [w, 1]));
    for (const w of q) {
      for (const r of RELATED.get(w) || []) if (!weights.has(r)) weights.set(r, 0.35);
      if (w.length >= 3) for (const t of this.df.keys()) if (t !== w && t.startsWith(w) && !weights.has(t)) weights.set(t, 0.5);
    }
    const N = this.docs.size, avg = this.total / Math.max(1, N) || 1, out = [];
    for (const [id, d] of this.docs) {
      if (filter && !filter(d.data, id)) continue;
      let score = 0, hits = 0;
      for (const [w, weight] of weights) {
        const f = d.tf.get(w); if (!f) continue;
        const idf = Math.log(1 + (N - this.df.get(w) + 0.5) / (this.df.get(w) + 0.5));
        score += weight * idf * (f * 2.2) / (f + 1.2 * (0.25 + 0.75 * d.len / avg));
        if (weight === 1) hits++;
      }
      if (score > 0) out.push({ id, score: score * (0.6 + 0.4 * hits / q.length), data: d.data });
    }
    return out.sort((a, b) => b.score - a.score).slice(0, limit);
  }
}
// Share of words two texts have in common, 0 to 1.
const similarity = (a, b) => { const A = new Set(tokens(a)), B = new Set(tokens(b)); if (!A.size || !B.size) return 0; let n = 0; for (const w of A) if (B.has(w)) n++; return n / (A.size + B.size - n); };
function snippet(text, query, size = 180) {
  const t = String(text || '').replace(/\s+/g, ' ').trim(), q = new Set(tokens(query)); if (t.length <= size) return t;
  let at = 0; for (const m of t.matchAll(/[\p{L}\p{N}]+/gu)) if (q.has(stem(m[0].toLowerCase()))) { at = m.index; break; }
  const from = Math.max(0, at - 60); return (from ? '…' : '') + t.slice(from, from + size).trim() + (from + size < t.length ? '…' : '');
}
// A readable line for lists: no Markdown signs, no repeat of the title.
const plain = (text, title = '') => { const t = String(text || '').slice(0, 6000).replace(/^#{1,6} +/gm, '').replace(/[*_`>|]+/g, ' ').replace(/^\s*[-•] +/gm, '').replace(/\s+/g, ' ').trim(); return title && t.toLowerCase().startsWith(title.toLowerCase()) ? t.slice(title.length).replace(/^[\s·:.-]+/, '') : t; };
module.exports = { plain, Index, tokens, similarity, snippet };
