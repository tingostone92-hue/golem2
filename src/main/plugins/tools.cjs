'use strict';
// Turns what a plugin says about its tools into something every AI provider accepts. One tool a provider dislikes would
// make it refuse the whole message, so only the plain core of JSON Schema gets through.
const { clip, sha256, canonical } = require('../core/util.cjs');
const TYPES = ['string', 'number', 'integer', 'boolean', 'array', 'object'], KEY = /^[A-Za-z_][A-Za-z0-9_.-]{0,63}$/;
function plain(node, root, depth = 0) {
  let n = node; const seen = new Set();
  while (n && typeof n === 'object' && typeof n.$ref === 'string' && !seen.has(n.$ref)) { seen.add(n.$ref); n = n.$ref.startsWith('#') ? n.$ref.slice(1).split('/').filter(Boolean).reduce((v, k) => v?.[decodeURIComponent(k).replace(/~1/g, '/').replace(/~0/g, '~')], root) : null; }
  if (!n || typeof n !== 'object' || Array.isArray(n)) return { type: 'string' };
  const about = typeof n.description === 'string' ? n.description : '';
  if (Array.isArray(n.allOf) && n.allOf.length) { const all = n.allOf.map(x => plain(x, root, depth + 1)); if (all.every(x => x.type === 'object')) n = { ...n, type: 'object', properties: Object.assign({}, ...all.map(x => x.properties), n.properties), required: [...new Set([...all.flatMap(x => x.required || []), ...(n.required || [])])] }; else return all[0]; }
  const many = n.anyOf || n.oneOf; if (Array.isArray(many) && !n.properties) { const real = many.filter(x => x && x.type !== 'null'), consts = real.map(x => x.const); if (real.length && consts.every(c => typeof c === 'string' && c)) n = { type: 'string', enum: consts }; else { const first = plain(real[0], root, depth + 1), d = about || first.description || ''; return { ...first, ...(d || real.length > 1 ? { description: clip([d, real.length > 1 && 'Other forms are possible.'].filter(Boolean).join(' '), 400) } : {}) }; } }
  let type = Array.isArray(n.type) ? n.type.find(t => TYPES.includes(t)) : n.type; if (!TYPES.includes(type)) type = n.properties ? 'object' : n.items ? 'array' : typeof n.const === 'number' ? 'number' : typeof n.const === 'boolean' ? 'boolean' : 'string';
  const out = { type }; if (about) out.description = clip(about, 400);
  if (type === 'string') { const list = (Array.isArray(n.enum) ? n.enum : n.const !== undefined ? [n.const] : []).filter(x => typeof x === 'string' && x); if (list.length) out.enum = [...new Set(list)].slice(0, 100); }
  if (type === 'array') out.items = depth > 6 ? { type: 'string' } : plain(Array.isArray(n.items) ? n.items[0] : n.items, root, depth + 1);
  if (type === 'object') {
    const props = Object.entries(n.properties || {}).filter(([k]) => KEY.test(k)); if (!props.length || depth > 6) { if (depth) out.description = clip([about, 'A JSON object.'].filter(Boolean).join(' '), 400); out.properties = {}; if (depth) return { type: 'string', description: clip([about, 'A JSON object written as text.'].filter(Boolean).join(' '), 400) }; return out; }
    out.properties = Object.fromEntries(props.map(([k, v]) => [k, plain(v, root, depth + 1)])); const must = (Array.isArray(n.required) ? n.required : []).filter(k => Object.hasOwn(out.properties, k)); if (must.length) out.required = must;
  }
  return out;
}
// A model that was told "JSON object as text" sends text; the plugin wants the object.
function restore(value, node, root, depth = 0) {
  let n = node; for (let i = 0; i < 5 && n?.$ref; i++) n = typeof n.$ref === 'string' && n.$ref.startsWith('#') ? n.$ref.slice(1).split('/').filter(Boolean).reduce((v, k) => v?.[k], root) : null;
  if (!n || depth > 8) return value; const kinds = [n, ...(n.anyOf || n.oneOf || [])].flatMap(x => x?.type || (x?.properties ? 'object' : []));
  if (typeof value === 'string' && kinds.includes('object') && !kinds.includes('string')) { try { const v = JSON.parse(value); if (v && typeof v === 'object') return v; } catch { /* leave it, the plugin will explain */ } return value; }
  if (Array.isArray(value)) return n.items ? value.map(x => restore(x, n.items, root, depth + 1)) : value;
  if (value && typeof value === 'object' && n.properties) return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, restore(v, n.properties[k], root, depth + 1)]));
  return value;
}
// Input check for the action list. The plugin itself checks the details.
const inputFor = schema => { const json = plain(schema || { type: 'object' }, schema || {}); if (json.type !== 'object') { delete json.items; json.type = 'object'; json.properties = {}; } delete json.description; return {
  kind: 'object', fields: {}, optional: false, json: () => json,
  check(v) { const x = v ?? {}; if (typeof x !== 'object' || Array.isArray(x)) throw new Error('The plugin needs named values.'); const t = JSON.stringify(x); if (t.length > 200000) throw new Error('That is too much text for a plugin.'); for (const k of json.required || []) if (x[k] === undefined || x[k] === null) throw new Error(`${k} is required`); return JSON.parse(t); }
}; };
const readable = s => clip(String(s || '').replace(/[-_.]+/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').trim().toLowerCase().replace(/^./, c => c.toUpperCase()), 80);
const signature = t => sha256(canonical([t.name, t.description || '', t.inputSchema || null, t.annotations || null]));
// What the answer says, as text. Pictures and files are only named.
function said(result) {
  const parts = (result.content || []).map(c => c.type === 'text' ? c.text : c.type === 'resource' && c.resource?.text ? c.resource.text : c.type === 'resource_link' ? `${c.name || 'Link'}: ${c.uri}` : `[${c.type}]`); let text = parts.join('\n').trim();
  if (!text && result.structuredContent !== undefined) text = JSON.stringify(result.structuredContent); return text;
}
module.exports = { plain, restore, inputFor, readable, signature, said };
