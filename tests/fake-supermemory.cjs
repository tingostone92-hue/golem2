'use strict';
// A pretend Supermemory on this PC for automated tests, in the shape of its real API (supermemory 5.1.5 on npm). "Learning" is one line per line of an owner's text.
const http = require('node:http');
async function fakeSupermemory() {
  const S = { key: 'sm_test_0123456789', docs: new Map(), learned: [], forgotten: new Set(), calls: [], credit: true, down: false, silent: 0, slow: 0, conflict: 0, n: 0, reject: '' };
  const learn = d => { S.learned = S.learned.filter(m => m.doc !== d.id); if (d.task === 'memory') for (const line of d.content.split('\n').filter(l => l.trim())) S.learned.push({ id: 'mem_' + ++S.n, doc: d.id, memory: 'Learned: ' + line, metadata: d.metadata }); };
  const put = (d, task) => { const old = S.docs.get(d.id), next = { ...d, task, content: old ? old.content + '\n' + d.content : d.content }; S.docs.set(d.id, next); learn(next); return { id: d.id, status: 'queued' }; };
  const server = http.createServer(async (req, res) => {
    let raw = ''; for await (const c of req) raw += c; const send = (v, code = 200) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(v)); }, b = raw ? JSON.parse(raw) : {}, [, ns, name, what, id] = req.url.split('/').map(decodeURIComponent), at = `${req.method} ${[what, id].filter(Boolean).join('/')}`; S.calls.push([at, b]);
    if (S.down) return req.socket.destroy(); if (req.headers.authorization !== 'Bearer ' + S.key) return send({ error: 'Unauthorized' }, 401); if (ns !== 'ns' || name !== 'golem') return send({ error: 'no' }, 403); if (S.slow) await new Promise(r => setTimeout(r, S.slow));
    if (at === 'DELETE ') { S.docs.clear(); S.learned = []; return send({ status: 'deleted' }); } if (!S.docs.size && !/^POST document/.test(at)) return send({ error: 'Namespace not found' }, 404);
    const live = () => S.learned.filter(m => !S.forgotten.has(m.id));
    if (at === 'POST list/documents') { const all = [...S.docs.values()], from = Number(b.cursor || 0), n = Math.min(b.limit, 2); return send({ documents: all.slice(from, from + n).map(d => ({ id: 'internal-' + d.id, title: null, metadata: d.metadata, system: {}, ...(b.include?.content ? { content: d.content } : {}) })), chunks: [], memories: [], pagination: { totalItems: all.length, hasMore: all.length > from + n, nextCursor: all.length > from + n ? String(from + n) : null } }); }
    if (at === 'POST list/memories') return send({ memories: live().map(m => ({ id: m.id, memory: m.memory, metadata: m.metadata, isLatest: true, isForgotten: false, isInference: false, isStatic: false, system: { updatedAt: new Date().toISOString() } })), pagination: { totalItems: live().length } });
    if (at === 'POST profile') return send({ profile: { static: live().slice(0, 1).map(m => ({ id: m.id, memory: m.memory })), dynamic: [], buckets: {} } });
    if (at === 'POST search') { const words = b.query.toLowerCase().match(/\w{4,}/g) || [], hit = t => words.some(w => t.toLowerCase().includes(w)); return send({ searchTime: 1, results: [...live().filter(m => hit(m.memory)).map(m => ({ id: m.id, memory: m.memory, metadata: {}, similarity: 0.9, isLatest: true, isInference: false, system: {}, included: { document: { id: m.doc, metadata: m.metadata } } })), ...[...S.docs.values()].filter(d => hit(d.content)).map(d => ({ id: 'chunk_' + d.id, chunk: d.content.slice(0, 500), metadata: d.metadata, similarity: 0.8, isLatest: true, isInference: false, system: {} }))].slice(0, b.limit) }); }
    if (at === 'DELETE document') { let count = 0; const errors = []; for (const i of b.ids) if (S.docs.delete(i)) { count++; S.learned = S.learned.filter(m => m.doc !== i); } else errors.push({ id: i, error: 'Document not found' }); return send({ count, errors }); }
    if (at === 'DELETE memories') { b.ids.forEach(i => S.forgotten.add(i)); return send({ count: b.ids.length, errors: [], matches: [] }); }
    if (!S.credit) return send({ error: 'Payment required' }, 402);
    if (at === 'POST document/batch') { const bad = b.documents.filter(d => S.reject && d.content.includes(S.reject)), results = [...b.documents.filter(d => !bad.includes(d)).map(d => put(d, b.taskType)), ...bad.map(d => ({ id: d.id, status: 'error', error: 'bad', details: 'Not accepted' }))]; if (S.silent > 0) { S.silent--; return req.socket.destroy(); } return send({ results, count: results.length, failed: bad.length }); }
    if (at === 'POST document') return send(put(b, b.taskType));
    if (req.method === 'PATCH' && what === 'document') { const d = S.docs.get(id); if (!d) return send({ error: 'Not found' }, 404); if (S.conflict > 0) { S.conflict--; return send({ error: 'busy' }, 409); } Object.assign(d, { content: b.content, metadata: b.metadata, task: b.taskType }); learn(d); return send({ id, status: 'queued' }); }
    return send({ error: 'unknown ' + at }, 400);
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r)); S.url = `http://127.0.0.1:${server.address().port}`; S.texts = () => [...S.docs.values()].map(d => d.content); S.close = () => { server.closeAllConnections(); server.close(); }; return S;
}
module.exports = { fakeSupermemory };
