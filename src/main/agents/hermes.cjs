'use strict';
// The owner's Hermes Agent, a separate assistant with its own tools. Golem sends it a prompt over its API server and
// waits for the answer. When Hermes needs an answer or a yes in between, that goes back to the chat that asked.
const crypto = require('node:crypto'), { clip } = require('../core/util.cjs'), { redact } = require('../core/redact.cjs');
const KEY = 'hermes', HOME = 'http://127.0.0.1:8642', LONGEST = 30 * 60e3, OVER = ['completed', 'failed', 'cancelled', 'interrupted'];
const LOCAL = /^(localhost|127(\.\d{1,3}){3}|\[::1\])$/i;
// The key would be readable on the way over plain http, so that is only for this PC.
function place(text) {
  let u; try { u = new URL(String(text || '').trim() || HOME); } catch { throw new Error('That is not an address. It looks like ' + HOME); }
  if (u.protocol !== 'https:' && !(u.protocol === 'http:' && LOCAL.test(u.hostname))) throw new Error('Use an address on this PC, like ' + HOME + ', or one that starts with https.');
  if (u.username || u.password) throw new Error('Leave names and passwords out of the address.');
  return (u.origin + u.pathname).replace(/\/+$/, '').replace(/\/v1$/, '');
}
class Hermes {
  constructor({ store, vault, audit, fetcher, wait = ms => new Promise(r => setTimeout(r, ms)) }) { Object.assign(this, { store, vault, audit, wait, fetcher: fetcher || ((...a) => fetch(...a)) }); this.open = new Map(); this.listeners = new Set(); }
  emit() { for (const fn of this.listeners) fn(); }
  on() { return this.vault.has(KEY); }
  describe() { const v = this.store.get('hermes', {}); return { on: this.on(), address: v.address || HOME, model: v.model || '', checked: v.checked || '', error: v.error || '' }; }
  async request(path, { address = this.describe().address, key = this.vault.get(KEY), method = 'GET', body, headers = {}, signal } = {}) {
    if (!key) throw new Error('Hermes is not connected. Add it in Systems, Accounts.');
    let r, data; const limit = AbortSignal.timeout(30000);
    try { r = await this.fetcher(address + path, { method, redirect: 'error', headers: { Authorization: 'Bearer ' + key, ...(body ? { 'Content-Type': 'application/json' } : {}), ...headers }, ...(body ? { body: JSON.stringify(body) } : {}), signal: signal ? AbortSignal.any([signal, limit]) : limit }); }
    catch (e) { if (signal?.aborted) throw e; throw Object.assign(new Error('Hermes does not answer. Check that it is running with its API server switched on.'), { code: 'offline' }); }
    try { data = await r.json(); } catch { data = {}; }
    if (r.status === 401) throw new Error('Hermes did not accept the key. It is the API_SERVER_KEY from its .env file.');
    if (!r.ok) throw Object.assign(new Error(`Hermes said no${data.error?.message ? ': ' + clip(redact(String(data.error.message)), 200) : ` (error ${r.status}).`}`), { status: r.status });
    return data;
  }
  async look(address, key) {
    const c = await this.request('/v1/capabilities', { address, key }).catch(e => { throw e.status === 404 ? new Error('Something answers at that address, but it is not a Hermes API server.') : e; });
    if (c.platform !== 'hermes-agent') throw new Error('Something answers at that address, but it is not a Hermes API server.');
    if (!c.features?.run_submission || !c.features?.run_status) throw new Error('This Hermes is too old for Golem. Update it and try again.');
    return String(c.model || 'Hermes').slice(0, 80);
  }
  // Tests the address and the key first; nothing that does not work is saved.
  async connect({ address, key }) {
    const at = place(address), k = String(key || '').trim() || this.vault.get(KEY); if (!k) throw new Error('Paste the key first.'); if (/\s/.test(k) || k.length > 400) throw new Error('That does not look like a key.');
    const model = await this.look(at, k); this.vault.set(KEY, k, { label: 'Hermes' }); this.store.set('hermes', { address: at, model, checked: new Date().toISOString(), error: '' }); this.audit.add({ actor: 'owner', action: 'Hermes connected', target: at }); this.emit(); return this.describe();
  }
  disconnect() { for (const [session, run] of this.open) this.drop(session, run.id); this.vault.delete(KEY); this.store.delete('hermes'); this.audit.add({ actor: 'owner', action: 'Hermes disconnected' }); this.emit(); }
  drop(session, id) { if (this.open.get(session)?.id === id) this.open.delete(session); this.request(`/v1/runs/${encodeURIComponent(id)}/stop`, { method: 'POST', body: {} }).catch(() => {}); }
  // Waits for work, but not after the owner pressed stop. late: what to do with an answer that comes in after that, so Hermes never keeps working on something that was stopped.
  unless(signal, work, late) {
    return new Promise((ok, no) => { const stop = () => { work.then(late, () => {}); no(signal.reason); }; signal?.addEventListener('abort', stop, { once: true }); work.then(ok, no).finally(() => signal?.removeEventListener('abort', stop)); });
  }
  // The question Hermes asked in this conversation and is still waiting on.
  asking(session) { return this.open.get(session)?.question || null; }
  // One prompt, or the answer to a question Hermes asked. session: the Golem chat, so Hermes remembers what was said in it.
  // allow(step): asks the owner about something Hermes wants to do. onStep(text): what it is busy with.
  async ask(text, { session, signal, allow = async () => false, onStep = () => {} }) {
    let run = this.open.get(session); const sid = 'golem-' + crypto.createHash('sha256').update(String(session)).digest('hex').slice(0, 32);
    if (run?.question) { await this.reply(run, run.question, 'clarify', text, signal); run.question = null; }
    else if (run) throw new Error('Hermes is still busy with the last prompt from this chat.');
    else { signal?.throwIfAborted(); const start = this.request('/v1/runs', { method: 'POST', body: { input: text, session_id: sid }, headers: { 'Idempotency-Key': crypto.randomUUID() } }), r = await this.unless(signal, start, x => x.run_id && this.drop(session, String(x.run_id))); if (!r.run_id) throw new Error('Hermes did not start on it.'); run = { id: String(r.run_id), answered: new Set() }; this.open.set(session, run); }
    const path = '/v1/runs/' + encodeURIComponent(run.id), until = Date.now() + LONGEST; let missed = 0, keep = false;
    try {
      for (let n = 0; ; n++) {
        signal?.throwIfAborted(); if (Date.now() > until) throw new Error('Hermes took longer than half an hour, so Golem stopped waiting.');
        let v; try { v = await this.request(path, { signal }); missed = 0; } catch (e) { if (signal?.aborted || e.code !== 'offline' || ++missed > 5) throw e; await this.wait(2000); continue; }
        if (OVER.includes(v.status)) {
          if (v.status === 'completed') return { answer: clip(redact(String(v.output || '')), 40000) || 'Done, without a written answer.' };
          throw new Error(v.status === 'failed' ? 'Hermes could not finish this.' + (v.error ? ' ' + clip(redact(String(v.error)), 300) : '') : 'Hermes stopped before it was done.');
        }
        const step = this.waiting(v).find(p => !run.answered.has(p.id));
        if (step?.kind === 'clarify') { run.question = step; keep = true; return { question: step.question, choices: step.choices }; }
        if (step) { onStep('Hermes needs your OK'); const yes = await allow({ what: step.about || 'Hermes wants to do this', command: step.command }); signal?.throwIfAborted(); await this.reply(run, step, 'approval', yes ? 'once' : 'deny', signal); onStep('Hermes is working'); continue; }
        await this.wait(Math.min(800 + n * 100, 3000));
      }
    } finally { if (!keep && this.open.get(session) === run) { this.open.delete(session); if (signal?.aborted) this.drop(session, run.id); } }
  }
  // Newer versions list what they wait for; older ones only say that a yes is needed.
  waiting(v) {
    const list = (Array.isArray(v.pending_controls) ? v.pending_controls : []).filter(p => p && ['approval', 'clarify'].includes(p.kind)).map(p => ({ kind: p.kind, id: String(p.prompt_id), turn: p.execution_generation, question: clip(redact(String(p.question || '')), 2000), choices: (Array.isArray(p.choices) ? p.choices : []).map(c => clip(String(c), 200)).slice(0, 12), command: clip(redact(String(p.command || '')), 2000), about: clip(redact(String(p.description || '')), 500) }));
    if (!list.length && v.status === 'waiting_for_approval' && v.approval) list.push({ kind: 'approval', id: String(v.approval.request_id || v.approval.timestamp || 'one'), old: true, request: v.approval.request_id, command: clip(redact(String(v.approval.command || '')), 2000), about: clip(redact(String(v.approval.description || '')), 500) });
    return list;
  }
  async reply(run, step, kind, value, signal) {
    run.answered.add(step.id); const body = step.old ? { choice: value, ...(step.request ? { request_id: step.request } : {}) } : { request_id: step.id, execution_generation: step.turn, [kind === 'approval' ? 'choice' : 'answer']: value };
    try { await this.request(`/v1/runs/${encodeURIComponent(run.id)}/${kind}`, { method: 'POST', body, signal }); }
    catch (e) { if (e.status !== 409) { run.answered.delete(step.id); throw e; } } // it stopped waiting by itself
  }
}
module.exports = { Hermes, place, HOME };
