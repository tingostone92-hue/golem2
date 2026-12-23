'use strict';
// Notes, documents, saved pages and research reports. The text is stored apart from the list so searching stays quick.
const zlib = require('node:zlib'), { newId, nowIso, clip } = require('../core/util.cjs'), pdf = require('./pdf-text.cjs'), { plain } = require('./search.cjs');
const TYPES = ['note', 'document', 'page', 'report'];
// Reads one file out of a .docx (a zip). Only what Word itself writes is supported.
function unzip(buf, want) {
  let e = buf.length - 22; while (e >= 0 && buf.readUInt32LE(e) !== 0x06054b50) e--; if (e < 0) throw new Error('That is not a Word document.'); let at = buf.readUInt32LE(e + 16);
  for (let i = 0; i < buf.readUInt16LE(e + 10); i++) { if (buf.readUInt32LE(at) !== 0x02014b50) break; const method = buf.readUInt16LE(at + 10), size = buf.readUInt32LE(at + 20), nl = buf.readUInt16LE(at + 28), name = buf.toString('utf8', at + 46, at + 46 + nl), off = buf.readUInt32LE(at + 42); if (name === want) { const start = off + 30 + buf.readUInt16LE(off + 26) + buf.readUInt16LE(off + 28), raw = buf.subarray(start, start + size); return method === 0 ? raw : zlib.inflateRawSync(raw, { maxOutputLength: 40_000_000 }); } at += 46 + nl + buf.readUInt16LE(at + 30) + buf.readUInt16LE(at + 32); }
  throw new Error('That Word document could not be read.');
}
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: '\'' };
const docx = buf => unzip(buf, 'word/document.xml').toString('utf8').replace(/<w:tab\/>/g, '\t').replace(/<w:br[^>]*\/>|<\/w:p>/g, '\n').replace(/<[^>]+>/g, '').replace(/&(#x?[\da-f]+|\w+);/gi, (m, x) => x[0] === '#' ? String.fromCodePoint(x[1] === 'x' ? parseInt(x.slice(2), 16) : +x.slice(1)) : ENT[x] || m).replace(/\n{3,}/g, '\n\n').trim();
async function textOfFile(name, data) { const ext = String(name).split('.').pop().toLowerCase(); if (ext === 'pdf') return pdf.extract(data); if (ext === 'docx') return docx(data); if (['txt', 'md', 'csv', 'json', 'html', 'htm'].includes(ext)) { const t = data.toString('utf8'); if (t.includes('\u0000')) throw new Error('That file is not plain text.'); return /^html?$/.test(ext) ? require('../research/read.cjs').textOf(require('linkedom').parseHTML(t).document.documentElement) : t; } throw new Error('Golem can read PDF, Word (.docx), text, Markdown, CSV and HTML files.'); }
class Library {
  constructor({ store, audit, files }) { Object.assign(this, { store, audit, files }); }
  all() { return this.store.get('library', []); }
  list(status = 'active') { return this.all().filter(d => status === 'any' || d.status === status); }
  row(id) { const d = this.all().find(x => x.id === id); if (!d) throw new Error('That item is no longer in Knowledge.'); return d; }
  get(id) { return { ...this.row(id), ...this.store.get('doc-' + id, { text: '', versions: [] }) }; }
  add({ type = 'note', title, text = '', project = '', tags = [], source = {}, fileId = '', isPrivate = false }) {
    if (!TYPES.includes(type)) throw new Error('Unknown kind of item.'); const t = nowIso(), row = { id: newId('d'), type, title: clip((title || text.split('\n')[0] || 'Untitled').trim(), 200), project, tags, source: { kind: 'owner', ...source }, fileId, private: isPrivate, status: 'active', size: text.length, preview: clip(plain(text, title || text.split('\n')[0]), 220), links: [], created: t, updated: t };
    this.store.set('doc-' + row.id, { text: text.slice(0, 2_000_000), versions: [] }); this.store.update('library', [], rows => { rows.push(row); }); return row;
  }
  async addFile({ name, type, data }) { const text = await textOfFile(name, data), f = this.files.add({ name, type, data }); return this.add({ type: 'document', title: name.replace(/\.\w{1,5}$/, ''), text, fileId: f.id, source: { kind: 'file', name } }); }
  change(id, fn) { this.row(id); this.store.update('library', [], rows => { const d = rows.find(x => x.id === id); fn(d); d.updated = nowIso(); }); return this.row(id); }
  edit(id, { title, text, project, tags, isPrivate, source }) {
    if (text !== undefined) this.store.update('doc-' + id, { text: '', versions: [] }, b => { if (b.text !== text) { b.versions.unshift({ at: nowIso(), text: b.text }); b.versions.splice(10); b.text = text.slice(0, 2_000_000); } });
    return this.change(id, d => { if (title) d.title = title; if (text !== undefined) { d.size = text.length; d.preview = clip(plain(text, d.title), 220); } if (project !== undefined) d.project = project; if (tags) d.tags = tags; if (isPrivate !== undefined) d.private = isPrivate; if (source) d.source = { ...d.source, ...source }; });
  }
  link(id, other, on) { if (id === other) throw new Error('An item cannot link to itself.'); this.change(id, d => { d.links = d.links.filter(x => x !== other); if (on) d.links.push(other); }); }
  status(id, status) { if (!['active', 'archived', 'deleted'].includes(status)) throw new Error('Unknown state.'); this.change(id, d => { d.status = status; }); this.audit.add({ actor: 'owner', action: 'Knowledge item ' + (status === 'active' ? 'restored' : status), target: this.row(id).title }); }
  purge(days = 30) { const old = new Date(Date.now() - days * 864e5).toISOString(); for (const d of this.all()) if (d.status === 'deleted' && d.updated < old) { this.store.delete('doc-' + d.id); if (d.fileId) try { this.files.remove(d.fileId); } catch { /* already gone */ } this.store.update('library', [], rows => rows.filter(x => x.id !== d.id)); } }
}
module.exports = { Library, textOfFile, TYPES };
