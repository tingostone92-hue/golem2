'use strict';
// Reads and writes plugin packages in the format Claude's plugins use: a zip with .claude-plugin/plugin.json, skills,
// commands, agents and .mcp.json. Only text and settings are taken from it. Nothing inside a package is ever run.
const { unzipSync, zipSync, strFromU8, strToU8 } = require('fflate'), { clip } = require('../core/util.cjs'), { looksLikeSteering } = require('../ai/policy.cjs');
const MAX_FILE = 2_000_000, MAX_ALL = 12_000_000, MAX_FILES = 1500, TEXT = /\.(md|markdown|txt|json|ya?ml|csv|tsv|html?|css|svg|xml|toml|js|cjs|mjs|ts|py|sh|ps1|sql)$|(^|\/)(LICENSE|NOTICE|README)$/i;
const slug = s => String(s || '').normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48).replace(/-+$/, ''), nice = s => { const t = String(s || '').replace(/[-_]+/g, ' ').trim(); return t.charAt(0).toUpperCase() + t.slice(1); };
const under = (dir, p) => !dir || p.startsWith(dir + '/'), word = v => typeof v === 'string' ? v : '';
// A path inside the package, or nothing when it tries to leave it.
function inside(p) { const parts = String(p).replace(/\\/g, '/').replace(/^\.\//, '').split('/').filter(x => x && x !== '.'); return parts.includes('..') || /^([a-z]:|\/)/i.test(String(p)) ? null : parts.join('/'); }
// keep: which files to take, by their path in the zip. Sizes are checked before anything is unpacked.
function unzip(data, keep = () => true) {
  let n = 0, size = 0; const out = {}; let raw; try {
    raw = unzipSync(new Uint8Array(data), { filter: f => { if (f.name.endsWith('/') || /(^|\/)(__MACOSX|\.git|node_modules)\//.test(f.name) || /(^|\/)\.DS_Store$/.test(f.name)) return false; const p = inside(f.name); if (!p || !keep(p) || f.originalSize > MAX_FILE) return false; size += f.originalSize; if (++n > MAX_FILES || size > MAX_ALL) throw Object.assign(new Error('That plugin is too large for Golem.'), { mine: true }); return true; } });
  } catch (e) { throw e.mine ? e : new Error('That file is not a plugin Golem can open. It should be a .zip or .plugin file.'); }
  let real = 0; for (const [name, body] of Object.entries(raw)) { real += body.length; if (real > MAX_ALL * 1.2) throw new Error('That plugin is too large for Golem.'); out[inside(name)] = body; } return out;
}
// Zips often have one folder around everything.
function root(files) { const names = Object.keys(files), top = names[0]?.split('/')[0]; if (!names.length || names.some(n => !n.startsWith(top + '/')) || ['.claude-plugin', 'skills', 'commands', 'agents', 'hooks'].includes(top)) return files; return root(Object.fromEntries(names.map(n => [n.slice(top.length + 1), files[n]]))); }
const pack = files => Object.fromEntries(Object.entries(files).map(([p, b]) => [p, TEXT.test(p) ? { t: strFromU8(b) } : { b: Buffer.from(b).toString('base64') }]));
const zip = files => Buffer.from(zipSync(Object.fromEntries(Object.entries(files).map(([p, f]) => [p, f.t !== undefined ? strToU8(f.t) : new Uint8Array(Buffer.from(f.b, 'base64'))])), { level: 6 }));

// The few lines between --- at the top of a skill or command. Only the simple forms people use there.
function front(text) {
  const m = /^\uFEFF?---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(text); if (!m) return { meta: {}, body: text.trim() }; const meta = {}, lines = m[1].split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) { const k = /^([A-Za-z][\w-]*):\s*(.*)$/.exec(lines[i]); if (!k) continue; let v = k[2].trim(); const more = []; while (i + 1 < lines.length && /^\s+\S/.test(lines[i + 1])) more.push(lines[++i].trim()); if (/^[|>][+-]?$/.test(v)) v = more.join(v[0] === '|' ? '\n' : ' '); else if (more.length && !/^- /.test(more[0]) && !/^\w[\w-]*:\s/.test(more[0])) v = [v, ...more].join(' '); const q = /^"([\s\S]*)"$|^'([\s\S]*)'$/.exec(v); if (q) v = q[1] !== undefined ? q[1].replace(/\\n/g, '\n').replace(/\\(["\\])/g, '$1') : q[2].replace(/''/g, '\''); meta[k[1].toLowerCase()] = v; }
  return { meta, body: text.slice(m[0].length).trim() };
}
const json = (files, p) => { const f = files[p]; if (!f?.t) return null; try { return JSON.parse(f.t.replace(/^\uFEFF/, '')); } catch { throw new Error(`${p} in that plugin is damaged.`); } };
const list = v => v === undefined || v === null ? [] : Array.isArray(v) ? v : [v];
const holes = t => [...String(t).matchAll(/\$\{(?:user_config\.)?([A-Za-z_]\w*)(?::-[^}]*)?\}/g)].map(m => m[1]);

// What a package holds: { name, title, version, about, author, skills, commands, servers, config, left, warnings }.
// entry: what a library's list says about it, used when the package has no plugin.json of its own.
function readPackage(files, { entry = null, fallback = 'plugin' } = {}) {
  const own = json(files, '.claude-plugin/plugin.json'), m = own && typeof own === 'object' ? own : entry || {}, names = Object.keys(files), left = [], skills = [], commands = [];
  const name = slug(m.name || entry?.name || fallback) || 'plugin', out = { name, title: clip(word(entry?.displayName) || word(m.displayName) || nice(m.name || entry?.name || fallback), 60), version: clip(word(m.version) || word(entry?.version), 30), about: clip(word(m.description) || word(entry?.description), 500), author: clip(word(m.author?.name) || word(m.author) || word(entry?.author?.name), 80), site: /^https:\/\//.test(word(m.homepage)) ? m.homepage : '' };
  const seen = new Set(), add = (path, kind, more = {}) => {
    const f = files[path]; if (!f?.t || seen.has(path) || skills.length + commands.length >= 200) return; seen.add(path); const { meta, body } = front(f.t), folder = path.split('/').slice(0, -1).join('/'); if (!body && !meta.description) return;
    const base = kind === 'skill' ? folder.split('/').pop() || name : path.split('/').pop().replace(/\.md$/i, ''); let id = slug(kind === 'skill' ? meta.name || base : base) || 'skill'; const all = kind === 'command' ? commands : skills; for (let i = 2, s = id; all.some(x => x.id === id); i++) id = `${s}-${i}`;
    all.push({ id, kind, title: nice(meta.name && kind !== 'command' ? meta.name : base), about: clip(word(more.description) || meta.description || body.split(/\r?\n/).find(l => l.trim())?.replace(/^#+\s*/, '') || '', 1024), hint: clip(word(more.argumentHint) || meta['argument-hint'] || '', 80), auto: meta['disable-model-invocation'] !== 'true', area: clip(meta.area || '', 20), since: clip(meta.since || '', 10), path, extra: kind === 'skill' && folder ? names.filter(n => n.startsWith(folder + '/') && n !== path).slice(0, 60) : [] });
  };
  for (const d of ['skills', ...list(m.skills).map(inside)]) if (d !== null) for (const n of names) if (/(^|\/)SKILL\.md$/i.test(n) && under(d, n) && n.slice(d ? d.length + 1 : 0).split('/').length <= 2) add(n, 'skill');
  if (!names.some(n => n.startsWith('skills/')) && !m.skills) for (const n of names) if (/^SKILL\.md$/i.test(n)) add(n, 'skill');
  const flat = (v, dir, kind) => { for (const x of v === undefined ? [dir] : list(v)) { const p = inside(x); if (p === null) continue; if (files[p]) add(p, kind); else for (const n of names) if (under(p, n) && /\.md$/i.test(n) && !/(^|\/)README\.md$/i.test(n)) add(n, kind); } };
  if (m.commands && typeof m.commands === 'object' && !Array.isArray(m.commands)) { for (const [k, v] of Object.entries(m.commands).slice(0, 100)) if (word(v?.source) && inside(v.source)) add(inside(v.source), 'command', v); else if (word(v?.content)) { const p = `commands/${slug(k)}.md`; files[p] ??= { t: v.content }; add(p, 'command', v); } } else flat(m.commands, 'commands', 'command');
  flat(m.agents, 'agents', 'agent');

  // Services it wants to use. Only remote ones: a local server would be a program running on this PC.
  const servers = new Map(), take = map => { for (const [k, v] of Object.entries(map?.mcpServers || map || {}).slice(0, 40)) if (v && typeof v === 'object') servers.set(k, v); }; take(json(files, '.mcp.json'));
  for (const x of list(m.mcpServers)) if (typeof x === 'string') { const p = inside(x); if (p && /\.json$/i.test(p)) take(json(files, p)); else left.push('A bundled program (it would run on your computer)'); } else take(x);
  out.servers = []; const locals = [];
  for (const [key, v] of servers) { if (v.command || !word(v.url)) { locals.push(key); continue; } if (/\$\{/.test(v.url) || v.headersHelper || !/^(https?|sse|streamable-?http)?$/i.test(v.type || '')) { left.push(`The connection "${clip(key, 40)}" (it needs a setup Golem does not have)`); continue; } const headers = Object.fromEntries(Object.entries(v.headers || {}).filter(([h, x]) => /^[\w-]{1,60}$/.test(h) && typeof x === 'string' && x.length < 2000)); out.servers.push({ key: clip(key, 60), url: v.url, headers, fields: [...new Set(Object.values(headers).flatMap(holes))] }); }
  if (locals.length) left.push(`Programs that run on your computer: ${locals.map(x => clip(x, 30)).join(', ')}`);
  const has = d => names.some(n => n.startsWith(d + '/')); if (m.hooks || has('hooks')) left.push('Hooks (they run commands on your computer by themselves)'); if (has('bin')) left.push('Programs in its bin folder'); if (m.lspServers || files['.lsp.json']) left.push('Code helpers for programmers'); if (m.experimental || has('monitors') || has('themes') || has('workflows') || m.workflows) left.push('Extras that only work in Claude Code');
  out.config = Object.entries(m.userConfig || {}).filter(([k, v]) => /^[A-Za-z_]\w*$/.test(k) && v && typeof v === 'object').slice(0, 30).map(([id, v]) => ({ id, label: clip(word(v.title) || id, 80), about: clip(word(v.description), 300), secret: !!v.sensitive, preset: ['string', 'number', 'boolean'].includes(typeof v.default) ? String(v.default) : '' }));
  out.skills = skills; out.commands = commands; out.left = [...new Set(left)]; out.odd = [...skills, ...commands].filter(x => looksLikeSteering(files[x.path].t)).map(x => x.title);
  if (!skills.length && !commands.length && !out.servers.length) throw new Error(left.length ? `This plugin only has parts Golem does not run: ${out.left.join('; ')}.` : 'There is no plugin in that file. A plugin has skills, commands or connections.'); return out;
}
const yaml = s => JSON.stringify(String(s).replace(/\s+/g, ' ').trim());
const skillText = ({ name, about, text }) => `---\nname: ${name}\ndescription: ${yaml(about)}\n---\n\n${text.trim()}\n`;
module.exports = { unzip, root, pack, zip, readPackage, front, slug, nice, inside, skillText };
