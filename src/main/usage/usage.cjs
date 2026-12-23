'use strict';
// How much of each online service has been used. Tavily and Steel can be asked. Google has no way to ask with an API key,
// so for Gemini this shows what Golem itself sent, counted here, and links to Google's own page.
// Every request is also counted by where in Golem it came from and by model.
const { localDate, addDays } = require('../core/util.cjs'), { limitOf, PAGES } = require('./limits.cjs'), { readAthena } = require('./athena.cjs');
const KEEP = 62, FRESH = 10 * 60e3, HOUR = 36e5;
const LINKS = { gemini: 'https://aistudio.google.com/usage', crew: 'https://aistudio.google.com/usage', tavily: 'https://app.tavily.com', steel: 'https://app.steel.dev/settings/billing' };
const VAULT = { crew: 'usage-gemini-crew', tavily: 'search-tavily', steel: 'usage-steel', openrouter: 'openrouter' }, NAMES = { crew: 'Gemini key for Crew', tavily: 'Tavily', steel: 'Steel' };
const AIS = ['anthropic', 'openai', 'xai', 'deepseek', 'groq', 'openrouter', 'custom', 'ollama'], KEYS = { brave: 'search-brave', supermemory: 'supermemory', agentmail: 'agentmail' }, SENT = 'Sending email', MOST = 40;
const num = v => typeof v === 'number' && Number.isFinite(v) ? v : null;
class Usage {
  constructor({ store, vault, audit, fetcher, ai = null, athena = '', now = () => new Date(), wait = ms => new Promise(r => setTimeout(r, ms)) }) { Object.assign(this, { store, vault, audit, ai, athena, fetcher: fetcher || ((...a) => fetch(...a)), now, wait }); this.busy = new Map(); }
  // ---- what Golem counts itself ----
  // from: the part of Golem or the agent that asked. max: the limit for the day, when the service named it.
  count(service, { input = 0, output = 0, limited = false, from = '', model = '', max = null } = {}) {
    const day = localDate(this.now()), oldest = localDate(addDays(this.now(), -KEEP));
    this.store.update('usage', { days: {} }, v => { const d = v.days[day] ||= {}, r = d[service] ||= { requests: 0, input: 0, output: 0, limited: 0 }; r.requests++; r.input += input || 0; r.output += output || 0; if (limited) r.limited++;
      const add = (group, name) => { if (!name) return; const g = r[group] ||= {}, k = g[name] || Object.keys(g).length < MOST ? name : 'Other', x = g[k] ||= { requests: 0, tokens: 0, limited: 0 }; x.requests++; x.tokens += (input || 0) + (output || 0); if (limited) x.limited++; };
      add('by', from || 'Other'); add('models', model); for (const k of Object.keys(v.days)) if (k < oldest) delete v.days[k]; });
    if (model && num(max) !== null && this.store.get('usage-limits', {})[`${service}|${model}`]?.max !== max) this.store.update('usage-limits', {}, v => { v[`${service}|${model}`] = { max, at: this.now().toISOString() }; });
  }
  counted(service) {
    const { days } = this.store.get('usage', { days: {} }), list = Array.from({ length: 30 }, (_, i) => { const day = localDate(addDays(this.now(), i - 29)); return { day, requests: 0, input: 0, output: 0, limited: 0, ...days[day]?.[service] }; }), sum = l => l.reduce((n, d) => ({ requests: n.requests + d.requests, tokens: n.tokens + d.input + d.output, limited: n.limited + d.limited }), { requests: 0, tokens: 0, limited: 0 });
    const split = group => { const out = {}; list.forEach((d, i) => { for (const [name, x] of Object.entries(d[group] || {})) { const r = out[name] ||= { today: 0, month: 0, tokens: 0 }; r.month += x.requests; r.tokens += x.tokens; if (i === 29) r.today += x.requests - (group === 'models' ? x.limited : 0); } }); return Object.entries(out).map(([name, x]) => ({ name, ...x })).sort((a, b) => b.month - a.month); };
    // Requests from before Golem kept track of this are shown as such, so the list always adds up.
    const by = split('by'), all = sum(list), early = all.requests - by.reduce((n, x) => n + x.month, 0); if (early > 0) by.push({ name: 'Before Golem 4.10', today: Math.max(0, sum(list.slice(-1)).requests - by.reduce((n, x) => n + x.today, 0)), month: early, tokens: all.tokens - by.reduce((n, x) => n + x.tokens, 0) });
    return { by, models: split('models').map(({ name, ...x }) => ({ model: name, ...x })), today: sum(list.slice(-1)), week: sum(list.slice(-7)), month: sum(list), days: list.map(d => ({ day: d.day, requests: d.requests })) };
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
  // OpenRouter tells what the key used and how many free requests are left today.
  async openrouter(key) { const d = (await this.ask('https://openrouter.ai/api/v1/key', { Authorization: 'Bearer ' + key }, 'OpenRouter')).data || {}, f = d.free_model_daily_requests, money = v => num(v) === null ? null : v.toFixed(2); return { free: num(f?.limit) === null ? null : { used: num(f.used) || 0, limit: f.limit }, spent: money(d.usage_monthly), cap: money(d.limit), left: money(d.limit_remaining) }; }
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
  // How many of one kind of request there were in this calendar month.
  inMonth(service, from = '') { const { days } = this.store.get('usage', { days: {} }), m = localDate(this.now()).slice(0, 7); return Object.entries(days).filter(([d]) => d.startsWith(m)).reduce((n, [, d]) => n + (from ? d[service]?.by?.[from]?.requests : d[service]?.requests || 0) || n, 0); }
  view() {
    const checks = this.store.get('usage-checks', {}), learned = this.store.get('usage-limits', {}), mine = this.ai?.config() || {};
    const one = id => ({ hasKey: this.vault.has(VAULT[id]), link: LINKS[id], check: checks[id] || null });
    const row = id => { const counted = this.counted(id), check = this.vault.has(VAULT[id] || id) ? checks[id] || null : null, sent = counted.by.find(x => x.name === SENT); return { counted, limit: limitOf(id, { counted, check, learned, thisMonth: this.inMonth(id), own: mine.provider === id ? mine.model : '', mail: { day: sent?.today || 0, month: this.inMonth(id, SENT) } }) }; };
    const other = id => ({ id, hasKey: this.vault.has(KEYS[id] || id), link: PAGES[id] || '', check: checks[id] || null, ...row(id) }), used = x => x.hasKey || x.counted.month.requests;
    return { gemini: { hasKey: this.vault.has('gemini'), link: LINKS.gemini, limits: PAGES.gemini, ...row('gemini') }, athena: readAthena(this.athena, this.now()), crew: one('crew'), tavily: { ...one('tavily'), counted: this.counted('tavily') }, steel: one('steel'), others: [...AIS, 'brave', 'agentmail', 'supermemory'].map(other).filter(used) };
  }
}
module.exports = { Usage, LINKS };
