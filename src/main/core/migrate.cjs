'use strict';
// Moves a 2.2 install into the encrypted store. Order matters: copy, back up, read back from disk, compare, and only
// then remove the old copies. The API key goes first; the rest waits until the owner says yes.
const fs = require('node:fs');
const path = require('node:path');
const { newId, nowIso } = require('./util.cjs');
const { Store } = require('./store.cjs');
const DROPPED = /^(golem\.penthouse|golem\.room|golemSentry|golemWidget|golemWsize|golemCompWhere)/;
const TEXT_FILES = { 'golem.memory': 'memory.txt', 'golem.system.memory': 'system-memory.txt' };
const KEY_NAMES = ['golem.gemini.key'];
const parse = (t, f) => { try { return JSON.parse(t) ?? f; } catch { return f; } };

function readTextFiles(dir) {
  const out = {};
  for (const [k, f] of Object.entries(TEXT_FILES)) { try { out[k] = fs.readFileSync(path.join(dir, f), 'utf8'); } catch { /* not there */ } }
  return out;
}
// entries: every localStorage pair from the 2.2 page
function migrate22({ dir, entries, store, vault, backups, audit }) {
  const old = Object.fromEntries(entries.filter(([k]) => /^golem/i.test(k) || /penthouse/i.test(k)));
  const files = readTextFiles(dir), all = { ...old, ...files }; // the text files were the newer copy in 2.2
  const names = Object.keys(all);
  if (!names.length) { store.set('meta', { ...store.get('meta', {}), migrated22: { at: nowIso(), found: false } }); store.flush(); return { found: false }; }

  const app = parse(all['golem.v1'], null), key = (all['golem.gemini.key'] || app?.settings?.geminiKey || '').trim();
  if (app?.settings) { delete app.settings.geminiKey; delete app.settings.homeStyle; delete app.settings.sentry; }
  const rawApp = app ? JSON.stringify(app) : undefined;

  if (key) { vault.set('gemini', key, { label: 'Google Gemini' }); if (vault.get('gemini') !== key) throw new Error('The API key could not be stored safely.'); }

  // Everything except the key goes into a sealed backup that stays until the owner deletes it.
  const raw = Object.fromEntries(Object.entries(all).filter(([k]) => !KEY_NAMES.includes(k)));
  if (rawApp) raw['golem.v1'] = rawApp;
  if (raw['golem.models.v1']) delete raw['golem.models.v1'];
  const backup = backups.auto('beforeupgrade', { from: '2.2', entries: raw });

  const legacy = {};
  for (const [k, v] of Object.entries(raw)) if (!DROPPED.test(k) && !/penthouse/i.test(k) && !TEXT_FILES[k] && !k.startsWith('golem.memory.')) legacy[k] = v;
  const labels = parse(old['golem.memory.labels.v1'], {}), meta = parse(old['golem.memory.meta.v1'], {});
  const memory = [], add = (text, kind, status) => {
    const line = text.trim().slice(0, 500); if (!line || memory.some(m => m.kind === kind && m.text === line && m.status === status)) return;
    const id22 = JSON.stringify([kind, line]), info = meta[id22] || {};
    memory.push({ id: newId('m'), kind, text: line, status, confirmed: status === 'active', importance: info.importance || 1, expires: info.expires || '', source: { type: 'golem-2.2', ref: labels[id22] || '' }, created: nowIso(), updated: nowIso(), versions: [] });
  };
  for (const l of String(all['golem.memory'] || '').split('\n')) add(l, 'personal', 'active');
  for (const l of String(all['golem.system.memory'] || '').split('\n')) add(l, 'system', 'active');
  for (const l of parse(old['golem.memory.pending.v1'], [])) add(String(l), 'personal', 'pending');

  const chats = [];
  for (const c of Array.isArray(app?.chats) ? app.chats : []) {
    const messages = (c.msgs || []).filter(m => m && m.c).map(m => ({ id: newId('g'), role: m.r === 'user' ? 'user' : 'assistant', text: String(m.c), t: new Date(m.t || c.last || Date.now()).toISOString() }));
    if (messages.length) chats.push({ id: newId('c'), title: String(c.title || 'Chat').slice(0, 80), created: messages[0].t, updated: messages.at(-1).t, pinned: !!c.kept, messages });
  }
  delete legacy['golem.v1']; if (app) { delete app.chats; store.set('app', app); }
  store.set('legacy', legacy); store.set('memory', memory);
  for (const c of chats) store.set('chat-' + c.id, c);
  store.set('chats', chats.map(({ messages, ...c }) => ({ ...c, count: messages.length })));
  if (!store.flush()) throw new Error('The new data files could not be written. Your 2.2 data is untouched.');

  // Read back from disk with a fresh reader and compare before anything old is touched.
  const check = new Store({ dir, key: store.key, migrations: store.migrations });
  const same = (name, v) => JSON.stringify(check.get(name)) === JSON.stringify(v);
  if (!same('legacy', legacy) || (app && !same('app', app)) || !same('memory', memory) || !chats.every(c => same('chat-' + c.id, c))) throw new Error('The copied data did not match. Your 2.2 data is untouched.');
  if (key && JSON.parse(JSON.stringify(check.get('vault', {}))).gemini === undefined) throw new Error('The API key was not saved.');

  store.set('meta', { ...store.get('meta', {}), migrated22: { at: nowIso(), found: true, backup, memories: memory.length, chats: chats.length, key: !!key }, oldCopies: 'waiting' });
  if (key) store.set('ai', { provider: 'gemini', model: (old['golem.gemini.model'] || '').trim() || 'gemini-3.5-flash-lite' });
  store.flush();
  audit.add({ actor: 'golem', action: 'Moved Golem 2.2 data into encrypted storage', detail: `${memory.length} memories, ${chats.length} chats${key ? ', 1 API key' : ''}` });
  return { found: true, removeKeysNow: KEY_NAMES, rewrite: rawApp ? { 'golem.v1': rawApp } : {}, memories: memory.length, chats: chats.length, key: !!key };
}
// Runs only after the owner agreed. Browser storage itself is emptied by the caller.
function removeOldFiles(dir) { const gone = []; for (const f of Object.values(TEXT_FILES)) { const p = path.join(dir, f); if (fs.existsSync(p)) { fs.rmSync(p); gone.push(f); } } return gone; }
module.exports = { migrate22, removeOldFiles, DROPPED };
