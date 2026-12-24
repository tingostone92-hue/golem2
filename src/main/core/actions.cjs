'use strict';
// The only way chat, automations and background checks can do anything.
// Each action is typed, has a scope and a level, and passes the permission check every single time.
const { redact } = require('./redact.cjs');
const { clip } = require('./util.cjs');

class Actions {
  constructor({ permissions, audit }) { this.permissions = permissions; this.audit = audit; this.map = new Map(); }
  // spec: { id, title, about, scope, level, input (schema), run(input, ctx), summary(input), untrusted }
  add(spec) {
    if (this.map.has(spec.id)) throw new Error('Duplicate action ' + spec.id);
    if (!/^[a-z][a-z0-9_]{2,60}$/.test(spec.id)) throw new Error('Bad action id ' + spec.id);
    for (const k of ['title', 'about', 'scope', 'input', 'run']) if (!spec[k]) throw new Error(`${spec.id} needs ${k}`);
    if (!Number.isInteger(spec.level)) throw new Error(spec.id + ' needs a level');
    this.map.set(spec.id, spec); return this;
  }
  remove(id) { this.map.delete(id); }
  get(id) { const a = this.map.get(id); if (!a) throw new Error(`Golem has no action called "${clip(id, 60)}".`); return a; }
  list() { return [...this.map.values()].map(a => ({ id: a.id, title: a.title, about: a.about, scope: a.scope, level: a.level, untrusted: !!a.untrusted, input: a.input.json(), use: a.use || ['chat', 'automation'] })); }
  tools(use = 'chat') { return [...this.map.values()].filter(a => (a.use || ['chat', 'automation']).includes(use)).map(a => ({ name: a.id, description: clip(a.about, 900), parameters: a.input.json() })); }
  tool(id) { const a = this.get(id); return { name: a.id, description: clip(a.about, 900), parameters: a.input.json() }; }
  // ctx: { actor, tainted, levels, signal, ref, onApproval(row), defer }
  async execute(id, rawInput, ctx = {}) {
    const action = this.get(id);
    const input = action.input.check(rawInput ?? {});
    const summary = clip(redact(action.summary ? action.summary(input) : action.title), 500);
    const actor = ctx.actor || 'chat', who = ctx.who || (actor === 'chat' ? 'golem' : '');
    const verdict = this.permissions.decide(action, ctx);
    if (verdict.verdict === 'deny') {
      this.audit.add({ actor, action: action.title, target: summary, level: action.level, outcome: 'blocked', why: verdict.reason, who });
      return { status: 'blocked', message: verdict.reason };
    }
    if (verdict.verdict === 'ask') {
      const row = this.permissions.request(action, input, { actor, reason: ctx.why || verdict.reason, summary, ref: ctx.ref || null, who, ttl: ctx.approvalTtl ?? this.patience?.(ctx.ref), tainted: !!ctx.tainted });
      ctx.onApproval?.(row);
      if (ctx.defer) return { status: 'waiting', approvalId: row.id, summary };
      const answer = await this.permissions.wait(row.id, ctx.signal);
      if (answer !== 'approved') return { status: answer, message: answer === 'denied' ? 'The owner said no.' : 'Nobody answered in time.' };
      this.permissions.redeem(row.id, action, input); return this.after(row.id, await this.run(action, input, { ...ctx, actor, agent: who }, summary, this.whose(row.id)));
    }
    return this.run(action, input, { ...ctx, actor, agent: who }, summary, verdict.reason);
  }
  whose(id) { const by = this.permissions.saved().find(a => a.id === id)?.by; return by === 'gidbot' ? 'Gid Bot approved it, after a test' : by === 'email' ? 'You approved it by email' : 'You approved it'; }
  after(id, out, late = false) { try { this.ran?.(this.permissions.saved().find(a => a.id === id), out, late); } catch { /* telling about it must not change what happened */ } return out; }
  // Used when an approval is answered later, after a restart or inside a paused automation.
  async runApproved(approval, ctx = {}) {
    const action = this.get(approval.actionId), input = action.input.check(approval.input);
    this.permissions.redeem(approval.id, action, input);
    return this.after(approval.id, await this.run(action, input, { ...ctx, actor: approval.actor, agent: approval.who || '' }, approval.summary, this.whose(approval.id)), true);
  }
  async run(action, input, ctx, summary, why) {
    ctx.signal?.throwIfAborted?.();
    try {
      const result = await action.run(input, ctx);
      this.audit.add({ actor: ctx.actor, action: action.title, target: summary, level: action.level, outcome: 'done', detail: clip(result?.note || '', 300), why, who: ctx.agent, undo: result?.undo });
      return { status: 'done', result: result === undefined ? {} : result, untrusted: !!action.untrusted };
    } catch (e) {
      const message = clip(redact(e?.message || 'It failed.'), 400);
      this.audit.add({ actor: ctx.actor, action: action.title, target: summary, level: action.level, outcome: ctx.signal?.aborted ? 'stopped' : 'failed', detail: message, why, who: ctx.agent });
      if (ctx.signal?.aborted) throw e;
      return { status: 'failed', message, ...(e?.outside ? { outside: clip(redact(e.outside), 4000) } : {}) };
    }
  }
}
module.exports = { Actions };
