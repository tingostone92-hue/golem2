'use strict';
// Pretend Sendblue, Cloudflare and Gemini on this PC for automated tests. The worker that Golem uploads really runs here, with the small part
// of Cloudflare it uses: one lasting room with a store and an alarm. The same file was also run in Cloudflare's own local runtime.
const http = require('node:http'), crypto = require('node:crypto');
const read = async req => { const parts = []; for await (const c of req) parts.push(c); return Buffer.concat(parts); };
async function load(code) {
  globalThis.__DurableObject = class { constructor(ctx, env) { this.ctx = ctx; this.env = env; } };
  return import('data:text/javascript;base64,' + Buffer.from(code.replace("import { DurableObject } from 'cloudflare:workers';", 'const DurableObject = globalThis.__DurableObject;') + `\n// ${crypto.randomUUID()}`).toString('base64'));
}
async function fakeTexts({ answer = () => ({ text: 'Sure.' }), id = 'sb-id-1234567890', secret = 'sb-secret-1234567890', ai = 'gem-key-1234567890' } = {}) {
  const S = { id, secret, ai, hooks: [], sent: [], typing: 0, asked: [], calls: [], worker: null, env: null, fail: 0, data: new Map(), refuse: '', busy: 0, answer };
  const store = { get: async k => structuredClone(S.data.get(k)), put: async (k, v) => { for (const [a, b] of typeof k === 'string' ? [[k, v]] : Object.entries(k)) S.data.set(a, structuredClone(b)); }, delete: async k => S.data.delete(k), setAlarm: async t => { clearTimeout(S.timer); S.timer = setTimeout(() => { S.ring = room.alarm().catch(e => { S.broken = e; }); }, Math.max(0, Math.min(20, t - Date.now()))); } }; let room = null;
  const start = async () => { const m = await load(S.code); room = new m.John({ storage: store }, S.env); S.worker = m.default; S.full = { ...S.env, JOHN: { idFromName: n => n, get: () => room } }; S.room = room; };
  const server = http.createServer(async (req, res) => {
    const raw = await read(req), u = new URL(req.url, 'http://x'), send = (v, s = 200) => { res.writeHead(s, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(v)); }, [, part, ...rest] = u.pathname.split('/'), path = '/' + rest.join('/'), json = () => JSON.parse(raw.toString() || '{}'); S.calls.push(`${req.method} ${u.pathname}`);
    if (part === 'cf') {
      const ok = result => send({ success: true, result }); if (req.headers.authorization !== 'Bearer cf-token-0123456789abcdef') return send({ success: false, errors: [{ message: 'no' }] }, 403); if (path.endsWith('/accounts')) return ok([{ id: 'acc' }]); if (path.endsWith('/workers/subdomain')) return ok({ subdomain: 'mine' }); if (path.endsWith('/subdomain')) return ok({});
      if (req.method === 'PUT') { const form = await new Response(raw, { headers: { 'Content-Type': req.headers['content-type'] } }).formData(), meta = JSON.parse(await form.get('metadata').text()); S.meta = meta; S.code = await form.get(meta.main_module).text(); S.env = Object.fromEntries(meta.bindings.filter(b => b.text !== undefined).map(b => [b.name, b.text])); await start(); return ok({}); }
      if (req.method === 'DELETE') { S.worker = null; S.data.clear(); return ok({}); }
    }
    if (part === 'sb') {
      if (req.headers['sb-api-key-id'] !== S.id || req.headers['sb-api-secret-key'] !== S.secret) return send({ message: 'Unauthorized' }, 401);
      if (path === '/api/account/webhooks') { const b = json(); if (req.method === 'POST') S.hooks.push(...b.webhooks); if (req.method === 'DELETE') S.hooks = S.hooks.filter(h => !b.webhooks.includes(h.url || h)); return send({ status: 'OK', webhooks: { receive: S.hooks, globalSecret: '' } }); }
      if (path === '/api/send-typing-indicator') { S.typing++; return send({ status: 'SENT' }); }
      if (path === '/api/send-message') { if (S.fail > 0) { S.fail--; return send({ error_message: 'internal' }, 500); } if (S.refuse) return send({ status: 'DECLINED', error_reason: S.refuse }, 400); S.sent.push(json()); return send({ status: 'QUEUED', message_handle: 'out' + S.sent.length }); }
    }
    if (part === 'gem') { if (req.headers['x-goog-api-key'] !== S.ai) return send({ error: { message: 'API key not valid' } }, 400); if (S.busy > 0) { S.busy--; return send({ error: { message: 'Quota' } }, 429); } const b = json(); S.asked.push({ path, ...b }); const r = await S.answer(b, S.asked.length); return send({ candidates: [{ content: { role: 'model', parts: r.parts || [{ text: r.text }] } }] }); }
    if (part === 'worker' && S.worker) { const r = await S.worker.fetch(new Request('https://john.workers.dev' + path, { method: req.method, headers: req.headers, ...(raw.length ? { body: raw } : {}) }), S.full); return send(await r.json(), r.status); }
    return send({ e: 'offline' }, 503);
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r)); const url = S.url = 'http://127.0.0.1:' + server.address().port; Object.assign(S, { cloudflare: url + '/cf', sendblue: url + '/sb', gemini: url + '/gem', workerUrl: url + '/worker', token: 'cf-token-0123456789abcdef' });
  S.config = { cloudflare: S.cloudflare, sendblue: S.sendblue, gemini: S.gemini, worker: S.workerUrl }; let n = 0;
  // A text that reached the Sendblue number. more: changes to it, or a wrong signature.
  S.text = async (content, { from, handle = 'h' + ++n, key, old = 0, body = {}, sign = true } = {}) => { const hook = S.hooks.find(h => h.secret), raw = JSON.stringify({ accountEmail: 'x@example.com', content, is_outbound: false, status: 'RECEIVED', message_handle: handle, from_number: from || S.env.OWNER, number: from || S.env.OWNER, to_number: S.env.LINE, sendblue_number: S.env.LINE, service: 'iMessage', media_url: '', group_id: '', ...body }), t = Math.floor(Date.now() / 1000) - old; const r = await fetch(S.workerUrl + '/text', { method: 'POST', headers: { 'Content-Type': 'application/json', ...(sign ? { 'X-Sendblue-Signature': `t=${t},v1=${crypto.createHmac('sha256', key || hook.secret).update(`${t}.${raw}`).digest('hex')}` } : {}) }, body: raw }); return r.status; };
  S.close = () => { clearTimeout(S.timer); server.closeAllConnections(); server.close(); }; return S;
}
module.exports = { fakeTexts };
