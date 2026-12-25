'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { AnansiBridge, DOC_TITLE } = require('../../src/main/anansi.cjs');

function bridge({ platform = 'win32', privateGuide = false, picked = '', launchError = '' } = {}) {
  const saved = new Map(), files = new Set(['C:\\Users\\me\\AppData\\Local\\Programs\\Anansi\\Anansi.exe', 'C:\\Anansi.exe']);
  const docs = [];
  const store = { get: (key, fallback) => saved.has(key) ? saved.get(key) : fallback, set: (key, value) => saved.set(key, value) };
  const library = {
    all: () => docs,
    get: id => docs.find(row => row.id === id),
    add: row => { const doc = { ...row, id: 'guide-1', private: false }; docs.push(doc); return doc; },
    edit: (id, patch) => Object.assign(docs.find(row => row.id === id), patch)
  };
  let launched = '';
  const app = new AnansiBridge({
    store, library, supermemory: { describe: () => ({ on: true, send: { library: true }, error: '' }), sync: async () => ({ waiting: 0, error: '' }) },
    actions: { list: () => [{ id: 'open_app', title: 'Open app', about: 'Open an app', scope: 'computer', level: 2, use: ['chat'], input: { properties: { query: { type: 'string' } } } }] },
    fs: { statSync: file => { if (!files.has(file)) throw Object.assign(new Error('missing'), { code: 'ENOENT' }); return { isFile: () => true }; } },
    platform, home: 'C:\\Users\\me', selectPath: async () => picked,
    launch: async file => { launched = file; return launchError; }
  });
  return { app, docs, files, saved, launched: () => launched };
}

test('Anansi guide is created, refreshed in place, and respects a private note', () => {
  const { app, docs } = bridge();
  const first = app.updateGuide();
  const body = docs[0].text;
  assert.equal(docs[0].title, DOC_TITLE);
  assert.match(body, /Navigation:/);
  assert.match(body, /open_app — Open app/);
  assert.match(body, /Input schema:.*"query"/);
  app.updateGuide();
  assert.equal(docs.length, 1);
  docs[0].private = true;
  app.updateGuide();
  assert.equal(docs[0].private, true);
  assert.equal(app.status().guidePrivate, true);
  assert.equal(first.id, docs[0].id);
});

test('Anansi launcher only accepts an Anansi.exe selected through the picker', async () => {
  const { app, saved, launched } = bridge({ picked: 'C:\\Anansi.exe' });
  await app.choose();
  assert.equal(saved.get('anansi-executable'), 'C:\\Anansi.exe');
  await app.open();
  assert.equal(launched(), 'C:\\Anansi.exe');
  const wrong = bridge({ picked: 'C:\\other.exe' });
  await assert.rejects(wrong.app.choose(), /Choose Anansi\.exe/);
});

test('Anansi launcher reports a missing app and launch errors', async () => {
  const absent = bridge({ platform: 'linux' });
  await assert.rejects(absent.app.open(), /Anansi\.exe was not found/);
  const broken = bridge({ picked: 'C:\\Anansi.exe', launchError: 'The application could not start.' });
  await broken.app.choose();
  await assert.rejects(broken.app.open(), /could not start/);
});
