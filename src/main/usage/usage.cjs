'use strict';
// How much of each online service has been used. Tavily and Steel can be asked. Google has no way to ask with an API key,
// so for Gemini this shows what Golem itself sent, counted here, and links to Google's own page.
const { localDate, addDays } = require('../core/util.cjs');
const KEEP = 62, FRESH = 10 * 60e3, HOUR = 36e5;
const LINKS = { gemini: 'https://aistudio.google.com/usage', crew: 'https://aistudio.google.com/usage', tavily: 'https://app.tavily.com', steel: 'https://app.steel.dev/settings/billing' };
const VAULT = { crew: 'usage-gemini-crew', tavily: 'search-tavily', steel: 'usage-steel' }, NAMES = { crew: 'Gemini key for Crew', tavily: 'Tavily', steel: 'Steel' };
const num = v => typeof v === 'number' && Number.isFinite(v) ? v : null;
class Usage {
  constructor({ store, vault, audit, fetcher, now = () => new Date(), wait = ms => new Promise(r => setTimeout(r, ms)) }) { Object.assign(this, { store, vault, audit, fetcher: fetcher || ((...a) => fetch(...a)), now, wait }); this.busy = new Map(); }
  // ---- what Golem counts itself ----
  count(service, { input = 0, output = 0, limited = false } = {}) {
    const day = localDate(this.now()), oldest = localDate(addDays(this.now(), -KEEP));
    this.store.update('usage', { days: {} }, v => { const d = v.days[day] ||= {}, r = d[service] ||= { requests: 0, input: 0, output: 0, limited: 0 }; r.requests++; r.input += input || 0; r.output += output || 0; if (limited) r.limited++; for (const k of Object.keys(v.days)) if (k < oldest) delete v.days[k]; });
  }
  counted(service) {
    const { days } = this.store.get('usage', { days: {} }), list = Array.from({ length: 30 }, (_, i) => { const day = localDate(addDays(this.now(), i - 29)); return { day, requests: 0, input: 0, output: 0, limited: 0, ...days[day]?.[service] }; }), sum = l => l.reduce((n, d) => ({ requests: n.requests + d.requests, tokens: n.tokens + d.input + d.output, limited: n.limited + d.limited }), { requests: 0, tokens: 0, limited: 0 });
    return { today: sum(list.slice(-1)), week: sum(list.slice(-7)), month: sum(list), days: list.map(d => ({ day: d.day, requests: d.requests })) };
  }
  // ---- asking the services ----
  async ask(url, headers, label) {
    let r; try { r = await this.fetcher(url, { headers, redirect: 'error', signal: AbortSignal.timeout(20000) }); } catch { throw new Error(`${label} could not be reached.`); }
    if (r.status === 429) throw new Error(`${label} says to wait a little before asking again.`); if ([401, 403].includes(r.status)) throw new Error(`${label} refused the key. Check that you copied all of it.`); if (r.status === 400 && label === 'Google') throw new Error('Google refused the key. Check that you copied all of it.'); if (!r.ok) throw new Error(`${label} could not answer (error ${r.status}).`);
    try { return await r.json(); } catch { throw new Error(`${label} sent something Golem could not read.`); }
  }
  async tavily(key) { const d = await this.ask('https://api.tavily.com/usage', { Authorization: 'Bearer ' + key }, 'Tavily'), a = d.account || {}, k = d.key || {}, has = num(a.plan_usage) !== null; return { used: has ? a.plan_usage : num(k.usage) ?? 0, limit: has ? num(a.plan_limit) : num(k.limit), plan: String(a.current_plan || '').slice(0, 40), keyUsed: num(k.usage), extra: num(a.paygo_usage) || 0 }; }
  // Steel has no total to ask for, so the sessions of this month are added up.
  async steel(key) {
    const now = this.now(), from = new Date(now.getFullYear(), now.getMonth(), 1), seen = new Set(); let cursor = '', ms = 0, live = 0, more = false;
    for (let n = 0; n < 20; n++) {
      const d = await this.ask('https://api.steel.dev/v1/sessions?' + new URLSearchParams({ createdAfter: from.toISOString(), limit: '100', ...(cursor ? { cursorId: cursor } : {}) }), { 'steel-api-key': key }, 'Steel'), rows = (Array.isArray(d.sessions) ? d.sessions : []).filter(s => s?.id && !seen.has(s.id));
      for (const s of rows) { seen.add(s.id); if (!s.createdAt || new Date(s.createdAt) >= from) ms += num(s.duration) || 0; if (s.status === 'live') live++; }
      more = rows.length > 0 && (d.sessions.length >= 100 || !!d.nextCursor); if (!more) break; cursor = d.nextCursor || rows.at(-1).id;
    }
    return { sessions: seen.size, hours: Math.round(ms / HOUR * 100) / 100, live, partial: more };
  }
  // Only tells whether the key works. Listing models does not use up any of its limit.
  async crew(key) { await this.ask('https://generativelanguage.googleapis.com/v1beta/models?pageSize=1', { 'x-goog-api-key': key }, 'Google'); return { works: true }; }
  async check(service, force) {
    const key = this.vault.get(VAULT[service]); if (!key) return; const old = this.store.get('usage-checks', {})[service]; if (!force && old && +this.now() - Date.parse(old.at) < FRESH) return; if (this.busy.has(service)) return this.busy.get(service);
    const job = (async () => { let row; try { row = { ...await this[service](key), error: '' }; } catch (e) { row = { ...(old || {}), error: e.message }; } if (this.vault.get(VAULT[service]) === key) this.store.update('usage-checks', {}, v => { v[service] = { ...row, at: this.now().toISOString() }; }); })().finally(() => this.busy.delete(service)); this.busy.set(service, job); return job;
  }
  async refresh(force = false) { await Promise.all(Object.keys(VAULT).map(s => this.check(s, force))); return this.view(); }
  async setKey(service, key) {
    const k = String(key || '').trim(), name = VAULT[service]; if (!k) { this.vault.delete(name); this.store.update('usage-checks', {}, v => { delete v[service]; }); this.audit.add({ actor: 'owner', action: 'API key removed', target: NAMES[service] }); return this.view(); }
    if (/\s/.test(k) || k.length > 400) throw new Error('That does not look like an API key.'); const row = await this[service](k); // a key that does not work is not saved
    this.vault.set(name, k, { label: NAMES[service] }); this.store.update('usage-checks', {}, v => { v[service] = { ...row, error: '', at: this.now().toISOString() }; }); this.audit.add({ actor: 'owner', action: 'API key saved', target: NAMES[service] }); return this.view();
  }
  view() { const c = this.store.get('usage-checks', {}), one = id => ({ hasKey: this.vault.has(VAULT[id]), link: LINKS[id], check: c[id] || null }); return { gemini: { hasKey: this.vault.has('gemini'), link: LINKS.gemini, counted: this.counted('gemini') }, crew: one('crew'), tavily: { ...one('tavily'), counted: this.counted('tavily') }, steel: one('steel'), others: ['anthropic', 'openai', 'xai', 'deepseek', 'groq', 'openrouter', 'custom', 'ollama', 'brave'].map(id => ({ id, ...this.counted(id) })).filter(x => x.month.requests) }; }
}
module.exports = { Usage, LINKS };
